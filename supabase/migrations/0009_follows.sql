-- =============================================================================
-- 0009 — Follow / followers.
--
-- A student can follow another student. Following does three things:
--   · the follower's "Following" feed includes that person's PUBLIC posts
--   · the person is told they have a new follower
--   · both profiles show follower / following counts and lists
--
-- Anonymity is unchanged. The feed only ever selects a followed person's
-- non-anonymous posts, so following someone reveals nothing about which
-- anonymous posts are theirs.
-- =============================================================================

alter type public.notification_type add value if not exists 'follow';

create table if not exists public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  constraint follows_not_self check (follower_id <> followee_id)
);

create index if not exists follows_followee_idx on public.follows (followee_id, created_at desc);
create index if not exists follows_follower_idx on public.follows (follower_id, created_at desc);

alter table public.follows enable row level security;

revoke all on public.follows from anon, authenticated;
grant select, insert, delete on public.follows to authenticated;
grant all on public.follows to service_role;

-- You can read the rows you are part of. Other people's lists are served by
-- follow_list(), which applies the privacy rules.
drop policy if exists follows_select on public.follows;
create policy follows_select on public.follows
  for select using (auth.uid() = follower_id or auth.uid() = followee_id);

-- You can only follow as yourself, and never across a block or a suspension.
drop policy if exists follows_insert on public.follows;
create policy follows_insert on public.follows
  for insert with check (
    auth.uid() = follower_id
    and not public.is_suspended(auth.uid())
    and not public.is_suspended(followee_id)
    and not public.is_blocked_pair(follower_id, followee_id)
  );

-- Unfollow, or remove one of your own followers.
drop policy if exists follows_delete on public.follows;
create policy follows_delete on public.follows
  for delete using (auth.uid() = follower_id or auth.uid() = followee_id);

-- -----------------------------------------------------------------------------
-- Blocking someone ends the follow in both directions.
-- -----------------------------------------------------------------------------
create or replace function public.tg_block_removes_follows()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and followee_id = new.blocked_user_id)
     or (follower_id = new.blocked_user_id and followee_id = new.blocker_id);
  return new;
end;
$$;

drop trigger if exists blocked_users_remove_follows on public.blocked_users;
create trigger blocked_users_remove_follows
  after insert on public.blocked_users
  for each row execute function public.tg_block_removes_follows();

-- -----------------------------------------------------------------------------
-- "X followed you". insert_notification applies the block / self / suspended
-- rules and de-duplicates, so unfollow + follow again does not notify twice.
-- -----------------------------------------------------------------------------
create or replace function public.tg_notify_on_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.insert_notification(new.followee_id, new.follower_id, 'follow', null, null, null, null);
  return new;
end;
$$;

drop trigger if exists follows_notify on public.follows;
create trigger follows_notify
  after insert on public.follows
  for each row execute function public.tg_notify_on_follow();

grant execute on function public.tg_block_removes_follows to authenticated;
grant execute on function public.tg_notify_on_follow to authenticated;

-- -----------------------------------------------------------------------------
-- follow_list — the followers or following of one profile.
-- A private profile's lists are visible only to its owner and to moderators.
-- -----------------------------------------------------------------------------
create or replace function public.follow_list(
  p_username text,
  p_kind text default 'followers',
  p_limit integer default 30,
  p_offset integer default 0
)
returns table (
  id uuid, username text, display_name text, avatar_url text, bio text,
  university_abbreviation text, campus_name text,
  viewer_is_following boolean, is_viewer boolean, followed_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with viewer as (select auth.uid() as uid),
  subject as (
    select pr.id from public.profiles pr cross join viewer v
    where pr.username = lower(p_username)
      and not pr.is_suspended
      and (pr.profile_visibility <> 'private' or pr.id = v.uid or public.is_moderator())
      and not public.is_blocked_pair(v.uid, pr.id)
  ),
  edges as (
    select case when p_kind = 'following' then f.followee_id else f.follower_id end as other_id,
           f.created_at
    from public.follows f
    join subject s on s.id = case when p_kind = 'following' then f.follower_id else f.followee_id end
  )
  select o.id, o.username, o.display_name, o.avatar_url,
         case when o.profile_visibility = 'private' then null else o.bio end,
         u.abbreviation, camp.name,
         exists (select 1 from public.follows f2 where f2.follower_id = v.uid and f2.followee_id = o.id),
         (o.id = v.uid),
         e.created_at
  from edges e
  join public.profiles o on o.id = e.other_id
  cross join viewer v
  left join public.universities u on u.id = o.university_id
  left join public.campuses camp on camp.id = o.campus_id
  where not o.is_suspended
    and not public.is_blocked_pair(v.uid, o.id)
  order by e.created_at desc, o.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

grant execute on function public.follow_list to anon, authenticated;

-- -----------------------------------------------------------------------------
-- suggested_follows — people worth following: same campus first, then same
-- university, then people in the communities you joined.
-- -----------------------------------------------------------------------------
create or replace function public.suggested_follows(p_limit integer default 5)
returns table (
  id uuid, username text, display_name text, avatar_url text,
  university_abbreviation text, campus_name text, follower_count integer
)
language sql
stable
security definer
set search_path = public
as $$
  with me as (select pr.id, pr.university_id, pr.campus_id from public.profiles pr where pr.id = auth.uid())
  select pr.id, pr.username, pr.display_name, pr.avatar_url, u.abbreviation, camp.name,
         (select count(*)::integer from public.follows f where f.followee_id = pr.id)
  from public.profiles pr
  cross join me
  left join public.universities u on u.id = pr.university_id
  left join public.campuses camp on camp.id = pr.campus_id
  where pr.id <> me.id
    and pr.profile_visibility <> 'private'
    and not pr.is_suspended
    and pr.onboarding_completed
    and not public.is_blocked_pair(me.id, pr.id)
    and not exists (select 1 from public.follows f where f.follower_id = me.id and f.followee_id = pr.id)
  order by
    (pr.campus_id is not null and pr.campus_id = me.campus_id) desc,
    (pr.university_id is not null and pr.university_id = me.university_id) desc,
    exists (
      select 1 from public.channel_members a
      join public.channel_members b on b.channel_id = a.channel_id
      where a.user_id = me.id and b.user_id = pr.id
    ) desc,
    (select count(*) from public.follows f where f.followee_id = pr.id) desc,
    pr.last_active_at desc
  limit least(greatest(p_limit, 1), 20);
$$;

grant execute on function public.suggested_follows to authenticated;

-- -----------------------------------------------------------------------------
-- follow_stats — follower / following counts for a set of profiles, and how
-- each one relates to the viewer. Kept separate from profile_public so that no
-- existing function has to change its return type.
-- -----------------------------------------------------------------------------
create or replace function public.follow_stats(p_user_ids uuid[])
returns table (
  id uuid, follower_count integer, following_count integer,
  viewer_is_following boolean, viewer_is_followed_by boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select pr.id,
    (select count(*)::integer from public.follows f
      join public.profiles fp on fp.id = f.follower_id
      where f.followee_id = pr.id and not fp.is_suspended),
    (select count(*)::integer from public.follows f
      join public.profiles fp on fp.id = f.followee_id
      where f.follower_id = pr.id and not fp.is_suspended),
    exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = pr.id),
    exists (select 1 from public.follows f where f.follower_id = pr.id and f.followee_id = auth.uid())
  from public.profiles pr
  where pr.id = any(p_user_ids);
$$;

grant execute on function public.follow_stats to anon, authenticated;

-- -----------------------------------------------------------------------------
-- feed_posts — "following" now means: communities you joined, plus public
-- posts from people you follow. Signature unchanged.
-- -----------------------------------------------------------------------------
create or replace function public.feed_posts(
  p_channel_id uuid default null,
  p_sort text default 'latest',
  p_cursor timestamptz default null,
  p_cursor_id uuid default null,
  p_offset integer default 0,
  p_limit integer default 20,
  p_category public.post_category default null,
  p_search text default null,
  p_following_only boolean default false,
  p_author_id uuid default null,
  p_ids uuid[] default null
)
returns table (
  id uuid,
  channel_id uuid,
  channel_slug text,
  channel_name text,
  campus_name text,
  university_id uuid,
  university_name text,
  university_abbreviation text,
  university_slug text,
  city text,
  body text,
  is_anonymous boolean,
  category public.post_category,
  media_path text,
  media_width integer,
  media_height integer,
  moderation_status public.moderation_status,
  like_count integer,
  comment_count integer,
  share_count integer,
  is_pinned boolean,
  edited_at timestamptz,
  created_at timestamptz,
  author_id uuid,
  author_username text,
  author_display_name text,
  author_avatar_url text,
  viewer_has_liked boolean,
  viewer_has_saved boolean,
  viewer_can_manage boolean,
  poll jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  with viewer as (select auth.uid() as uid),
  base as (
    select
      p.id, p.channel_id, p.university_id, p.author_id, p.body, p.is_anonymous,
      p.category, p.media_path, p.media_width, p.media_height, p.moderation_status,
      p.like_count, p.comment_count, p.share_count, p.is_pinned, p.edited_at, p.created_at,
      c.slug as channel_slug, c.name as channel_name,
      camp.name as campus_name,
      u.name as university_name, u.abbreviation as university_abbreviation,
      u.slug as university_slug, coalesce(camp.city, u.city) as city
    from public.posts p
    join public.channels c on c.id = p.channel_id
    join public.universities u on u.id = p.university_id
    join public.campuses camp on camp.id = c.campus_id
    cross join viewer v
    where p.deleted_at is null
      and p.moderation_status = 'published'
      and (p_channel_id is null or p.channel_id = p_channel_id)
      and (p_author_id is null or p.author_id = p_author_id)
      and (p_ids is null or p.id = any(p_ids))
      and (p_category is null or p.category = p_category)
      and (p_search is null or p.search_vector @@ plainto_tsquery('simple', p_search))
      -- blocked users: neither direction is visible
      and not public.is_blocked_pair(v.uid, p.author_id)
      -- a private profile only publishes to its own followers-free model:
      -- non-anonymous posts from suspended accounts are hidden
      and not exists (
        select 1 from public.profiles pr where pr.id = p.author_id and pr.is_suspended
      )
      and (
        not p_following_only
        or exists (
          select 1 from public.channel_members cm
          where cm.channel_id = p.channel_id and cm.user_id = v.uid
        )
        -- People you follow: their PUBLIC posts only. An anonymous post is
        -- never selected because of who wrote it, so following someone can
        -- never be used to work out which anonymous posts are theirs.
        or (
          not p.is_anonymous
          and exists (
            select 1 from public.follows f
            where f.follower_id = v.uid and f.followee_id = p.author_id
          )
        )
      )
      -- Optional "mentioned" filter
      and (
        p_sort <> 'mentioned'
        or exists (
          select 1 from public.mentions m
          where m.source_type = 'post' and m.source_id = p.id and m.mentioned_user_id = v.uid
        )
      )
  )
  select
    b.id, b.channel_id, b.channel_slug, b.channel_name, b.campus_name,
    b.university_id, b.university_name, b.university_abbreviation, b.university_slug, b.city,
    b.body, b.is_anonymous, b.category, b.media_path, b.media_width, b.media_height,
    b.moderation_status, b.like_count, b.comment_count, b.share_count, b.is_pinned,
    b.edited_at, b.created_at,
    -- ---------------------------------------------------------------- identity
    -- Anonymous author_id is returned ONLY to the author themself.
    case when (not b.is_anonymous) or b.author_id = v.uid then b.author_id else null end as author_id,
    case when (not b.is_anonymous) or b.author_id = v.uid then pr.username else null end as author_username,
    case when (not b.is_anonymous) or b.author_id = v.uid then pr.display_name else null end as author_display_name,
    case when (not b.is_anonymous) or b.author_id = v.uid then pr.avatar_url else null end as author_avatar_url,
    exists (select 1 from public.post_likes pl where pl.post_id = b.id and pl.user_id = v.uid) as viewer_has_liked,
    exists (select 1 from public.saved_posts sp where sp.post_id = b.id and sp.user_id = v.uid) as viewer_has_saved,
    (b.author_id = v.uid or public.is_moderator()) as viewer_can_manage,
    (select jsonb_build_object(
        'id', po.id,
        'question', po.question,
        'allow_multiple', po.allow_multiple,
        'closes_at', po.closes_at,
        'total', (select coalesce(sum(o2.vote_count), 0) from public.poll_options o2 where o2.poll_id = po.id),
        'options', (
          select coalesce(jsonb_agg(jsonb_build_object(
                   'id', o.id, 'label', o.label, 'votes', o.vote_count,
                   'voted', exists (select 1 from public.poll_votes pv
                                    where pv.option_id = o.id and pv.user_id = v.uid)
                 ) order by o.position, o.id), '[]'::jsonb)
          from public.poll_options o where o.poll_id = po.id
        )
      )
     from public.polls po where po.post_id = b.id) as poll
  from base b
  cross join viewer v
  left join public.profiles pr on pr.id = b.author_id
  where
    case
      when p_sort = 'latest' and p_cursor is not null then
        (b.created_at, b.id) < (p_cursor, coalesce(p_cursor_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
      else true
    end
  order by
    b.is_pinned desc,
    case when p_sort = 'most_liked' then b.like_count end desc nulls last,
    case when p_sort = 'trending' then
      (b.like_count * 2 + b.comment_count * 3 + 1)::numeric
        / power(extract(epoch from (now() - b.created_at)) / 3600.0 * 0.35 + 2, 1.6)
    end desc nulls last,
    b.created_at desc,
    b.id desc
  offset (case when p_sort in ('latest') then 0 else greatest(p_offset, 0) end)
  limit least(greatest(p_limit, 1), 50);
$$;
