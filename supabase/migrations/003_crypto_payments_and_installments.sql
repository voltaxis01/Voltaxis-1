-- Migration 003: MetaMask Crypto Checkout, Merchant Wallet Settings & Automated Installment Validation

alter table public.site_settings
  add column if not exists crypto_wallet_address text not null default '',
  add column if not exists crypto_network_name text not null default 'Ethereum Mainnet / Sepolia',
  add column if not exists crypto_eth_eur_rate numeric(12, 2) not null default 3200.00;

alter table public.payments
  drop constraint if exists payments_environment_mode_check;

alter table public.payments
  add constraint payments_environment_mode_check check (environment_mode in ('sandbox', 'production', 'onchain'));

alter table public.payments
  add column if not exists wallet_address text,
  add column if not exists tx_hash text,
  add column if not exists network_chain_id text,
  add column if not exists token_symbol text not null default 'ETH',
  add column if not exists crypto_amount text,
  add column if not exists validated_by uuid references auth.users(id),
  add column if not exists validated_at timestamptz;

alter table public.acquisition_installments
  drop constraint if exists acquisition_installments_status_check;

alter table public.acquisition_installments
  add constraint acquisition_installments_status_check check (status in ('scheduled', 'pending_validation', 'paid', 'overdue', 'cancelled'));

alter table public.acquisition_installments
  add column if not exists installment_label text not null default 'Échéance',
  add column if not exists payment_id uuid references public.payments(id),
  add column if not exists wallet_address text,
  add column if not exists tx_hash text,
  add column if not exists crypto_amount text,
  add column if not exists validated_by uuid references auth.users(id),
  add column if not exists validated_at timestamptz;

alter table public.acquisition_installments enable row level security;

drop policy if exists "Users view own acquisition installments" on public.acquisition_installments;
create policy "Users view own acquisition installments" on public.acquisition_installments
  for select using (
    exists (
      select 1 from public.acquisition_plans ap
      where ap.id = plan_id and ap.user_id = auth.uid()
    )
  );

grant usage on schema public to postgres, anon, authenticated, service_role;
grant all privileges on all tables in schema public to postgres, service_role;
grant all privileges on all sequences in schema public to postgres, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant select on public.site_settings, public.market_assets_config, public.markets, public.vehicle_models, public.vehicle_variants, public.accessories, public.roles to anon;

insert into public.roles (code, label, domain_scope)
values ('admin', 'Administrateur', 'all')
on conflict (code) do nothing;


