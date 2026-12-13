# Rapport de Tests — VoltAxis Mobility & Capital

- **Suite exécutée** : `npm test` (`vitest run`)
- **Fichier testé** : `/tests/domain.test.ts`
- **Résultat** : **10 tests réussis / 10 (100 %)**

## Cas couverts
1. **Calcul exact de devis France TTC en centimes** (`Model 3 Highland + Wall Connector + mise à la route`).
2. **Rejet de compatibilité Cybertruck** en France.
3. **Rejet de compatibilité inter-modèles** (jantes Model S sur Model 3).
4. **MY TESLA PLAN en centimes exacts** (`acompte + somme(échéances) === prix véhicule`, `isBankCredit === false`).
5. **Estimateur d’importation intra-UE → FR**.
6. **Estimateur d’importation US → BJ**.
7. **Marchés Tesla (`TSLA`) & SpaceX (`SPCX`)** : présence des deux actifs, séries historiques et repères de valorisation.
8. **Paramètres site configurables** : présence des valeurs de repli valides (e-mail, WhatsApp, réseau EVM et taux ETH/EUR).
9. **Complétude des images catalogue** : vérification sur disque de toutes les images des 6 véhicules et des 13 accessoires.
10. **Conversion exacte EUR → Wei/ETH MetaMask** : précision exacte par arithmétique entière (`BigInt`).
