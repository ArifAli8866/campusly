-- =============================================================================
-- 0011 — Direct messages.
--
-- One private thread per pair of students.
--
-- The two tables are closed to clients entirely: RLS is on and no table
-- privileges are granted. Every read and write goes through the functions
-- below, which decide who may see or send what. That keeps the rules in one
-- place — a thread is visible only to its two participants, and never across a
-- block.
--
-- Anonymity is unchanged. A conversation can only be opened with a username,
-- and nothing here links an anonymous post to an account, so there is no path
-- from an anonymous post to its author's inbox.
-- =============================================================================

-- Who may start a conversation with you.
alter table public.profiles
  add column if not exists dm_policy text not null default 'everyone'
    check (dm_policy in ('everyone', 'following', 'nobody'));

grant update (dm_policy) on public.profiles to authenticated;

create table if not exists public.dm_conversations (
  id              uuid primary key default gen_random_uuid(),
  user_a          uuid not null references public.profiles (id) on delete cascade,
  user_b          uuid not null references public.profiles (id) on delete cascade,
  a_read_at       timestamptz,
  b_read_at       timestamptz,
  last_message_at timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  -- The pair is stored in a fixed order so there is exactly one row per pair.
  constraint dm_conversations_ordered check (user_a < user_b),
  constraint dm_conversations_pair unique (user_a, user_b)
);

create index if not exists dm_conversations_a_idx on public.dm_conversations (user_a, last_message_at desc);
create index if not exists dm_conversations_b_idx on public.dm_conversations (user_b, last_message_at desc);

create table if not exists public.dm_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.dm_conversations (id) on delete cascade,
  sender_id       uuid not null references public.profiles (id) on delete cascade,
  body            text not null check (char_length(body) between 1 and 2000),
  created_at      timestamptz not null default clock_timestamp(),
  deleted_at      timestamptz
);

create index if not exists dm_messages_thread_idx
  on public.dm_messages (conversation_id, created_at desc, id desc);

alter table public.dm_conversations enable row level security;
alter table public.dm_messages enable row level security;

revoke all on public.dm_conversations, public.dm_messages from anon, authenticated;
grant all on public.dm_conversations, public.dm_messages to service_role;

-- -----------------------------------------------------------------------------
-- dm_can_message — may p_sender write to p_recipient right now?
--
-- Internal: not callable by clients (it would answer questions about other
-- people's relationships). The public functions call it with auth.uid().
-- -----------------------------------------------------------------------------
create or replace function public.dm_can_message(p_sender uuid, p_recipient uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    p_sender is not null
    and p_recipient is not null
    and p_sender <> p_recipient
    and not public.is_suspended(p_sender)
    and not public.is_blocked_pair(p_sender, p_recipient)
    and exists (
      select 1 from public.profiles r
      where r.id = p_recipient
        and not r.is_suspended
        and r.onboarding_completed
        and (
          r.dm_policy = 'everyone'
          or (r.dm_policy = 'following' and exists (
                select 1 from public.follows f
                where f.follower_id = p_recipient and f.followee_id = p_sender))
          -- You can always answer someone who wrote to you first.
          or exists (
                select 1
                from public.dm_conversations c
                join public.dm_messages m on m.conversation_id = c.id
                where c.user_a = least(p_sender, p_recipient)
                  and c.user_b = greatest(p_sender, p_recipient)
                  and m.sender_id = p_recipient)
        )
    );
$$;

revoke execute on function public.dm_can_message(uuid, uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- dm_send — write a message, opening the conversation if it is the first.
-- -----------------------------------------------------------------------------
create or replace function public.dm_send(p_recipient uuid, p_body text)
returns table (id uuid, body text, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_conv uuid;
  v_id   uuid;
  v_at   timestamptz := clock_timestamp();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 2000 then
    raise exception 'dm_invalid_body' using errcode = '22023';
  end if;
  if not public.dm_can_message(v_uid, p_recipient) then
    raise exception 'dm_not_allowed' using errcode = '42501';
  end if;

  insert into public.dm_conversations (user_a, user_b, last_message_at)
  values (least(v_uid, p_recipient), greatest(v_uid, p_recipient), v_at)
  on conflict (user_a, user_b) do update set last_message_at = excluded.last_message_at
  returning dm_conversations.id into v_conv;

  insert into public.dm_messages (conversation_id, sender_id, body, created_at)
  values (v_conv, v_uid, v_body, v_at)
  returning dm_messages.id into v_id;

  -- Sending means you have seen everything up to here.
  update public.dm_conversations c
  set a_read_at = case when c.user_a = v_uid then v_at else c.a_read_at end,
      b_read_at = case when c.user_b = v_uid then v_at else c.b_read_at end
  where c.id = v_conv;

  return query select v_id, v_body, v_at;
end;
$$;

-- -----------------------------------------------------------------------------
-- dm_inbox — the viewer's conversations, newest first.
-- Conversations with a blocked or suspended person are hidden.
-- -----------------------------------------------------------------------------
create or replace function public.dm_inbox(p_limit integer default 40, p_offset integer default 0)
returns table (
  conversation_id uuid,
  peer_id uuid, peer_username text, peer_display_name text, peer_avatar_url text,
  last_body text, last_from_viewer boolean, last_deleted boolean, last_at timestamptz,
  unread_count integer
)
language sql
stable
security definer
set search_path = public
as $$
  with viewer as (select auth.uid() as uid),
  mine as (
    select c.id, c.last_message_at,
           case when c.user_a = v.uid then c.user_b else c.user_a end as peer,
           case when c.user_a = v.uid then c.a_read_at else c.b_read_at end as read_at,
           v.uid
    from public.dm_conversations c
    join viewer v on v.uid in (c.user_a, c.user_b)
  )
  select m.id, p.id, p.username, p.display_name, p.avatar_url,
         case when lm.deleted_at is null then left(lm.body, 140) else null end,
         (lm.sender_id = m.uid),
         (lm.deleted_at is not null),
         lm.created_at,
         (select count(*)::integer from public.dm_messages x
           where x.conversation_id = m.id
             and x.sender_id <> m.uid
             and x.deleted_at is null
             and (m.read_at is null or x.created_at > m.read_at))
  from mine m
  join public.profiles p on p.id = m.peer and not p.is_suspended
  join lateral (
    select x.body, x.sender_id, x.created_at, x.deleted_at
    from public.dm_messages x
    where x.conversation_id = m.id
    order by x.created_at desc, x.id desc
    limit 1
  ) lm on true
  where not public.is_blocked_pair(m.uid, m.peer)
  order by lm.created_at desc
  limit least(greatest(coalesce(p_limit, 40), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

-- -----------------------------------------------------------------------------
-- dm_unread_count — conversations with something new, for the nav badge.
-- -----------------------------------------------------------------------------
create or replace function public.dm_unread_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
  from public.dm_conversations c
  cross join (select auth.uid() as uid) v
  join public.profiles p
    on p.id = case when c.user_a = v.uid then c.user_b else c.user_a end
   and not p.is_suspended
  where v.uid in (c.user_a, c.user_b)
    and not public.is_blocked_pair(v.uid, p.id)
    and exists (
      select 1 from public.dm_messages x
      where x.conversation_id = c.id
        and x.sender_id <> v.uid
        and x.deleted_at is null
        and (case when c.user_a = v.uid then c.a_read_at else c.b_read_at end is null
             or x.created_at > case when c.user_a = v.uid then c.a_read_at else c.b_read_at end)
    );
$$;

-- -----------------------------------------------------------------------------
-- dm_peer — the person on the other side of a thread, and whether the viewer
-- may write to them. Returns no row when there is nobody to show (unknown
-- username, suspended, blocked, or the viewer themself).
-- -----------------------------------------------------------------------------
create or replace function public.dm_peer(p_username text)
returns table (
  id uuid, username text, display_name text, avatar_url text,
  university_abbreviation text,
  can_message boolean, has_conversation boolean, peer_read_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.username, p.display_name, p.avatar_url, u.abbreviation,
         public.dm_can_message(v.uid, p.id),
         (c.id is not null),
         case when c.user_a = p.id then c.a_read_at else c.b_read_at end
  from public.profiles p
  cross join (select auth.uid() as uid) v
  left join public.universities u on u.id = p.university_id
  left join public.dm_conversations c
    on c.user_a = least(v.uid, p.id) and c.user_b = greatest(v.uid, p.id)
  where v.uid is not null
    and p.username = lower(p_username)
    and p.id <> v.uid
    and not p.is_suspended
    and not public.is_blocked_pair(v.uid, p.id);
$$;

-- -----------------------------------------------------------------------------
-- dm_thread — one page of a conversation, newest first.
-- A deleted message keeps its place but loses its text.
-- -----------------------------------------------------------------------------
create or replace function public.dm_thread(
  p_username text,
  p_before timestamptz default null,
  p_limit integer default 40
)
returns table (id uuid, from_viewer boolean, body text, is_deleted boolean, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, (m.sender_id = v.uid),
         case when m.deleted_at is null then m.body else null end,
         (m.deleted_at is not null),
         m.created_at
  from public.profiles p
  cross join (select auth.uid() as uid) v
  join public.dm_conversations c
    on c.user_a = least(v.uid, p.id) and c.user_b = greatest(v.uid, p.id)
  join public.dm_messages m on m.conversation_id = c.id
  where v.uid is not null
    and p.username = lower(p_username)
    and p.id <> v.uid
    and not p.is_suspended
    and not public.is_blocked_pair(v.uid, p.id)
    and (p_before is null or m.created_at < p_before)
  order by m.created_at desc, m.id desc
  limit least(greatest(coalesce(p_limit, 40), 1), 100);
$$;

-- -----------------------------------------------------------------------------
-- dm_mark_read — the viewer has seen the thread with p_username.
-- -----------------------------------------------------------------------------
create or replace function public.dm_mark_read(p_username text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_peer uuid;
begin
  if v_uid is null then return false; end if;
  select p.id into v_peer from public.profiles p where p.username = lower(p_username);
  if v_peer is null or v_peer = v_uid then return false; end if;

  update public.dm_conversations c
  set a_read_at = case when c.user_a = v_uid then clock_timestamp() else c.a_read_at end,
      b_read_at = case when c.user_b = v_uid then clock_timestamp() else c.b_read_at end
  where c.user_a = least(v_uid, v_peer) and c.user_b = greatest(v_uid, v_peer);
  return found;
end;
$$;

-- -----------------------------------------------------------------------------
-- dm_delete_message — take back one of your own messages.
-- -----------------------------------------------------------------------------
create or replace function public.dm_delete_message(p_message_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.dm_messages m
  set deleted_at = now()
  where m.id = p_message_id and m.sender_id = auth.uid() and m.deleted_at is null;
  return found;
end;
$$;

-- -----------------------------------------------------------------------------
-- dm_contacts — people to start a conversation with: those you follow or who
-- follow you, or, with a search term, anyone visible who accepts your messages.
-- -----------------------------------------------------------------------------
create or replace function public.dm_contacts(p_query text default null, p_limit integer default 12)
returns table (
  id uuid, username text, display_name text, avatar_url text, university_abbreviation text
)
language sql
stable
security definer
set search_path = public
as $$
  with viewer as (select auth.uid() as uid),
  q as (select nullif(btrim(lower(coalesce(p_query, ''))), '') as term)
  select p.id, p.username, p.display_name, p.avatar_url, u.abbreviation
  from public.profiles p
  cross join viewer v
  cross join q
  left join public.universities u on u.id = p.university_id
  cross join lateral (
    select exists (
      select 1 from public.follows f
      where (f.follower_id = v.uid and f.followee_id = p.id)
         or (f.follower_id = p.id and f.followee_id = v.uid)
    ) as connected
  ) rel
  where v.uid is not null
    and p.id <> v.uid
    and p.username is not null
    and (
      (q.term is null and rel.connected)
      or (q.term is not null
          and (rel.connected or p.profile_visibility <> 'private')
          and (p.username like '%' || replace(replace(q.term, '%', ''), '_', '\_') || '%'
               or lower(p.display_name) like '%' || replace(replace(q.term, '%', ''), '_', '\_') || '%'))
    )
    and public.dm_can_message(v.uid, p.id)
  order by rel.connected desc, p.display_name
  limit least(greatest(coalesce(p_limit, 12), 1), 30);
$$;

revoke execute on function
  public.dm_send(uuid, text),
  public.dm_inbox(integer, integer),
  public.dm_unread_count(),
  public.dm_peer(text),
  public.dm_thread(text, timestamptz, integer),
  public.dm_mark_read(text),
  public.dm_delete_message(uuid),
  public.dm_contacts(text, integer)
from public, anon;

grant execute on function
  public.dm_send(uuid, text),
  public.dm_inbox(integer, integer),
  public.dm_unread_count(),
  public.dm_peer(text),
  public.dm_thread(text, timestamptz, integer),
  public.dm_mark_read(text),
  public.dm_delete_message(uuid),
  public.dm_contacts(text, integer)
to authenticated;
