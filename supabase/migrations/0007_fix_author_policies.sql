-- =============================================================================
-- 0007 — Make poll creation and @mentions work under the author_id privilege
--        model.
--
-- Problem
--   `posts.author_id` / `comments.author_id` are deliberately NOT granted to
--   `authenticated` (see 0003). RLS policy expressions run with the caller's
--   privileges, so any policy on *another* table that sub-selects
--   `p.author_id = auth.uid()` fails with "permission denied for table posts".
--   That broke:
--     • mentions_insert / mentions_delete  → @mention notifications never fired
--     • polls_insert / poll_options_insert → plus `authenticated` had no INSERT
--       grant on polls / poll_options at all, so every post with a poll errored
--       after the post row was already written.
--
-- Fix
--   Two SECURITY DEFINER helpers that answer only "did the *caller* write
--   this?". They return a boolean about the caller's own content, so they
--   cannot be used to learn who wrote anything else. Policies use them instead
--   of reading author_id directly.
-- =============================================================================

create or replace function public.is_post_author(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.posts where id = p_post_id and author_id = auth.uid()
  );
$$;

create or replace function public.is_comment_author(p_comment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.comments where id = p_comment_id and author_id = auth.uid()
  );
$$;

revoke all on function public.is_post_author(uuid) from public;
revoke all on function public.is_comment_author(uuid) from public;
grant execute on function public.is_post_author(uuid) to authenticated, service_role;
grant execute on function public.is_comment_author(uuid) to authenticated, service_role;

-- ------------------------------------------------------------------- mentions
drop policy if exists mentions_insert on public.mentions;
create policy mentions_insert on public.mentions
  for insert with check (
    not public.is_suspended(auth.uid())
    and mentioned_user_id <> auth.uid()
    and case source_type
          when 'post'    then public.is_post_author(source_id)
          when 'comment' then public.is_comment_author(source_id)
          else false
        end
  );

drop policy if exists mentions_delete on public.mentions;
create policy mentions_delete on public.mentions
  for delete using (
    (source_type = 'post' and public.is_post_author(source_id))
    or (source_type = 'comment' and public.is_comment_author(source_id))
    or public.is_moderator()
  );

-- ---------------------------------------------------------------------- polls
grant insert (post_id, question, allow_multiple, anonymous_votes, closes_at)
      on public.polls to authenticated;
grant insert (poll_id, label, position) on public.poll_options to authenticated;

drop policy if exists polls_insert on public.polls;
create policy polls_insert on public.polls
  for insert with check (public.is_post_author(post_id));

drop policy if exists poll_options_insert on public.poll_options;
create policy poll_options_insert on public.poll_options
  for insert with check (
    exists (select 1 from public.polls pl where pl.id = poll_id and public.is_post_author(pl.post_id))
  );
