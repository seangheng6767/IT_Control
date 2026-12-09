-- IT Control System schema (PostgreSQL / Supabase)
create table if not exists users (
  id serial primary key,
  username text unique not null,
  full_name text not null,
  email text,
  password_hash text not null,
  role text not null default 'user' check (role in ('super_admin','administrator','it_staff','dept_manager','user')),
  department_id int,
  active boolean not null default true,
  failed_logins int not null default 0,
  locked_until timestamptz,
  last_login timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists buildings (
  id serial primary key,
  name text not null,
  code text,
  pos_x real not null default 0,
  pos_z real not null default 0,
  rotation real not null default 0,
  width real not null default 6,
  depth real not null default 5,
  floors int not null default 1,
  color text default '#3b82f6',
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists departments (
  id serial primary key,
  name text not null,
  code text,
  building_id int references buildings(id) on delete set null,
  floor int not null default 1,
  location text,
  manager_id int references users(id) on delete set null,
  employees text,
  description text,
  pos_x real not null default 0,
  pos_z real not null default 0,
  rotation real not null default 0,
  width real not null default 8,
  depth real not null default 6,
  logo text,
  created_at timestamptz not null default now()
);
alter table users drop constraint if exists users_department_fk;
alter table users add constraint users_department_fk foreign key (department_id) references departments(id) on delete set null;
create table if not exists employees (
  id serial primary key,
  full_name text not null,
  position text,
  department_id int references departments(id) on delete set null,
  email text,
  phone text,
  desk_x real,
  desk_z real,
  created_at timestamptz not null default now()
);
create table if not exists devices (
  id serial primary key,
  name text not null,
  asset_id text unique not null,
  category text not null default 'desktop',
  brand text, model text, serial_number text,
  ip_address text, mac_address text,
  department_id int references departments(id) on delete set null,
  building_id int references buildings(id) on delete set null,
  floor int default 1,
  assigned_employee text,
  purchase_date date,
  warranty_until date,
  condition text default 'good',
  status text not null default 'unknown' check (status in ('online','offline','unknown','maintenance')),
  notes text,
  pos_x real, pos_z real, rotation real default 0,
  uplink_id int,
  last_seen timestamptz,
  offline_count int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists devices_dept on devices(department_id);
create table if not exists files (
  id serial primary key,
  name text not null,
  mime text,
  size int,
  data bytea not null,
  uploaded_by int,
  created_at timestamptz not null default now()
);
create table if not exists maintenance (
  id serial primary key,
  title text not null,
  device_id int references devices(id) on delete set null,
  department_id int references departments(id) on delete set null,
  priority text not null default 'medium' check (priority in ('low','medium','high','critical')),
  status text not null default 'pending' check (status in ('pending','in_progress','completed','cancelled')),
  technician_id int references users(id) on delete set null,
  requested_by int references users(id) on delete set null,
  description text,
  repair_notes text,
  scheduled_date date,
  completed_date date,
  document_id int references files(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists notifications (
  id serial primary key,
  type text not null default 'system' check (type in ('network','device','maintenance','login','system','department')),
  severity text not null default 'info' check (severity in ('info','warning','critical')),
  title text not null,
  message text,
  device_id int references devices(id) on delete set null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists network_records (
  id serial primary key,
  kind text not null check (kind in ('ip','mac','dhcp','dns','vlan')),
  name text not null,
  address text,
  value text,
  mac_address text,
  device_id int references devices(id) on delete set null,
  status text default 'active',
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists services (
  id serial primary key,
  device_id int references devices(id) on delete cascade,
  name text not null,
  port int,
  url text,
  status text default 'running',
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists logs (
  id bigserial primary key,
  user_id int,
  username text,
  action text not null,
  entity text,
  entity_id text,
  details jsonb,
  ip text,
  created_at timestamptz not null default now()
);
create index if not exists logs_created on logs(created_at desc);
create table if not exists activity (
  id bigserial primary key,
  kind text not null check (kind in ('network','device')),
  device_id int references devices(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);
create table if not exists settings (
  key text primary key,
  value jsonb not null
);

alter table devices drop constraint if exists devices_uplink_fk;
alter table devices add constraint devices_uplink_fk foreign key (uplink_id) references devices(id) on delete set null;

-- Emails allowed to open the Admin Dashboard (also the only ones that may sign in with Google without a pre-made account)
create table if not exists admin_emails (
  id serial primary key,
  email text not null,
  is_primary boolean not null default false,
  created_by text,
  created_at timestamptz not null default now()
);
create unique index if not exists admin_emails_email_uq on admin_emails (lower(email));
