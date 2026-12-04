-- 1. Profiles table (stores registered chat users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  email text,
  bio text default '',
  avatar_color text default '#2563eb',
  created_at timestamptz default now() not null
);

alter table public.profiles add column if not exists bio text default '';
alter table public.profiles add column if not exists avatar_color text default '#2563eb';

alter table public.profiles enable row level security;

drop policy if exists "Authenticated users can view all profiles" on public.profiles;
create policy "Authenticated users can view all profiles"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id);

-- Automatically create a profile when a new user signs up
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, username, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'contact', new.email)
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Groups & Group Members tables
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default now() not null
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz default now() not null,
  primary key (group_id, user_id)
);

alter table public.groups enable row level security;
alter table public.group_members enable row level security;

drop policy if exists "Authenticated users can view groups they belong to or created" on public.groups;
create policy "Authenticated users can view groups they belong to or created"
  on public.groups for select
  to authenticated
  using (
    created_by = auth.uid() or
    exists (
      select 1 from public.group_members gm
      where gm.group_id = groups.id and gm.user_id = auth.uid()
    )
  );

drop policy if exists "Authenticated users can create groups" on public.groups;
create policy "Authenticated users can create groups"
  on public.groups for insert
  to authenticated
  with check (auth.uid() = created_by);

drop policy if exists "Authenticated users can view group members" on public.group_members;
create policy "Authenticated users can view group members"
  on public.group_members for select
  to authenticated
  using (true);

drop policy if exists "Authenticated users can add group members" on public.group_members;
create policy "Authenticated users can add group members"
  on public.group_members for insert
  to authenticated
  with check (true);

-- 3. Messages table (1-on-1 & Group: text, images, files, voice, reply, reactions, pins)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid references public.profiles(id) on delete cascade,
  group_id uuid references public.groups(id) on delete cascade,
  content text,
  image_url text,
  audio_url text,
  reply_to_id uuid references public.messages(id) on delete set null,
  is_edited boolean default false not null,
  is_deleted boolean default false not null,
  is_pinned boolean default false not null,
  is_read boolean default false not null,
  reactions jsonb default '{}'::jsonb not null,
  created_at timestamptz default now() not null
);

-- Safe migrations for existing installations
alter table public.messages alter column receiver_id drop not null;
alter table public.messages drop constraint if exists content_or_image;
alter table public.messages add column if not exists group_id uuid references public.groups(id) on delete cascade;
alter table public.messages add column if not exists audio_url text;
alter table public.messages add column if not exists reply_to_id uuid references public.messages(id) on delete set null;
alter table public.messages add column if not exists is_edited boolean default false not null;
alter table public.messages add column if not exists is_deleted boolean default false not null;
alter table public.messages add column if not exists is_pinned boolean default false not null;
alter table public.messages add column if not exists is_read boolean default false not null;
alter table public.messages add column if not exists reactions jsonb default '{}'::jsonb not null;

create index if not exists messages_pair_idx
  on public.messages (sender_id, receiver_id, created_at);
create index if not exists messages_group_idx
  on public.messages (group_id, created_at);

alter table public.messages enable row level security;
alter table public.messages replica identity full;

drop policy if exists "Users can read their own messages" on public.messages;
drop policy if exists "Users can read their own or group messages" on public.messages;
create policy "Users can read their own or group messages"
  on public.messages for select
  to authenticated
  using (
    auth.uid() = sender_id
    or auth.uid() = receiver_id
    or exists (
      select 1 from public.group_members gm
      where gm.group_id = messages.group_id and gm.user_id = auth.uid()
    )
  );

drop policy if exists "Users can send messages as themselves" on public.messages;
create policy "Users can send messages as themselves"
  on public.messages for insert
  to authenticated
  with check (auth.uid() = sender_id);

drop policy if exists "Users can update messages in their chats" on public.messages;
create policy "Users can update messages in their chats"
  on public.messages for update
  to authenticated
  using (
    auth.uid() = sender_id
    or auth.uid() = receiver_id
    or exists (
      select 1 from public.group_members gm
      where gm.group_id = messages.group_id and gm.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete their own messages" on public.messages;
create policy "Users can delete their own messages"
  on public.messages for delete
  to authenticated
  using (auth.uid() = sender_id);

-- 4. Enable Realtime
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'groups'
  ) then
    alter publication supabase_realtime add table public.groups;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'group_members'
  ) then
    alter publication supabase_realtime add table public.group_members;
  end if;
end $$;

-- 5. Storage bucket for chat images, files, and voice notes
-- The bucket stays public so chat partners can load files via their public
-- URLs, but writes are locked to the uploader's own <uid>/ folder.
insert into storage.buckets (id, name, public, file_size_limit)
values ('chat-images', 'chat-images', true, 52428800)
on conflict (id) do nothing;

-- Keep existing installations in sync (50 MB, matches MAX_FILE_BYTES in the app)
update storage.buckets
set file_size_limit = 52428800
where id = 'chat-images'
  and (file_size_limit is null or file_size_limit <> 52428800);

-- Listing through the storage API is limited to the caller's own folder.
-- Recipients still see shared files through the public object URLs stored in
-- the messages table (public buckets do not go through RLS for those URLs).
drop policy if exists "Public read access for chat images" on storage.objects;
drop policy if exists "Users can read their own chat files" on storage.objects;
create policy "Users can read their own chat files"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'chat-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Extension allow-list is mirrored in src/lib/attachments.ts. HTML and SVG
-- are intentionally excluded (stored-XSS risk on a public bucket).
drop policy if exists "Authenticated users can upload chat images" on storage.objects;
drop policy if exists "Users can upload only into their own folder" on storage.objects;
create policy "Users can upload only into their own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'chat-images'
    and (storage.foldername(name))[1] = auth.uid()::text
    and lower(storage.filename(name)) ~ '\.(png|jpe?g|webp|gif|bmp|avif|heic|heif|tiff?|mp4|webm|mov|m4v|mkv|avi|3gp|ogv|mp3|wav|ogg|oga|m4a|aac|flac|opus|aiff|pdf|docx?|xlsx?|pptx?|txt|csv|rtf|odt|ods|odp|md|log|json|xml|ya?ml|epub|zip|rar|7z|tar|gz|bz2|xz)$'
  );

drop policy if exists "Users can update their own chat files" on storage.objects;
create policy "Users can update their own chat files"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'chat-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'chat-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete their own chat files" on storage.objects;
create policy "Users can delete their own chat files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'chat-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
