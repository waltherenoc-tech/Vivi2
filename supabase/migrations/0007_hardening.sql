-- Vivi2 · Security cleanup suggested by the Supabase advisor.
-- Trigger functions shouldn't be callable through the API.
alter function public.touch_updated_at() set search_path = public;
revoke execute on function public.handle_new_user(), public.notify_upload(), public.on_comment_change(),
  public.on_comment_like_change(), public.on_community_post(), public.on_like_change(), public.on_post_like(),
  public.on_subscription_change(), public.on_video_published()
  from public, anon, authenticated;
