-- =============================================================================
-- 0008 — Make poll voting work.
--
-- Problem
--   poll_votes_insert (0003) sub-selected public.poll_votes from inside a
--   policy ON public.poll_votes. Postgres rejects that with "infinite recursion
--   detected in policy for relation poll_votes", so no one could vote.
--   It was also wrong when it did run: inside the sub-query the unqualified
--   `poll_id` bound to pv.poll_id, so the "already voted" test really meant
--   "has this user voted in ANY poll", and nothing checked that the chosen
--   option belongs to the poll being voted in.
--
-- Fix
--   A SECURITY DEFINER helper answers "has the caller already voted in this
--   poll?" (about the caller only), and the policy also requires the option to
--   belong to the poll.
-- =============================================================================

create or replace function public.has_voted_in_poll(p_poll_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.poll_votes where poll_id = p_poll_id and user_id = auth.uid()
  );
$$;

revoke all on function public.has_voted_in_poll(uuid) from public;
grant execute on function public.has_voted_in_poll(uuid) to authenticated, service_role;

drop policy if exists poll_votes_insert on public.poll_votes;
create policy poll_votes_insert on public.poll_votes
  for insert with check (
    auth.uid() = user_id
    and not public.is_suspended(auth.uid())
    and exists (
      select 1
      from public.polls pl
      join public.posts p on p.id = pl.post_id
      join public.poll_options o on o.poll_id = pl.id
      where pl.id = poll_votes.poll_id
        and o.id = poll_votes.option_id
        and p.deleted_at is null
        and (pl.closes_at is null or pl.closes_at > now())
        and (pl.allow_multiple or not public.has_voted_in_poll(pl.id))
    )
  );
