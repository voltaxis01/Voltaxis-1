-- Migration 002: Site Settings (Admin-configurable contact/WhatsApp/email), Market Assets Config (TSLA + SPCX), and Investment Inquiries

create table if not exists public.site_settings (
  id text primary key default 'default',
  brand_name text not null default 'VoltAxis Mobility & Capital',
  contact_email text not null default 'contact@voltaxis-mobility.example',
  whatsapp_number text not null default '+33600000000',
  whatsapp_prefill text not null default 'Bonjour, je souhaite comprendre l’évolution des marchés Tesla (TSLA) et SpaceX (SPCX) et investir.',
  support_phone text not null default '+33 1 80 00 00 00',
  support_hours text not null default 'Lundi – Samedi · 09:00 – 19:00 CET',
  paris_office_note text not null default 'Marché de lancement France (EUR TTC)',
  investment_headline text not null default 'Suivi des marchés Tesla (TSLA) & SpaceX (SPCX)',
  investment_contact_note text not null default 'Paiement sur ce site. Écrivez-nous directement par WhatsApp ou e-mail pour comprendre le fonctionnement des marchés et être orienté vers des courtiers adaptés.',
  legal_notice text not null default 'Entreprise indépendante spécialisée dans l’écosystème Tesla et le suivi documentaire des marchés TSLA / SpaceX. Aucune affiliation officielle avec Tesla Inc. ou SpaceX.',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

insert into public.site_settings (id) values ('default') on conflict (id) do nothing;

create table if not exists public.market_assets_config (
  symbol text primary key,
  company_name text not null,
  exchange text not null default 'NASDAQ',
  sector_label text not null,
  reference_price_usd numeric(12, 2) not null,
  previous_close_usd numeric(12, 2) not null,
  open_usd numeric(12, 2) not null,
  day_high_usd numeric(12, 2) not null,
  day_low_usd numeric(12, 2) not null,
  volume bigint not null default 0,
  market_cap_billions_usd numeric(12, 2) not null,
  summary text not null,
  delay_note text not null,
  source text not null,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

insert into public.market_assets_config (
  symbol, company_name, exchange, sector_label, reference_price_usd, previous_close_usd,
  open_usd, day_high_usd, day_low_usd, volume, market_cap_billions_usd, summary, delay_note, source
) values
  (
    'TSLA',
    'Tesla, Inc.',
    'NASDAQ',
    'Mobilité électrique, Énergie & IA autonome',
    358.36, 352.40, 354.10, 367.20, 351.94, 69840200, 1150.40,
    'Constructeur automobile électrique et fournisseur mondial de systèmes de stockage d’énergie (Megapack) et logiciels d’aide à la conduite.',
    'Données de référence documentaire affichées. Connectez FINNHUB_API_KEY ou TWELVEDATA_API_KEY pour le flux temps réel.',
    'NASDAQ / SEC EDGAR / Tesla Investor Relations'
  ),
  (
    'SPCX',
    'Space Exploration Technologies Corp. (SpaceX)',
    'NASDAQ',
    'Aérospatial, Starlink & Infrastructure IA (xAI)',
    137.98, 135.14, 133.40, 139.34, 130.78, 42180500, 1809.20,
    'Opérateur de lancements orbitaux (Falcon 9, Starship), réseau internet satellitaire mondial Starlink et infrastructure de calcul IA intégrée.',
    'Données de référence post-IPO (NASDAQ : SPCX depuis le 12 juin 2026). Connectez FINNHUB_API_KEY ou TWELVEDATA_API_KEY pour le flux temps réel.',
    'NASDAQ / SEC EDGAR S-1 & 10-Q / SpaceX Investor Relations'
  )
on conflict (symbol) do nothing;

create table if not exists public.investment_inquiries (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  phone_whatsapp text,
  asset_interest text not null default 'TSLA & SPCX',
  preferred_channel text not null default 'whatsapp' check (preferred_channel in ('whatsapp', 'email')),
  message text not null,
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  created_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;
alter table public.market_assets_config enable row level security;
alter table public.investment_inquiries enable row level security;

create policy "Public read site settings" on public.site_settings for select using (true);
create policy "Public read active market assets" on public.market_assets_config for select using (is_active = true);
