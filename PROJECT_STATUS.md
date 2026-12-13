# État du Projet — VoltAxis Mobility & Capital

- **Marché de lancement** : France (`FR`), devise `EUR` TTC (affichage multi-devises `EUR` / `USD` / `XOF`), norme `WLTP`.
- **Base de données & Authentification** : Supabase (`@supabase/supabase-js`, migrations `/supabase/migrations/001_initial_schema.sql`, `002_site_settings_and_market_assets.sql` et `003_crypto_payments_and_installments.sql` avec RLS et 13 rôles RBAC).
- **Domaine A (Automobile & Crypto MetaMask)** :
  - Catalogue Tesla France (100 % des 6 véhicules et 13 accessoires dotés d’images réelles en `/src/assets/images/`), comparateur WLTP, configurateur 9 étapes, boutique accessoires 12 catégories, calculateur d’importation.
  - **Deux modes d’acquisition** : **Paiement intégral** (panier avec options → page commande `/commande` → règlement crypto sécurisé MetaMask) et **Paiement par acompte (`MY TESLA PLAN`)** (lecture des modalités & échéancier → 1er acompte par crypto MetaMask → échéancier automatique).
  - **Tableau de bord client automatisé (`/compte`)** : suivi des commandes (15 étapes), paiements crypto (`tx_hash`), plans `MY TESLA PLAN`, reste à payer, prochain versement MetaMask et rafraîchissement automatique.
- **Domaine B (Investissement — Information uniquement, sans paiement)** :
  - Suivi des fluctuations boursières et valorisations de **Tesla (`NASDAQ : TSLA`)** et **SpaceX (`NASDAQ : SPCX`)** avec graphiques `1D`–`5Y`, fondamentaux SEC et repères historiques de valorisation.
  - Aucun paiement ni passage d’ordre financier sur le site ; contact direct par **WhatsApp** et **e-mail** + formulaire enregistré dans Supabase (`investment_inquiries`).
- **Domaine C (Admin & IA)** : Console Back-Office RBAC permettant de modifier les coordonnées (e-mail, WhatsApp), le wallet crypto MetaMask de réception et le taux ETH/EUR, de valider chaque échéance `MY TESLA PLAN` ou commande crypto (mise à jour automatique côté client), et de gérer les fiches marchés `TSLA` / `SPCX`.
