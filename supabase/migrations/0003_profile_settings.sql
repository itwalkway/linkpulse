-- 0003_profile_settings.sql
-- Add notification preferences to profiles for Settings page

alter table public.profiles
  add column if not exists notification_email text,
  add column if not exists weekly_digest_enabled boolean not null default true;
