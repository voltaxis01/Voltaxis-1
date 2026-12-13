# Intégrations & Modes Opérationnels

Chaque module expose honnêtement son mode réel via `GET /api/v1/system/modes` :

| Module | Mode actuel par défaut | Prérequis pour passage en Production |
| --- | --- | --- |
| Supabase Auth & PostgreSQL | `Configuration requise` (ou `Opérationnel` dès ajout des secrets) | Définir `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` dans **Settings > Secrets** + exécuter `001_initial_schema.sql`. |
| Catalogue France, Configurateur & Comparateur | `Opérationnel` | Référentiel vérifié France actif côté serveur. |
| Paiements commerciaux & Webhooks | `Sandbox` | Ajouter `STRIPE_SECRET_KEY` et `STRIPE_WEBHOOK_SECRET` (aucun débit réel en Sandbox). |
| MY TESLA PLAN | `Sandbox` / `Configuration requise` | Activation contractuelle après validation du cantonnement comptable et secrets Supabase. |
| Données boursières TSLA & Simulateur / Academy | `Démonstration` | Optionnel : `TSLA_MARKET_DATA_API_KEY` pour flux temps réel licencié. |
| Investissement réel TSLA (Courtier) | `Désactivé` | Barrière de conformité active : requiert `BROKERAGE_API_KEY` + agrément AMF/ACPR + KYC/AML. |
| Assistants IA Automobile & Financial | `Opérationnel` / `Configuration requise` | Requiert `GEMINI_API_KEY` injecté côté serveur. |
