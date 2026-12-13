-- Migration 004: Intelligent AI Chat Persistence, Admin/Super-Admin Live Takeover, Escalation Notifications & RBAC Grants

create table if not exists public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  visitor_name text not null default 'Visiteur VoltAxis',
  visitor_email text,
  detected_language text not null default 'fr',
  site_language text not null default 'fr',
  current_page text not null default '/',
  assistant_mode text not null default 'unified' check (assistant_mode in ('unified', 'automotive', 'financial')),
  handler_mode text not null default 'ai' check (handler_mode in ('ai', 'human')),
  status text not null default 'ai_active' check (status in ('ai_active', 'escalated', 'human_takeover', 'blocked', 'resolved')),
  blocked_reason text,
  assigned_admin_id uuid references auth.users(id) on delete set null,
  assigned_admin_email text,
  last_message_preview text not null default '',
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  sender_type text not null check (sender_type in ('user', 'ai', 'admin', 'system')),
  sender_name text not null default '',
  content text not null,
  detected_language text,
  suggestions jsonb not null default '[]'::jsonb,
  meta_note text,
  is_blocked_warning boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_session_created
  on public.chat_messages(session_id, created_at asc);

create table if not exists public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.chat_sessions(id) on delete cascade,
  notification_type text not null check (notification_type in ('chat_blocked', 'human_requested', 'insult_guard', 'general')),
  title text not null,
  body text not null,
  is_read boolean not null default false,
  resolved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_notifications_unread
  on public.admin_notifications(is_read, created_at desc);

alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.admin_notifications enable row level security;

drop policy if exists "Users view own chat sessions" on public.chat_sessions;
create policy "Users view own chat sessions" on public.chat_sessions
  for select using (auth.uid() = user_id);

drop policy if exists "Users view own chat messages" on public.chat_messages;
create policy "Users view own chat messages" on public.chat_messages
  for select using (
    exists (
      select 1 from public.chat_sessions cs
      where cs.id = session_id and cs.user_id = auth.uid()
    )
  );

grant usage on schema public to postgres, anon, authenticated, service_role;
grant all privileges on all tables in schema public to postgres, service_role;
grant all privileges on all sequences in schema public to postgres, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
