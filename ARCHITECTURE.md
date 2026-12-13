# Architecture — VoltAxis Mobility & Capital

## Séparation stricte en 3 domaines
1. **Domaine A — Commerce Automobile & Acquisition (`server/domains/commerce.ts`, `server/domains/acquisition.ts`)**
   - Référentiel France (`FR`, EUR TTC, norme WLTP) : Model 3, Model Y, Model S, Model X, Model 3 Occasion certifiée, fiche informative Cybertruck (non commercialisable).
   - Moteur de compatibilité serveur strict (`validateAndComputeConfiguration`), devis en centimes entiers, boutique d’accessoires 12 catégories, cycle commande 15 statuts, grand livre partie double (`commercial_ledger_entries`), `MY TESLA PLAN` (non-crédit).
2. **Domaine B — Investissement Boursier TSLA (`server/domains/investment.ts`, `server/data/market.ts`)**
   - Données documentaires TSLA (NASDAQ) / SEC EDGAR, Tesla Investment Academy (12 modules + quiz + glossaire), simulateur virtuel isolé (`simulation_accounts`, `simulation_orders`), et barrière de conformité stricte bloquant tout ordre réel tant qu’un courtier réglementé et le KYC/AML ne sont pas validés.
3. **Domaine C — Services Communs & Gouvernance (`server/domains/auth.ts`, `server/domains/ai.ts`, `server/domains/admin.ts`)**
   - Authentification et profils Supabase (`@supabase/supabase-js`), 13 rôles RBAC, MFA TOTP, assistants IA Gemini côté serveur cloisonnés (`gemini-4-hydrogen`), journal d’audit et support CRM.

## Stack Technique
- Frontend : React 19, Vite 8, Tailwind CSS v4, React Router, Recharts, Lucide.
- Backend : Express (`server.ts`, port 3000) + Zod + Helmet + Rate Limiting.
- Base & Auth : PostgreSQL Supabase + Row-Level Security (`supabase/migrations/001_initial_schema.sql`).
