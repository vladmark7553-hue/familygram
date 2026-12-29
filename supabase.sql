create table profiles (id uuid primary key references auth.users on delete cascade, name text not null);
create table messages (
  id bigint generated always as identity primary key,
  sender uuid not null default auth.uid() references profiles on delete cascade,
  recipient uuid references profiles on delete cascade,
  body text check (length(body) <= 4000),
  image text,
  reply_to bigint references messages on delete set null,
  created_at timestamptz not null default now()
);
create function new_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into profiles values (new.id, split_part(new.email, '@', 1)); return new; end $$;
create trigger on_user after insert on auth.users for each row execute function new_profile();

alter table profiles enable row level security;
alter table messages enable row level security;
create policy p_read on profiles for select to authenticated using (true);
create policy p_edit on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy m_read on messages for select to authenticated
  using (recipient is null or auth.uid() in (sender, recipient));
create policy m_add on messages for insert to authenticated with check (sender = auth.uid());
create policy m_del on messages for delete to authenticated using (sender = auth.uid());
alter publication supabase_realtime add table messages, profiles;

insert into storage.buckets (id, name, public) values ('photos', 'photos', false);
create policy f_add on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy f_read on storage.objects for select to authenticated using (bucket_id = 'photos');
