# Sécurité & Conformité — VoltAxis Mobility & Capital

- **Zéro secret côté navigateur** : toutes les clés (`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `STRIPE_SECRET_KEY`, `BROKERAGE_API_KEY`) résident uniquement dans `process.env` côté serveur.
- **Authentification & Session** : Supabase Auth avec cookies `HttpOnly; Secure; SameSite=None; Partitioned` et contrôle d’origine sur les mutations par cookie ; support TOTP MFA natif. Aucun jeton stocké dans `localStorage`.
- **RBAC & RLS** : 13 rôles administratifs distincts contrôlés côté serveur (`requireRbacRole`) doublés de politiques PostgreSQL RLS par `auth.uid()`.
- **En-têtes & Protection HTTP** : `helmet` (CSP adaptée), `express-rate-limit` global et strict sur l’authentification, validation systématique des entrées via `zod`.
- **Intégrité financière & Séparation** : calculs en centimes entiers, idempotence des commandes (`idempotency_key` unique), aucun règlement marqué payé sans webhook vérifié, barrière bloquante sur le trading réel TSLA.
