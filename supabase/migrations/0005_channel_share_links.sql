-- 0005_channel_share_links.sql
-- Read-only shareable report tokens for claimed channels.
-- Tokens are stored as SHA-256 hashes (never plaintext) and checked server-side.

create table if not exists public.channel_share_links (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  token_hash text not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  revoked_at timestamptz null
);

create index if not exists idx_channel_share_links_channel_active
  on public.channel_share_links (channel_id, revoked_at);

alter table public.channel_share_links enable row level security;

revoke all on table public.channel_share_links from anon;
grant select, insert, update, delete on table public.channel_share_links to authenticated;

drop policy if exists "channel_share_links_select_own" on public.channel_share_links;
create policy "channel_share_links_select_own"
  on public.channel_share_links
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.channels c
      where c.id = channel_share_links.channel_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "channel_share_links_insert_own" on public.channel_share_links;
create policy "channel_share_links_insert_own"
  on public.channel_share_links
  for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and exists (
      select 1
      from public.channels c
      where c.id = channel_share_links.channel_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "channel_share_links_update_own" on public.channel_share_links;
create policy "channel_share_links_update_own"
  on public.channel_share_links
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.channels c
      where c.id = channel_share_links.channel_id
        and c.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.channels c
      where c.id = channel_share_links.channel_id
        and c.owner_id = auth.uid()
    )
  );

drop policy if exists "channel_share_links_delete_own" on public.channel_share_links;
create policy "channel_share_links_delete_own"
  on public.channel_share_links
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.channels c
      where c.id = channel_share_links.channel_id
        and c.owner_id = auth.uid()
    )
  );
