import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';

interface ConsentCategoryMeta {
  key: 'necessary' | 'analytics' | 'personalization' | 'communication';
  title: string;
  retention: string;
  cookies: string;
  description: string;
  locked?: boolean;
}

const CONSENT_CATEGORIES: ConsentCategoryMeta[] = [
  {
    key: 'necessary',
    title: 'Cookies strictement nécessaires',
    retention: 'Session à 6 mois',
    cookies: 'Session sécurisée · Préférences cookies',
    description:
      'Indispensables à la connexion sécurisée à votre compte, au fonctionnement du panier, aux paiements MetaMask et à la mémorisation de votre choix de confidentialité.',
    locked: true,
  },
  {
    key: 'analytics',
    title: 'Mesure d’audience & performance',
    retention: '6 mois max',
    cookies: 'Mesure de fluidité',
    description:
      'Permet de mesurer la fluidité du configurateur, des fiches véhicules et des graphiques de marché sans aucune revente de données ni ciblage publicitaire tiers.',
  },
  {
    key: 'personalization',
    title: 'Préférences catalogue & comparateur',
    retention: '6 mois max',
    cookies: 'Préférences catalogue',
    description:
      'Mémorise vos véhicules sélectionnés dans le comparateur, votre langue, votre devise d’affichage (USD, EUR, XOF) et vos simulations récentes.',
  },
  {
    key: 'communication',
    title: 'Accompagnement client & support',
    retention: '6 mois max',
    cookies: 'Contexte d’assistance',
    description:
      'Conserve le contexte de votre navigation lors d’une prise de contact directe par e-mail, formulaire ou WhatsApp avec un conseiller.',
  },
];

export function CookieConsent() {
  const {
    t,
    cookieConsent,
    isConsentBannerVisible,
    isConsentModalOpen,
    openConsentModal,
    closeConsentModal,
    saveCookieConsent,
    acceptAllCookies,
    rejectOptionalCookies,
  } = usePlatform();

  const [analytics, setAnalytics] = useState<boolean>(false);
  const [personalization, setPersonalization] = useState<boolean>(false);
  const [communication, setCommunication] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (cookieConsent) {
      setAnalytics(cookieConsent.analytics);
      setPersonalization(cookieConsent.personalization);
      setCommunication(cookieConsent.communication);
    } else {
      setAnalytics(false);
      setPersonalization(false);
      setCommunication(false);
    }
  }, [cookieConsent, isConsentModalOpen]);

  async function handleAcceptAll() {
    setSaving(true);
    try {
      await acceptAllCookies();
    } finally {
      setSaving(false);
    }
  }

  async function handleRejectAll() {
    setSaving(true);
    try {
      await rejectOptionalCookies();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveCustom() {
    setSaving(true);
    try {
      await saveCookieConsent({
        analytics,
        personalization,
        communication,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {isConsentBannerVisible && (
        <aside
          role="dialog"
          aria-label="Gestion du consentement aux cookies"
          className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-lg z-40 bg-white border border-black/20 rounded-lg shadow-xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-[#8A8A8A]">
                {t('cookie.kicker')}
              </p>
              <h2 className="font-display text-sm font-bold text-[#111111] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#111111] shrink-0" />
                <span>{t('cookie.title')}</span>
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void handleRejectAll()}
              disabled={saving}
              className="text-[11px] font-medium text-[#8A8A8A] hover:text-[#111111] underline whitespace-nowrap shrink-0"
            >
              {t('cookie.continue_without')}
            </button>
          </div>

          <p className="text-xs text-[#111111]/80 leading-relaxed">
            {t('cookie.body')}{' '}
            <Link to="/mentions-legales#cookies" className="underline font-medium text-[#111111]">
              {t('cookie.policy_link')}
            </Link>
            .
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleRejectAll()}
              className="flex-1 min-w-[130px] px-3.5 py-2 text-xs font-semibold border border-black/25 bg-white text-[#111111] rounded-md hover:border-black transition-colors whitespace-nowrap shrink-0"
            >
              {t('cookie.reject_all')}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleAcceptAll()}
              className="flex-1 min-w-[130px] px-3.5 py-2 text-xs font-semibold border border-[#111111] bg-[#111111] text-white rounded-md hover:bg-[#1C1C1C] transition-colors whitespace-nowrap shrink-0"
            >
              {t('cookie.accept_all')}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={openConsentModal}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#111111] bg-[#F4F4F4] rounded-md hover:bg-black/10 transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{t('cookie.customize')}</span>
            </button>
          </div>
        </aside>
      )}

      {isConsentModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
        >
          <div className="w-full max-w-2xl bg-white border border-black/15 rounded-lg shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-5 border-b border-black/10 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#8A8A8A]">{t('cookie.modal_sub')}</p>
                <h2 id="cookie-modal-title" className="font-display text-xl font-bold text-[#111111] mt-0.5">
                  {t('cookie.modal_title')}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeConsentModal}
                aria-label="Fermer les préférences"
                className="w-9 h-9 inline-flex items-center justify-center rounded-md hover:bg-[#F4F4F4] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[65vh] overflow-y-auto">
              <p className="text-xs text-[#111111]/80 leading-relaxed">
                Votre consentement est valable pour une durée maximale de 6 mois et peut être retiré à tout moment depuis
                le lien « Gestion des cookies » en pied de page. Aucune donnée personnelle n’est vendue à des courtiers ou
                régies publicitaires.
              </p>

              <div className="divide-y divide-black/10 border border-black/10 rounded-lg">
                {CONSENT_CATEGORIES.map((cat) => {
                  const checked =
                    cat.key === 'necessary'
                      ? true
                      : cat.key === 'analytics'
                        ? analytics
                        : cat.key === 'personalization'
                          ? personalization
                          : communication;

                  const toggle = () => {
                    if (cat.locked) return;
                    if (cat.key === 'analytics') setAnalytics((v) => !v);
                    if (cat.key === 'personalization') setPersonalization((v) => !v);
                    if (cat.key === 'communication') setCommunication((v) => !v);
                  };

                  return (
                    <div key={cat.key} className="p-4 flex items-start justify-between gap-4 bg-white">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-[#111111]">{cat.title}</h3>
                          <span className="text-[11px] text-[#8A8A8A]">· {cat.retention}</span>
                        </div>
                        <p className="text-[11px] font-mono text-[#8A8A8A]">{cat.cookies}</p>
                        <p className="text-xs text-[#111111]/80 leading-relaxed">{cat.description}</p>
                      </div>

                      <div className="shrink-0 pt-0.5">
                        {cat.locked ? (
                          <span className="text-xs font-semibold text-[#16A34A] whitespace-nowrap">
                            Toujours actif
                          </span>
                        ) : (
                          <button
                            type="button"
                            role="switch"
                            aria-checked={checked}
                            aria-label={`Activer ${cat.title}`}
                            onClick={toggle}
                            className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors ${
                              checked ? 'bg-[#111111] border-[#111111]' : 'bg-[#F4F4F4] border-black/20'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                checked ? 'translate-x-5' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {cookieConsent && (
                <div className="bg-[#F4F4F4] rounded-md px-4 py-3 text-xs text-[#111111]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span>
                    Preuve enregistrée : <strong className="font-mono">{cookieConsent.consentId}</strong> · Version{' '}
                    <span className="font-mono">{cookieConsent.version}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[#8A8A8A]">
                    {new Date(cookieConsent.updatedAt).toLocaleString('fr-FR')}
                  </span>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-black/10 bg-[#F4F4F4] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <Link
                to="/mentions-legales"
                onClick={closeConsentModal}
                className="text-xs font-medium text-[#111111] underline text-center sm:text-left"
              >
                Consulter la politique RGPD complète
              </Link>
              <div className="flex flex-wrap items-center gap-2 justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleRejectAll()}
                  className="px-4 py-2 text-xs font-semibold border border-black/25 bg-white text-[#111111] rounded-md hover:border-black whitespace-nowrap shrink-0"
                >
                  {t('cookie.reject_optional')}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveCustom()}
                  className="px-4 py-2 text-xs font-semibold border border-[#111111] bg-white text-[#111111] rounded-md hover:bg-black/5 whitespace-nowrap shrink-0"
                >
                  {t('cookie.save_choices')}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleAcceptAll()}
                  className="px-4 py-2 text-xs font-semibold bg-[#111111] text-white rounded-md hover:bg-[#1C1C1C] whitespace-nowrap shrink-0"
                >
                  {t('cookie.accept_all')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
