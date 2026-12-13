import { useEffect, useState, type FormEvent } from 'react';
import { Download, Lock, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import type { GdprRightType } from '../../shared/types';

interface ConsentHistoryRow {
  id: string;
  consent_type: string;
  accepted: boolean;
  policy_version: string;
  recorded_at: string;
}

const PROCESSING_REGISTRY = [
  {
    purpose: 'Authentification & gestion du compte client',
    data: 'Nom, e-mail, pays de résidence, historique de connexion sécurisée',
    legalBasis: 'Exécution contractuelle (CCPA US & Art. 6.1.b RGPD)',
    retention: 'Durée du compte + 3 ans après dernière activité',
  },
  {
    purpose: 'Commandes véhicules, bornes, accessoires & MY TESLA PLAN',
    data: 'Configurations, devis, factures, suivi d’échéancier',
    legalBasis: 'Exécution contractuelle & obligations comptables',
    retention: '10 ans (obligations légales et fiscales)',
  },
  {
    purpose: 'Vérification des règlements via portefeuille personnel MetaMask',
    data: 'Adresse publique de portefeuille, référence de règlement horodatée, montant réglé',
    legalBasis: 'Exécution contractuelle & prévention de la fraude',
    retention: '10 ans (audit comptable · aucune coordonnée bancaire collectée)',
  },
  {
    purpose: 'Gestion des consentements & traceurs de confidentialité',
    data: 'Identifiant de preuve horodaté, choix par catégorie, pays de connexion',
    legalBasis: 'Obligation légale & preuve de consentement',
    retention: '6 mois (recommandation CNIL / CCPA)',
  },
  {
    purpose: 'Suivi marchés TSLA / SpaceX & assistance WhatsApp / E-mail',
    data: 'Demandes de renseignements, préférences de contact',
    legalBasis: 'Consentement ou intérêt légitime de réponse',
    retention: '3 ans à compter du dernier échange',
  },
];

const COOKIE_INVENTORY = [
  {
    name: 'Session client sécurisée',
    category: 'Strictement nécessaire',
    purpose: 'Maintien sécurisé de votre connexion et protection contre les accès non autorisés.',
    duration: '7 jours maximum',
  },
  {
    name: 'Préférences de confidentialité',
    category: 'Strictement nécessaire',
    purpose: 'Sauvegarde de vos préférences cookies et de votre preuve horodatée de consentement.',
    duration: '6 mois (180 jours)',
  },
  {
    name: 'Mesure de fluidité (optionnel)',
    category: 'Mesure d’audience (optionnel)',
    purpose: 'Évaluation interne de la rapidité du configurateur et des pages modèles sans profilage publicitaire.',
    duration: '6 mois (si accepté)',
  },
  {
    name: 'Préférences catalogue (optionnel)',
    category: 'Préférences catalogue (optionnel)',
    purpose: 'Mémorisation des modèles comparés, de la langue et de la devise d’affichage (USD, EUR, XOF).',
    duration: '6 mois (si accepté)',
  },
  {
    name: 'Contexte d’assistance (optionnel)',
    category: 'Accompagnement client (optionnel)',
    purpose: 'Conservation du contexte véhicule, recharge ou marché lors de vos échanges avec un conseiller.',
    duration: '6 mois (si accepté)',
  },
];

export function LegalPage() {
  const {
    siteSettings,
    user,
    accessToken,
    cookieConsent,
    openConsentModal,
    acceptAllCookies,
    rejectOptionalCookies,
    showToast,
  } = usePlatform();

  const [rightType, setRightType] = useState<GdprRightType>('access');
  const [email, setEmail] = useState(user?.email ?? '');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [requestRef, setRequestRef] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [consentHistory, setConsentHistory] = useState<ConsentHistoryRow[]>([]);

  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
  }, [user?.email, email]);

  useEffect(() => {
    async function loadConsentAudit() {
      try {
        const headers: Record<string, string> = {};
        if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
        const res = await fetch('/api/v1/privacy/consent', { headers });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.history)) {
          setConsentHistory(data.history);
        }
      } catch {
        // Non-blocking audit history read
      }
    }
    void loadConsentAudit();
  }, [accessToken, cookieConsent]);

  async function handleExportData() {
    if (!user) {
      showToast('Connectez-vous à votre espace client pour exporter vos données.');
      return;
    }
    setExporting(true);
    try {
      const headers: Record<string, string> = {};
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      const res = await fetch('/api/v1/privacy/export', { headers });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || 'Export des données indisponible.');
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'voltaxis-donnees-personnelles.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast('Archive personnelle de vos données téléchargée.');
    } catch {
      showToast('Erreur réseau lors du téléchargement.');
    } finally {
      setExporting(false);
    }
  }

  async function handleSubmitGdprRequest(e: FormEvent) {
    e.preventDefault();
    setRequestError(null);
    setRequestRef(null);
    setSubmitting(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      const res = await fetch('/api/v1/privacy/requests', {
        method: 'POST',
        headers,
        body: JSON.stringify({ email, rightType, details }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRequestError(data.error || 'Impossible d’enregistrer la demande.');
        return;
      }
      setRequestRef(data.reference ?? 'PRIV-2026');
      setDetails('');
      showToast('Demande enregistrée. Délai légal de traitement : 30 jours maximum.');
    } catch {
      setRequestError('Erreur réseau lors de la soumission.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-6 py-12 space-y-12">
      <header className="border-b border-black/10 pb-8 space-y-4">
        <p className="text-xs font-medium text-[#8A8A8A]">
          Cadre Juridique &amp; Conformité · 1. États-Unis (CCPA/CPRA · SEC/FTC) · 2. France &amp; UE (RGPD 2016/679 · CNIL)
        </p>
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight">
          Mentions Légales, Conditions Générales &amp; Confidentialité
        </h1>
        <p className="text-sm text-[#111111]/80 max-w-3xl leading-relaxed">
          VoltAxis Mobility &amp; Capital opère selon les standards américains de transparence (États-Unis — marché
          prioritaire : Californie CCPA/CPRA, Texas &amp; règles fédérales) et le Règlement Général sur la Protection
          des Données européen (RGPD France &amp; CNIL). Aucune coordonnée de carte bancaire n’est collectée ni
          conservée grâce au règlement direct depuis votre portefeuille personnel MetaMask.
        </p>
        <nav aria-label="Navigation des sections légales" className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-xs font-medium">
          <a href="#identite" className="text-[#111111] hover:underline whitespace-nowrap">
            01. Mentions Légales &amp; Juridictions (US &amp; FR)
          </a>
          <a href="#conditions" className="text-[#111111] hover:underline whitespace-nowrap">
            02. Conditions de Vente &amp; Superchargeurs
          </a>
          <a href="#registre" className="text-[#111111] hover:underline whitespace-nowrap">
            03. Confidentialité &amp; Registre (CCPA / RGPD)
          </a>
          <a href="#cookies" className="text-[#111111] hover:underline whitespace-nowrap">
            04. Cookies &amp; Consentement
          </a>
          <a href="#securite" className="text-[#111111] hover:underline whitespace-nowrap">
            05. Sécurité &amp; Règlements Vérifiés
          </a>
          <a href="#droits-rgpd" className="text-[#E82127] font-semibold hover:underline whitespace-nowrap">
            06. Exercer vos droits (CCPA / RGPD)
          </a>
        </nav>
      </header>

      <section id="identite" className="space-y-4 text-sm leading-relaxed text-[#111111]/85">
        <h2 className="font-display text-xl font-bold text-[#111111]">
          01. Mentions Légales, Éditeur &amp; Juridictions (États-Unis en priorité · France en second)
        </h2>
        <p>
          <strong>{siteSettings.brandName}</strong> — {siteSettings.legalNotice}
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 text-xs">
          <div className="border border-black/10 rounded-lg p-4 bg-[#F4F4F4] space-y-1.5">
            <p className="font-semibold text-[#111111]">1. Pôle États-Unis (Principal · US Privacy)</p>
            <p className="text-[#111111]/80">
              Conformité CCPA / CPRA (Californie), Texas Data Privacy &amp; Consumer Protection Act. Droit permanent
              de refus de revente ou de partage des données (« Do Not Sell or Share My Personal Information »).
            </p>
            <p className="font-mono text-[#111111]/85 pt-1">{siteSettings.contactEmail}</p>
          </div>
          <div className="border border-black/10 rounded-lg p-4 bg-[#F4F4F4] space-y-1.5">
            <p className="font-semibold text-[#111111]">2. Pôle France &amp; UE (DPO / CNIL)</p>
            <p className="text-[#111111]/80">
              Application stricte du RGPD (UE) 2016/679 et de la Loi Informatique et Libertés. Autorité compétente :
              CNIL (3 Place de Fontenoy, 75334 Paris Cedex 07 · www.cnil.fr).
            </p>
            <p className="text-[#8A8A8A]">Réponse sous 30 jours max. (Art. 12.3 RGPD)</p>
          </div>
          <div className="border border-black/10 rounded-lg p-4 bg-[#F4F4F4] space-y-1.5">
            <p className="font-semibold text-[#111111]">Séparation des activités &amp; Information boursière</p>
            <p className="text-[#8A8A8A]">
              Les commandes de véhicules, bornes et accessoires sont isolées du suivi des marchés NASDAQ : TSLA et
              SpaceX (SPCX). Les données boursières sont informatives et ne constituent pas un conseil financier.
            </p>
          </div>
        </div>
      </section>

      <section id="conditions" className="space-y-4 text-sm leading-relaxed text-[#111111]/85">
        <h2 className="font-display text-xl font-bold text-[#111111]">
          02. Conditions de Vente, MY TESLA PLAN &amp; Politique Superchargeurs
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="border border-black/10 rounded-lg p-5 bg-white space-y-2">
            <h3 className="font-display text-sm font-bold text-[#111111]">
              Commandes véhicules, accessoires &amp; Paiement sur le site
            </h3>
            <p className="text-[#111111]/80 leading-relaxed">
              Toute configuration génère un devis daté valable 14 jours. Aux États-Unis — marché principal — les ventes
              et réservations suivent les conditions fédérales et d’État applicables à l’allocation retenue. En Europe
              (France), vous disposez du délai légal de rétractation de 14 jours sur les accessoires non activés (hors
              licences logicielles activées à distance sur votre véhicule) et de la garantie légale de conformité de
              2 ans en complément des garanties batterie (8 ans).
            </p>
          </div>
          <div className="border border-black/10 rounded-lg p-5 bg-white space-y-2">
            <h3 className="font-display text-sm font-bold text-[#111111]">
              Politique d’Utilisation Équitable Superchargeurs &amp; Énergie
            </h3>
            <p className="text-[#111111]/80 leading-relaxed">
              Conformément à la politique d’utilisation équitable des Superchargeurs (États-Unis et France), l’usage
              commercial intensif (taxis, VTC non agréés ou flottes logistiques hors contrat professionnel dédié) sur
              les stations publiques est encadré pour préserver la disponibilité des bornes. Des frais d’occupation
              injustifiée s’appliquent après la fin de charge lorsque la station dépasse 50 % d’occupation.
            </p>
          </div>
        </div>
      </section>

      <section id="registre" className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#111111]">
            03. Registre transparent des traitements &amp; Bases légales
          </h2>
          <p className="text-xs text-[#8A8A8A] mt-1">
            Voici l’ensemble des finalités pour lesquelles vos données personnelles peuvent être traitées sur la
            plateforme.
          </p>
        </div>

        <div className="border border-black/10 rounded-lg overflow-x-auto bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F4F4] border-b border-black/10 text-[#111111]">
              <tr>
                <th className="py-3 px-4 font-semibold">Finalité</th>
                <th className="py-3 px-4 font-semibold">Catégories de données</th>
                <th className="py-3 px-4 font-semibold">Base légale</th>
                <th className="py-3 px-4 font-semibold">Conservation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10">
              {PROCESSING_REGISTRY.map((row) => (
                <tr key={row.purpose}>
                  <td className="py-3 px-4 font-semibold text-[#111111]">{row.purpose}</td>
                  <td className="py-3 px-4 text-[#111111]/80">{row.data}</td>
                  <td className="py-3 px-4 text-[#111111]/80">{row.legalBasis}</td>
                  <td className="py-3 px-4 text-[#8A8A8A]">{row.retention}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="cookies" className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#111111]">
              04. Politique des cookies &amp; Centre de consentement (États-Unis / France)
            </h2>
            <p className="text-xs text-[#8A8A8A] mt-1">
              Vous pouvez accepter, refuser ou personnaliser chaque catégorie à tout moment. Durée maximale : 6 mois.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void rejectOptionalCookies()}
              className="px-3.5 py-2 text-xs font-semibold border border-black/20 rounded-md bg-white hover:border-black whitespace-nowrap"
            >
              Refuser les optionnels
            </button>
            <button
              type="button"
              onClick={openConsentModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#111111] text-white rounded-md hover:bg-[#1C1C1C] whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Personnaliser mes cookies</span>
            </button>
            <button
              type="button"
              onClick={() => void acceptAllCookies()}
              className="px-3.5 py-2 text-xs font-semibold border border-[#111111] rounded-md bg-white hover:bg-[#F4F4F4] whitespace-nowrap"
            >
              Tout accepter
            </button>
          </div>
        </div>

        <div className="border border-black/10 rounded-lg p-5 bg-[#F4F4F4] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="space-y-1">
            <p className="font-semibold text-[#111111] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
              <span>État actuel de votre consentement</span>
            </p>
            {cookieConsent ? (
              <p className="text-[#111111]/80">
                Preuve <span className="font-mono font-semibold">{cookieConsent.consentId}</span> enregistrée le{' '}
                <span className="font-mono">{new Date(cookieConsent.updatedAt).toLocaleString('fr-FR')}</span> ·{' '}
                Nécessaires : <strong>Actifs</strong> · Audience :{' '}
                <strong>{cookieConsent.analytics ? 'Acceptée' : 'Refusée'}</strong> · Personnalisation :{' '}
                <strong>{cookieConsent.personalization ? 'Acceptée' : 'Refusée'}</strong> · Support :{' '}
                <strong>{cookieConsent.communication ? 'Accepté' : 'Refusé'}</strong>
              </p>
            ) : (
              <p className="text-[#8A8A8A]">
                Aucun consentement optionnel enregistré pour le moment (seuls les traceurs strictement nécessaires sont
                utilisés).
              </p>
            )}
          </div>
        </div>

        <div className="border border-black/10 rounded-lg overflow-x-auto bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F4F4] border-b border-black/10 text-[#111111]">
              <tr>
                <th className="py-3 px-4 font-semibold">Traceur</th>
                <th className="py-3 px-4 font-semibold">Catégorie</th>
                <th className="py-3 px-4 font-semibold">Finalité précise</th>
                <th className="py-3 px-4 font-semibold">Durée</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10">
              {COOKIE_INVENTORY.map((c) => (
                <tr key={c.name}>
                  <td className="py-3 px-4 font-semibold text-[#111111]">{c.name}</td>
                  <td className="py-3 px-4 text-[#111111]/85">{c.category}</td>
                  <td className="py-3 px-4 text-[#111111]/80">{c.purpose}</td>
                  <td className="py-3 px-4 font-mono text-[#8A8A8A] whitespace-nowrap">{c.duration}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="securite" className="space-y-3 text-sm leading-relaxed text-[#111111]/85">
        <h2 className="font-display text-xl font-bold text-[#111111] flex items-center gap-2">
          <Lock className="w-5 h-5 text-[#111111]" />
          <span>05. Sécurité des données &amp; Règlements Vérifiés</span>
        </h2>
        <p>
          Les comptes, commandes, échéanciers MY TESLA PLAN et preuves de consentement sont protégés selon les plus hauts
          standards de confidentialité et de cloisonnement, garantissant un accès strictement réservé à votre espace
          personnel. Tous les échanges sur le site sont intégralement protégés de bout en bout et une double
          vérification de sécurité est activable directement dans votre compte client.
        </p>
        <p>
          Lors des règlements effectués via <strong>MetaMask</strong>, aucune phrase secrète, clé privée ou coordonnée de
          carte bancaire n’est jamais demandée ni conservée : vous approuvez directement chaque paiement depuis votre
          portefeuille personnel avec émission d’une quittance datée.
        </p>
      </section>

      <section id="droits-rgpd" className="space-y-6 border-t border-black/10 pt-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#111111]">
              06. Exercer vos droits (CCPA États-Unis &amp; RGPD Articles 15 à 22 France)
            </h2>
            <p className="text-xs text-[#8A8A8A] mt-1">
              Accès, rectification, suppression, limitation, opposition ou récupération complète de vos données personnelles.
            </p>
          </div>
          {user && (
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportData()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border border-[#111111] text-[#111111] bg-white rounded-md hover:bg-[#F4F4F4] disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? 'Préparation de l’archive...' : 'Télécharger l’archive de mes données'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleSubmitGdprRequest}
            className="lg:col-span-7 border border-black/10 rounded-lg p-6 bg-[#F4F4F4] space-y-4"
          >
            <h3 className="font-display text-base font-bold text-[#111111]">
              Formulaire officiel d’exercice de vos droits
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="rgpd-right" className="block text-xs font-medium mb-1">
                  Droit exercé
                </label>
                <select
                  id="rgpd-right"
                  value={rightType}
                  onChange={(e) => setRightType(e.target.value as GdprRightType)}
                  className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-xs"
                >
                  <option value="access">Droit d’accès (Art. 15 / CCPA)</option>
                  <option value="rectification">Droit de rectification (Art. 16)</option>
                  <option value="erasure">Droit à l’effacement / suppression (Art. 17)</option>
                  <option value="portability">Droit à la portabilité des données (Art. 20)</option>
                  <option value="restriction">Droit à la limitation (Art. 18)</option>
                  <option value="objection">Droit d’opposition (Art. 21)</option>
                </select>
              </div>
              <div>
                <label htmlFor="rgpd-email" className="block text-xs font-medium mb-1">
                  E-mail du titulaire
                </label>
                <input
                  id="rgpd-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-xs"
                  placeholder="vous@exemple.com"
                />
              </div>
            </div>

            <div>
              <label htmlFor="rgpd-details" className="block text-xs font-medium mb-1">
                Précisions complémentaires (optionnel)
              </label>
              <textarea
                id="rgpd-details"
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-black/15 rounded-md text-xs"
                placeholder="Ex : Suppression de mon compte ou rectification de mon adresse de livraison..."
              />
            </div>

            {requestError && <p className="text-xs text-[#DC2626] font-medium">{requestError}</p>}
            {requestRef && (
              <p className="text-xs text-[#16A34A] font-semibold">
                Requête enregistrée sous la référence <span className="font-mono">{requestRef}</span>. Traitement sous 30
                jours maximum.
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C] disabled:opacity-50"
            >
              {submitting ? 'Transmission...' : 'Transmettre ma demande'}
            </button>
          </form>

          <div className="lg:col-span-5 border border-black/10 rounded-lg p-6 bg-white space-y-4">
            <h3 className="font-display text-base font-bold text-[#111111]">
              Journal certifié de vos consentements
            </h3>
            {!user ? (
              <p className="text-xs text-[#8A8A8A] leading-relaxed">
                Connectez-vous à votre compte client pour consulter l’historique daté de vos consentements et
                télécharger l’archive complète de vos données personnelles.
              </p>
            ) : consentHistory.length === 0 ? (
              <p className="text-xs text-[#8A8A8A] leading-relaxed">
                Enregistrez ou modifiez vos préférences de cookies pour voir apparaître ici votre historique complet
                horodaté.
              </p>
            ) : (
              <div className="divide-y divide-black/10 max-h-60 overflow-y-auto text-xs">
                {consentHistory.map((h) => (
                  <div key={h.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-[#111111]">{h.consent_type}</p>
                      <p className="text-[11px] text-[#8A8A8A]">
                        {new Date(h.recorded_at).toLocaleString('fr-FR')} · v{h.policy_version}
                      </p>
                    </div>
                    <span className={`font-semibold ${h.accepted ? 'text-[#16A34A]' : 'text-[#8A8A8A]'}`}>
                      {h.accepted ? 'Accepté' : 'Refusé'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
