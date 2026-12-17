create table public.classes(id uuid primary key,title text not null,created_at timestamptz default now(),parts jsonb default '{}',notes text default '',purged boolean default false);
alter table public.classes enable row level security;
revoke all on public.classes from anon,authenticated;
grant all on public.classes to service_role;
insert into storage.buckets(id,name,public) values('classes','classes',false);
