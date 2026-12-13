# Documentation API (`/api/v1`)

## Authentification Supabase & Profil
- `GET /api/v1/auth/status` — État de configuration Supabase (`configured`, `mfaSupported`).
- `POST /api/v1/auth/register` — Inscription Supabase Auth + profil + consentement RGPD.
- `POST /api/v1/auth/login` — Connexion Supabase Auth (cookie `HttpOnly; Secure; SameSite=None; Partitioned` + jeton Bearer).
- `GET /api/v1/auth/me` — Profil utilisateur authentifié et rôles RBAC.
- `POST /api/v1/auth/mfa/enroll` — Enrôlement MFA TOTP Supabase.
- `POST /api/v1/auth/logout` — Fermeture de session.

## Commerce Automobile (Domaine A)
- `GET /api/v1/vehicles` & `GET /api/v1/vehicles/:slug` — Catalogue France vérifié et accessoires compatibles.
- `GET /api/v1/configurator/options` — Modèles commercialisables, coloris, jantes, intérieurs, options.
- `GET /api/v1/accessories` — Catalogue 12 catégories avec filtres modèle/année/recherche.
- `POST /api/v1/quotes/validate` — Validation compatibilité serveur et calcul de devis exact en centimes.
- `POST /api/v1/acquisition-plans/simulate` — Échéancier exact `MY TESLA PLAN`.
- `POST /api/v1/acquisition-plans` (Auth) — Souscription `MY TESLA PLAN` avec versement du 1er acompte par MetaMask (`txHash`, `walletAddress`) et génération de l’échéancier complet.
- `POST /api/v1/acquisition-plans/:planId/installments/:installmentId/pay-crypto` (Auth) — Règlement crypto MetaMask d’une échéance programmée.
- `POST /api/v1/logistics/import-estimate` — Estimateur coûts d’importation (`FR`, `US`, `BJ`).
- `POST /api/v1/configurations` (Auth) — Sauvegarde configuration en base Supabase.
- `GET /api/v1/account/commerce` (Auth) — Commandes (avec historique), paiements crypto, plans (avec échéances détaillées), configurations et tickets du client.
- `POST /api/v1/orders` (Auth) — Création commande avec paiement intégral MetaMask (`metamask_eth`, `txHash`, `walletAddress`) et idempotence.
- `POST /api/v1/support/tickets` — Ouverture de ticket CRM dans Supabase.

## Marchés Tesla (TSLA) & SpaceX (SPCX) (Domaine B — Information uniquement, sans paiement)
- `GET /api/v1/market/assets` — Snapshots **TSLA** et **SPCX** (flux live Finnhub/TwelveData/AlphaVantage si configuré, ou données documentaires + surcharges Supabase), séries `1D`..`5Y`, repères de valorisation et coordonnées WhatsApp/E-mail.
- `GET /api/v1/market/tsla` — Snapshot TSLA individuel.
- `POST /api/v1/investment/inquiries` — Enregistrement des demandes d’orientation (WhatsApp / E-mail) dans `investment_inquiries`.

## IA, Configuration Site & Back-Office (Domaine C)
- `GET /api/v1/site-settings` — Lecture publique des coordonnées (e-mail, WhatsApp, adresse wallet MetaMask de réception, taux ETH/EUR).
- `PUT /api/v1/admin/site-settings` (Auth + RBAC) — Mise à jour en base Supabase des coordonnées, WhatsApp, e-mail, wallet crypto et textes du site.
- `PUT /api/v1/admin/market-assets/:symbol` (Auth + RBAC) — Mise à jour des fiches marchés `TSLA` / `SPCX`.
- `POST /api/v1/admin/installments/:installmentId/validate` (Auth + RBAC) — Validation administrative d’une échéance/acompte avec recalcul automatique du plan et mise à jour client.
- `POST /api/v1/admin/orders/:orderId/validate-crypto` (Auth + RBAC) — Validation paiement MetaMask d’une commande intégrale et avancement d’étape.
- `POST /api/v1/ai/automotive` & `POST /api/v1/ai/financial` — Assistants IA Gemini côté serveur.
- `GET /api/v1/system/modes` & `GET /api/v1/admin/overview` (Auth + RBAC) — Statuts et vue consolidée.
