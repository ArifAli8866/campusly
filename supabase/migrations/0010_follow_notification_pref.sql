-- =============================================================================
-- 0010 — A setting for "someone followed you" notifications.
--
-- Adds notification_preferences.follows (on by default) and teaches
-- notification_allowed() to honour it. Existing rows pick up the default.
-- =============================================================================

alter table public.notification_preferences
  add column if not exists follows boolean not null default true;

create or replace function public.notification_allowed(
  p_recipient uuid,
  p_actor uuid,
  p_type public.notification_type
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  prefs public.notification_preferences;
begin
  if p_recipient is null then
    return false;
  end if;
  -- Never notify someone about their own action.
  if p_actor is not null and p_actor = p_recipient then
    return false;
  end if;
  -- A blocked pair must not generate notifications in either direction.
  if p_actor is not null and public.is_blocked_pair(p_recipient, p_actor) then
    return false;
  end if;
  -- Do not notify suspended accounts.
  if exists (select 1 from public.profiles where id = p_recipient and is_suspended) then
    return false;
  end if;

  select * into prefs from public.notification_preferences where user_id = p_recipient;
  if not found then
    return true; -- defaults are all-on
  end if;

  return case p_type
    when 'mention_post'    then prefs.mentions
    when 'mention_comment' then prefs.mentions
    when 'comment_on_post' then prefs.comments
    when 'reply_to_comment' then prefs.replies
    when 'post_like'       then prefs.likes
    when 'comment_like'    then prefs.likes
    when 'channel_join'    then prefs.channel_activity
    when 'follow'          then prefs.follows
    else true
  end;
end;
$$;
