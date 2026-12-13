# Schéma Base de Données PostgreSQL / Supabase

Migrations disponibles dans `/supabase/migrations/001_initial_schema.sql`, `002_site_settings_and_market_assets.sql` et `003_crypto_payments_and_installments.sql`.

## Tables principales
- **Domaine C (Identité, RBAC, Conformité)** : `markets`, `user_profiles`, `roles` (13 rôles pré-insérés), `user_roles`, `consents`, `kyc_cases`, `support_tickets`, `audit_logs`, `site_settings` (incluant `crypto_wallet_address`, `crypto_network_name`, `crypto_eth_eur_rate`).
- **Domaine A (Commerce Automobile & Crypto MetaMask)** : `vehicle_models`, `vehicle_variants`, `vehicle_configurations`, `accessories`, `quotations`, `orders` (cycle 15 statuts), `order_status_history`, `payments` (mode `'onchain'`, `tx_hash`, `wallet_address`, `network_chain_id`, `crypto_amount`), `commercial_ledger_entries` (partie double), `acquisition_plans` (`is_bank_credit = false`), `acquisition_installments` (`pending_validation`, `payment_id`, `tx_hash`), `shipments`.
- **Domaine B (Investissement Isolé)** : `market_assets_config`, `investment_inquiries`, `brokerage_partners`, `investment_accounts`, `simulation_accounts`, `simulation_orders`.

## Sécurité & Intégrité
- Tous les montants financiers sont stockés en entiers (`BIGINT`, unité mineure : centimes).
- Politiques Row-Level Security (RLS) activées sur l’ensemble des tables utilisateurs (`acquisition_installments` inclus) : un client ne lit que ses propres enregistrements (`auth.uid() = user_id`), sans jamais pouvoir écrire sur les tables comptables ou de validation réservées aux rôles administratifs.
