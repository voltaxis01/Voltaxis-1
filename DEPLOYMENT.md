# Guide de Déploiement — VoltAxis Mobility & Capital

## 1. Base de données Supabase
1. Créez un projet Supabase PostgreSQL.
2. Exécutez `/supabase/migrations/001_initial_schema.sql` dans l’éditeur SQL Supabase afin de créer l’ensemble des tables, index, rôles RBAC initiaux et politiques RLS.
3. Configurez les variables dans **Settings > Secrets** (ou `.env`) :
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY` (pour les assistants IA serveur)
   - Optionnels selon activation progressive : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `TSLA_MARKET_DATA_API_KEY`, `BROKERAGE_API_KEY`.

## 2. Attribution d’un rôle RBAC Administrateur
Insérez une ligne dans `public.user_roles` pour le `user_id` Supabase concerné (ex. `super_admin`) afin de débloquer `/api/v1/admin/overview`.

## 3. Build & Exécution
- Développement : `npm run dev` (Express + Vite middlewares sur le port `3000`)
- Vérification : `npm run lint`, `npm test`, `npm run build`
- Production : `npm start`
