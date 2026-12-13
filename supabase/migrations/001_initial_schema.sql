-- VoltAxis Mobility & Capital — Supabase / PostgreSQL Initial Schema (v1.0)
-- All monetary amounts are stored in exact integer minor units (cents) with explicit ISO 4217 currency.
-- Strict separation between Commercial (Domain A) and Investment (Domain B) accounts & ledgers.

create extension if not exists "pgcrypto";

-- ============================================================================
-- DOMAIN C: COMMON SERVICES — IDENTITY, RBAC (13 ROLES) & MARKETS
-- ============================================================================

create table if not exists public.markets (
  code text primary key, -- e.g. 'FR'
  name text not null,
  default_language text not null default 'fr',
  available_languages text[] not null default array['fr', 'en'],
  display_currency text not null default 'EUR',
  payment_currency text not null default 'EUR',
  timezone text not null default 'Europe/Paris',
  vat_rate_bps integer not null default 2000, -- 20.00%
  investment_eligible boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.markets (code, name, default_language, available_languages, display_currency, payment_currency, timezone, vat_rate_bps, investment_eligible, is_active)
values
  ('FR', 'France', 'fr', array['fr', 'en'], 'EUR', 'EUR', 'Europe/Paris', 2000, true, true),
  ('US', 'États-Unis', 'en', array['en', 'fr'], 'USD', 'USD', 'America/New_York', 0, true, false),
  ('BJ', 'Bénin (UEMOA)', 'fr', array['fr', 'en'], 'XOF', 'XOF', 'Africa/Porto-Novo', 1800, false, false)
on conflict (code) do nothing;

create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text,
  residence_country text not null default 'FR' references public.markets(code),
  preferred_language text not null default 'fr',
  preferred_currency text not null default 'EUR',
  mfa_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  address_type text not null check (address_type in ('residence', 'delivery', 'billing')),
  line1 text not null,
  line2 text,
  postal_code text not null,
  city text not null,
  country_code text not null references public.markets(code),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.roles (
  code text primary key,
  label text not null,
  domain_scope text not null check (domain_scope in ('all', 'commerce', 'investment', 'compliance', 'support', 'audit'))
);

insert into public.roles (code, label, domain_scope) values
  ('super_admin', 'Super administrateur', 'all'),
  ('tech_admin', 'Administrateur technique', 'all'),
  ('commercial_director', 'Directeur commercial', 'commerce'),
  ('auto_manager', 'Gestionnaire automobile', 'commerce'),
  ('inventory_manager', 'Gestionnaire des stocks', 'commerce'),
  ('order_manager', 'Gestionnaire des commandes', 'commerce'),
  ('accountant', 'Comptable', 'commerce'),
  ('logistics_manager', 'Responsable logistique', 'commerce'),
  ('compliance_officer', 'Responsable conformité', 'compliance'),
  ('support_manager', 'Responsable support', 'support'),
  ('financial_analyst', 'Analyste financier', 'investment'),
  ('marketing_manager', 'Responsable marketing', 'commerce'),
  ('read_only_auditor', 'Auditeur en lecture seule', 'audit')
on conflict (code) do nothing;

create table if not exists public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role_code text not null references public.roles(code) on delete restrict,
  assigned_by uuid references auth.users(id),
  assigned_at timestamptz not null default now(),
  primary key (user_id, role_code)
);

create table if not exists public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  consent_type text not null,
  accepted boolean not null,
  policy_version text not null,
  ip_address text,
  recorded_at timestamptz not null default now()
);

-- ============================================================================
-- DOMAIN A: AUTOMOTIVE CATALOG, SUPPLIERS, CONFIGURATOR & ACCESSORIES
-- ============================================================================

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null,
  country_code text not null references public.markets(code),
  contact_email text not null,
  validation_status text not null check (validation_status in ('pending', 'verified', 'blocked')),
  provenance_notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.vehicle_models (
  id text primary key,
  slug text unique not null,
  brand text not null default 'Tesla',
  model_name text not null,
  generation text not null,
  commercial_status text not null check (commercial_status in (
    'available_immediately', 'available_on_order', 'sourcing', 'pre_order',
    'in_transit', 'reserved', 'sold', 'unavailable', 'retired'
  )),
  condition_type text not null check (condition_type in ('new', 'used', 'demo', 'refurbished')),
  market_code text not null references public.markets(code),
  homologation_norm text not null default 'WLTP',
  source_name text not null,
  verified_at date not null,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.vehicle_variants (
  id text primary key,
  model_id text not null references public.vehicle_models(id) on delete cascade,
  name text not null,
  drivetrain text not null,
  wltp_range_km integer not null,
  acceleration_0_100_sec numeric(4,1) not null,
  top_speed_kmh integer not null,
  base_price_cents bigint not null check (base_price_cents >= 0),
  currency text not null default 'EUR',
  vat_included boolean not null default true,
  stock_count integer not null default 0 check (stock_count >= 0),
  supplier_id uuid references public.suppliers(id),
  price_verified_at date not null,
  price_valid_until date not null,
  validation_status text not null default 'verified' check (validation_status in ('verified', 'expired', 'pending_review'))
);

create table if not exists public.vehicle_configurations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  label text not null,
  model_id text not null references public.vehicle_models(id),
  variant_id text not null references public.vehicle_variants(id),
  color_id text not null,
  wheel_id text not null,
  interior_id text not null,
  option_ids text[] not null default array[]::text[],
  accessory_ids text[] not null default array[]::text[],
  market_code text not null default 'FR' references public.markets(code),
  currency text not null default 'EUR',
  total_price_cents bigint not null check (total_price_cents >= 0),
  snapshot_json jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.accessories (
  id text primary key,
  sku text unique not null,
  category_code text not null,
  name text not null,
  description text not null,
  price_cents bigint not null check (price_cents >= 0),
  currency text not null default 'EUR',
  stock_count integer not null default 0 check (stock_count >= 0),
  compatible_models text[] not null,
  compatible_years integer[] not null,
  supplier_name text not null,
  source_name text not null,
  verified_at date not null,
  is_published boolean not null default true
);

-- ============================================================================
-- DOMAIN A: QUOTATIONS, ORDERS, PAYMENTS, DOUBLE-ENTRY LEDGER & ACQUISITION PLANS
-- ============================================================================

create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  quote_number text unique not null,
  user_id uuid references auth.users(id) on delete set null,
  configuration_id uuid references public.vehicle_configurations(id),
  market_code text not null default 'FR' references public.markets(code),
  currency text not null default 'EUR',
  base_cents bigint not null,
  options_cents bigint not null default 0,
  accessories_cents bigint not null default 0,
  delivery_cents bigint not null default 0,
  tax_cents bigint not null default 0,
  total_cents bigint not null,
  snapshot_json jsonb not null,
  status text not null check (status in ('draft', 'issued', 'accepted', 'expired')),
  valid_until timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null,
  user_id uuid not null references auth.users(id) on delete restrict,
  quotation_id uuid references public.quotations(id),
  order_type text not null check (order_type in ('vehicle', 'accessories', 'mixed')),
  market_code text not null default 'FR' references public.markets(code),
  currency text not null default 'EUR',
  total_cents bigint not null check (total_cents >= 0),
  paid_cents bigint not null default 0 check (paid_cents >= 0),
  status text not null check (status in (
    'draft', 'quote_sent', 'awaiting_payment', 'payment_confirmed', 'in_validation',
    'confirmed', 'sourcing', 'in_transit', 'preparing', 'ready_for_delivery',
    'delivered', 'cancelled', 'refund_in_progress', 'refunded', 'disputed'
  )),
  contract_accepted_at timestamptz,
  snapshot_json jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  previous_status text,
  new_status text not null,
  changed_by uuid references auth.users(id),
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text unique not null,
  order_id uuid references public.orders(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  provider text not null,
  provider_intent_id text,
  environment_mode text not null check (environment_mode in ('sandbox', 'production')),
  amount_cents bigint not null check (amount_cents > 0),
  currency text not null,
  status text not null check (status in ('created', 'pending', 'confirmed', 'failed', 'refunded')),
  webhook_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Double-entry commercial ledger (never silently edited or deleted)
create table if not exists public.commercial_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  transaction_ref text not null,
  account_bucket text not null check (account_bucket in (
    'commercial_revenue', 'third_party_funds', 'customer_liabilities',
    'pending_settlement', 'refunds', 'provider_fees', 'commissions', 'acquisition_plan_escrow'
  )),
  entry_side text not null check (entry_side in ('debit', 'credit')),
  amount_cents bigint not null check (amount_cents > 0),
  currency text not null,
  source_table text not null,
  source_id uuid not null,
  reversal_of_id uuid references public.commercial_ledger_entries(id),
  created_at timestamptz not null default now()
);

create table if not exists public.acquisition_plans (
  id uuid primary key default gen_random_uuid(),
  plan_number text unique not null,
  user_id uuid not null references auth.users(id) on delete restrict,
  order_id uuid references public.orders(id),
  vehicle_label text not null,
  contract_price_cents bigint not null check (contract_price_cents > 0),
  initial_deposit_cents bigint not null check (initial_deposit_cents >= 0),
  paid_total_cents bigint not null default 0 check (paid_total_cents >= 0),
  currency text not null default 'EUR',
  frequency text not null check (frequency in ('monthly', 'biweekly', 'weekly')),
  installments_count integer not null check (installments_count > 0),
  admin_fee_cents bigint not null default 0,
  grace_period_days integer not null default 7,
  status text not null check (status in ('pending_initial_payment', 'active', 'delayed', 'suspended', 'completed', 'cancelled', 'refunded')),
  is_bank_credit boolean not null default false check (is_bank_credit = false), -- Legally NOT a bank credit
  contract_accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.acquisition_installments (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.acquisition_plans(id) on delete cascade,
  sequence_number integer not null,
  due_date date not null,
  amount_cents bigint not null check (amount_cents > 0),
  paid_cents bigint not null default 0,
  status text not null check (status in ('scheduled', 'paid', 'overdue', 'cancelled'))
);

create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  carrier_name text not null,
  tracking_ref text,
  stage text not null check (stage in (
    'preparation', 'doc_verification', 'supplier_departure', 'transport',
    'transit', 'customs', 'arrival', 'inspection', 'final_delivery'
  )),
  estimated_delivery_date date,
  is_estimate boolean not null default true,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- DOMAIN B: INVESTMENT, SIMULATION, BROKERAGE & COMPLIANCE (ISOLATED)
-- ============================================================================

create table if not exists public.brokerage_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  regulator text not null,
  license_number text not null,
  supports_fractional boolean not null default false,
  supports_recurring boolean not null default false,
  status text not null check (status in ('pending_validation', 'sandbox', 'active', 'suspended'))
);

create table if not exists public.investment_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  partner_id uuid not null references public.brokerage_partners(id),
  external_account_ref text,
  kyc_status text not null check (kyc_status in ('not_started', 'pending', 'verified', 'rejected')),
  cash_balance_cents bigint not null default 0,
  currency text not null default 'USD',
  synced_at timestamptz
);

create table if not exists public.simulation_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  initial_capital_cents bigint not null default 1000000, -- $10,000.00 virtual
  cash_balance_cents bigint not null default 1000000,
  currency text not null default 'USD',
  created_at timestamptz not null default now()
);

create table if not exists public.simulation_orders (
  id uuid primary key default gen_random_uuid(),
  simulation_account_id uuid not null references public.simulation_accounts(id) on delete cascade,
  symbol text not null default 'TSLA',
  side text not null check (side in ('buy', 'sell')),
  shares numeric(18, 6) not null check (shares > 0),
  execution_price_cents bigint not null check (execution_price_cents > 0),
  total_cents bigint not null check (total_cents > 0),
  executed_at timestamptz not null default now()
);

create table if not exists public.kyc_cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  market_code text not null references public.markets(code),
  service_scope text not null check (service_scope in ('commerce_plan', 'investment')),
  status text not null check (status in ('draft', 'submitted', 'under_review', 'approved', 'rejected')),
  reviewer_id uuid references auth.users(id),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- DOMAIN C: SUPPORT, AUDIT LOGS & SYSTEM SETTINGS
-- ============================================================================

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number text unique not null,
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  channel text not null default 'web_form',
  subject text not null,
  message text not null,
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  actor_role text,
  action text not null,
  target_table text not null,
  target_id text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

alter table public.user_profiles enable row level security;
alter table public.user_addresses enable row level security;
alter table public.vehicle_configurations enable row level security;
alter table public.quotations enable row level security;
alter table public.orders enable row level security;
alter table public.payments enable row level security;
alter table public.acquisition_plans enable row level security;
alter table public.simulation_accounts enable row level security;
alter table public.simulation_orders enable row level security;
alter table public.kyc_cases enable row level security;
alter table public.support_tickets enable row level security;

create policy "Users view own profile" on public.user_profiles for select using (auth.uid() = id);
create policy "Users update own profile" on public.user_profiles for update using (auth.uid() = id);
create policy "Users manage own addresses" on public.user_addresses for all using (auth.uid() = user_id);
create policy "Users manage own configs" on public.vehicle_configurations for all using (auth.uid() = user_id);
create policy "Users view own quotes" on public.quotations for select using (auth.uid() = user_id);
create policy "Users view own orders" on public.orders for select using (auth.uid() = user_id);
create policy "Users view own payments" on public.payments for select using (auth.uid() = user_id);
create policy "Users view own acquisition plans" on public.acquisition_plans for select using (auth.uid() = user_id);
create policy "Users manage own simulation" on public.simulation_accounts for all using (auth.uid() = user_id);
create policy "Users manage own simulation orders" on public.simulation_orders for all using (
  exists (
    select 1 from public.simulation_accounts sa
    where sa.id = simulation_account_id and sa.user_id = auth.uid()
  )
);
create policy "Users manage own kyc" on public.kyc_cases for select using (auth.uid() = user_id);
create policy "Users view own tickets" on public.support_tickets for select using (auth.uid() = user_id);
