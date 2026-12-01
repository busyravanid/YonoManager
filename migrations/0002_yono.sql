-- YONO Manager records. Bank numbers are ciphertext + a keyed hash, never plaintext.
create table if not exists participants (
  id text primary key,
  auth_user_id text unique,
  full_name text not null default '',
  mobile text not null default '',
  age integer,
  is_adult boolean not null default false,
  status text not null default 'active' check (status in ('active', 'inactive')),
  role text not null default 'member' check (role in ('admin', 'member')),
  notes text not null default '',
  consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists participants_mobile_idx on participants (mobile);
create index if not exists participants_updated_idx on participants (updated_at desc);

create table if not exists bank_accounts (
  id text primary key,
  participant_id text not null references participants (id) on delete cascade,
  account_enc text not null,
  account_hmac text not null unique,
  last4 text not null,
  ifsc text not null,
  bank_name text not null,
  holder_name text not null,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bank_accounts_participant_idx on bank_accounts (participant_id);
create index if not exists bank_accounts_last4_idx on bank_accounts (last4);
create index if not exists bank_accounts_ifsc_idx on bank_accounts (ifsc);

create table if not exists yono_apps (
  id text primary key,
  name text not null,
  logo text,
  bank_name text not null default '',
  status text not null default 'active' check (status in ('active', 'paused')),
  notes text not null default '',
  sort_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists app_usage (
  id text primary key,
  participant_id text not null references participants (id) on delete cascade,
  app_id text not null references yono_apps (id) on delete cascade,
  status text not null check (status in ('not_used', 'used', 'pending', 'not_eligible')),
  used_on date,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  unique (participant_id, app_id)
);

create index if not exists app_usage_participant_idx on app_usage (participant_id);
create index if not exists app_usage_app_idx on app_usage (app_id);

create table if not exists notifications (
  id text primary key,
  title text not null,
  body text not null,
  image_url text,
  click_url text,
  audience text not null check (audience in ('all', 'one')),
  target_participant_id text,
  created_by text not null,
  created_at timestamptz not null default now()
);

create table if not exists notification_receipts (
  id text primary key,
  notification_id text not null references notifications (id) on delete cascade,
  participant_id text not null references participants (id) on delete cascade,
  read_at timestamptz,
  status text not null default 'delivered',
  error text,
  created_at timestamptz not null default now()
);

create index if not exists notification_receipts_participant_idx on notification_receipts (participant_id);

create table if not exists audit_logs (
  id text primary key,
  actor_user_id text not null,
  action text not null,
  entity text not null,
  entity_id text,
  detail text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_idx on audit_logs (created_at desc);

create table if not exists devices (
  id text primary key,
  user_id text not null,
  last_seen timestamptz not null default now()
);

create table if not exists app_kv (
  key text primary key,
  value text not null
);

insert into yono_apps (id, name, bank_name, status, notes, sort_order)
select
  'app-' || lpad(g::text, 2, '0'),
  'YONO ' || lpad(g::text, 2, '0'),
  '',
  'active',
  '',
  g
from generate_series(1, 65) as g
on conflict (id) do nothing;
