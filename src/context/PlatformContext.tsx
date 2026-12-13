import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type {
  AccessoryItem,
  ConfigSelectionPayload,
  CookieConsentPreferences,
  CurrencyCode,
  LanguageCode,
  MarketAssetSnapshot,
  QuoteBreakdown,
  RbacRoleCode,
  SiteSettings,
  VehicleModel,
} from '../../shared/types';
import {
  detectBrowserLocale,
  LOCALE_STORAGE_KEY,
  SUPPORTED_CURRENCIES,
  SUPPORTED_LANGUAGES,
  translate,
} from '../utils/i18n';

const CONSENT_STORAGE_KEY = 'va_cookie_consent_v1';

function readStoredConsent(): CookieConsentPreferences | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookieConsentPreferences>;
    if (typeof parsed.analytics !== 'boolean' || typeof parsed.consentId !== 'string') return null;
    // Enforce 6-month CNIL retention window (180 days)
    if (parsed.updatedAt) {
      const ageMs = Date.now() - new Date(parsed.updatedAt).getTime();
      if (ageMs > 180 * 24 * 60 * 60 * 1000) return null;
    }
    return {
      necessary: true,
      analytics: parsed.analytics,
      personalization: Boolean(parsed.personalization),
      communication: Boolean(parsed.communication),
      version: parsed.version || '2026.1-FR',
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      consentId: parsed.consentId,
    };
  } catch {
    return null;
  }
}

function readInitialLocale(): {
  language: LanguageCode;
  currency: CurrencyCode;
  isAuto: boolean;
} {
  const auto = detectBrowserLocale();
  if (typeof window === 'undefined') {
    return { ...auto, isAuto: true };
  }
  try {
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (!raw) return { ...auto, isAuto: true };
    const parsed = JSON.parse(raw) as { language?: string; currency?: string };
    const validLang = SUPPORTED_LANGUAGES.some((l) => l.code === parsed.language)
      ? (parsed.language as LanguageCode)
      : auto.language;
    const validCurr = SUPPORTED_CURRENCIES.includes(parsed.currency as CurrencyCode)
      ? (parsed.currency as CurrencyCode)
      : auto.currency;
    return { language: validLang, currency: validCurr, isAuto: false };
  } catch {
    return { ...auto, isAuto: true };
  }
}

export interface AuthUser {
  id: string;
  email: string;
  roles: RbacRoleCode[];
  profile?: {
    full_name?: string;
    residence_country?: string;
    preferred_currency?: string;
  } | null;
}

export interface CartAccessoryLine {
  accessory: AccessoryItem;
  quantity: number;
}

export interface CartVehicleLine {
  configuration: ConfigSelectionPayload;
  quote: QuoteBreakdown;
}

const FALLBACK_SITE_SETTINGS: SiteSettings = {
  brandName: 'VoltAxis Mobility & Capital',
  contactEmail: 'contact@voltaxis-mobility.example',
  whatsappNumber: '+33600000000',
  whatsappPrefill:
    'Bonjour, je souhaite comprendre l’évolution des marchés Tesla (TSLA) et SpaceX (SPCX) et investir.',
  supportPhone: '+33 1 80 00 00 00',
  supportHours: 'Lundi – Samedi · 09:00 – 19:00 CET',
  parisOfficeNote: 'Marché de lancement France (EUR TTC)',
  investmentHeadline: 'Suivi des marchés Tesla (TSLA) & SpaceX (SPCX)',
  investmentContactNote:
    'Paiement sur ce site. Écrivez-nous directement par WhatsApp ou e-mail pour comprendre le fonctionnement des marchés et être orienté vers les meilleurs courtiers adaptés à votre profil.',
  legalNotice:
    'Entreprise indépendante spécialisée dans l’écosystème Tesla et le suivi documentaire des marchés TSLA / SpaceX. Aucune affiliation officielle avec Tesla Inc. ou SpaceX.',
  cryptoWalletAddress: '',
  cryptoNetworkName: 'Ethereum Mainnet / Sepolia',
  cryptoEthEurRate: 3200,
};

interface PlatformContextValue {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
  isAutoLocale: boolean;
  resetToAutoLocale: () => void;
  t: (key: string) => string;
  user: AuthUser | null;
  accessToken: string | null;
  supabaseConfigured: boolean;
  authLoading: boolean;
  refreshUser: (tokenOverride?: string | null) => Promise<void>;
  setSessionToken: (token: string | null) => void;
  logout: () => Promise<void>;
  siteSettings: SiteSettings;
  refreshSiteSettings: () => Promise<void>;
  cartVehicle: CartVehicleLine | null;
  setCartVehicle: (v: CartVehicleLine | null) => void;
  cartAccessories: CartAccessoryLine[];
  addAccessoryToCart: (item: AccessoryItem, qty?: number) => boolean;
  updateAccessoryQty: (id: string, qty: number) => void;
  clearCart: () => void;
  cartCount: number;
  isCartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  requireAuthForAction: (toastMessage?: string, redirectPath?: string) => boolean;
  compareSlugs: string[];
  toggleCompareSlug: (slug: string) => void;
  toast: string | null;
  showToast: (msg: string) => void;
  cookieConsent: CookieConsentPreferences | null;
  isConsentBannerVisible: boolean;
  isConsentModalOpen: boolean;
  openConsentModal: () => void;
  closeConsentModal: () => void;
  saveCookieConsent: (prefs: {
    analytics: boolean;
    personalization: boolean;
    communication: boolean;
  }) => Promise<void>;
  acceptAllCookies: () => Promise<void>;
  rejectOptionalCookies: () => Promise<void>;
  isChatOpen: boolean;
  setChatOpen: (open: boolean) => void;
  chatVehicleRequest: { vehicle: VehicleModel; requestId: number } | null;
  openAgentChatForVehicle: (vehicle: VehicleModel) => void;
  clearChatVehicleRequest: () => void;
  chatAccessoryRequest: { accessory: AccessoryItem; requestId: number } | null;
  openAgentChatForAccessory: (accessory: AccessoryItem) => void;
  clearChatAccessoryRequest: () => void;
  liveMarkets: {
    tsla: MarketAssetSnapshot | null;
    spcx: MarketAssetSnapshot | null;
    tslaPoints: number[];
    spcxPoints: number[];
    tslaLivePrice: number;
    tslaLiveChangePct: number;
    spcxLivePrice: number;
    spcxValuationB: number;
    spcxTrendPct: number;
    tickSeq: number;
  };
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

export function PlatformProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [initialLocale] = useState(() => readInitialLocale());
  const [language, setLanguageState] = useState<LanguageCode>(initialLocale.language);
  const [currency, setCurrencyState] = useState<CurrencyCode>(initialLocale.currency);
  const [isAutoLocale, setIsAutoLocale] = useState<boolean>(initialLocale.isAuto);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
      document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    }
  }, [language]);

  const setLanguage = useCallback(
    (lang: LanguageCode) => {
      setLanguageState(lang);
      setIsAutoLocale(false);
      try {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, JSON.stringify({ language: lang, currency }));
      } catch {
        // ignore storage errors
      }
    },
    [currency],
  );

  const setCurrency = useCallback(
    (curr: CurrencyCode) => {
      setCurrencyState(curr);
      setIsAutoLocale(false);
      try {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, JSON.stringify({ language, currency: curr }));
      } catch {
        // ignore storage errors
      }
    },
    [language],
  );

  const resetToAutoLocale = useCallback(() => {
    const auto = detectBrowserLocale();
    setLanguageState(auto.language);
    setCurrencyState(auto.currency);
    setIsAutoLocale(true);
    try {
      window.localStorage.removeItem(LOCALE_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const t = useCallback((key: string) => translate(language, key), [language]);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [supabaseConfigured, setSupabaseConfigured] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(FALLBACK_SITE_SETTINGS);

  const [cartVehicle, setCartVehicleState] = useState<CartVehicleLine | null>(null);
  const [cartAccessories, setCartAccessories] = useState<CartAccessoryLine[]>([]);
  const [isCartOpen, setCartOpenState] = useState<boolean>(false);
  const [compareSlugs, setCompareSlugs] = useState<string[]>(['model-3', 'model-y']);
  const [toast, setToast] = useState<string | null>(null);
  const [cookieConsent, setCookieConsent] = useState<CookieConsentPreferences | null>(() => readStoredConsent());
  const [isConsentModalOpen, setConsentModalOpen] = useState<boolean>(false);
  const [isChatOpen, setChatOpen] = useState<boolean>(false);
  const [chatVehicleRequest, setChatVehicleRequest] = useState<{ vehicle: VehicleModel; requestId: number } | null>(null);
  const [chatAccessoryRequest, setChatAccessoryRequest] = useState<{ accessory: AccessoryItem; requestId: number } | null>(null);

  const [tslaSnap, setTslaSnap] = useState<MarketAssetSnapshot | null>(null);
  const [spcxSnap, setSpcxSnap] = useState<MarketAssetSnapshot | null>(null);
  const [tslaPoints, setTslaPoints] = useState<number[]>([354.1, 355.85, 351.94, 356.2, 363.9, 367.2, 358.36, 357.9, 358.8, 358.36]);
  const [spcxPoints, setSpcxPoints] = useState<number[]>([133.4, 130.78, 134.25, 136.1, 138.85, 139.34, 137.98, 137.6, 138.1, 137.98]);
  const [tslaLivePrice, setTslaLivePrice] = useState<number>(358.36);
  const [tslaLiveChangePct, setTslaLiveChangePct] = useState<number>(1.69);
  const [spcxLivePrice, setSpcxLivePrice] = useState<number>(137.98);
  const [spcxValuationB, setSpcxValuationB] = useState<number>(1809.2);
  const [spcxTrendPct, setSpcxTrendPct] = useState<number>(2.1);
  const [tickSeq, setTickSeq] = useState<number>(0);

  useEffect(() => {
    let active = true;
    const loadMarkets = async () => {
      try {
        const res = await fetch('/api/v1/market/assets');
        if (!res.ok) return;
        const data = await res.json();
        const assets = (data.assets ?? []) as MarketAssetSnapshot[];
        if (!active) return;

        const tsla = assets.find((a) => a.symbol === 'TSLA') ?? null;
        const spcx = assets.find((a) => a.symbol === 'SPCX') ?? null;

        if (tsla) {
          setTslaSnap(tsla);
          setTslaLivePrice(tsla.priceUsd);
          setTslaLiveChangePct(tsla.changePct);
          const pts = (tsla.series?.['1D'] ?? []).slice(-12).map((p) => p.priceUsd);
          if (pts.length >= 4) setTslaPoints(pts);
        }
        if (spcx) {
          setSpcxSnap(spcx);
          setSpcxLivePrice(spcx.priceUsd);
          const valB = spcx.marketCapBillionsUsd || 1809.2;
          setSpcxValuationB(valB);
          setSpcxTrendPct(spcx.changePct);
          const pts = (spcx.series?.['1D'] ?? spcx.series?.['1M'] ?? []).slice(-12).map((p) => p.priceUsd);
          if (pts.length >= 4) setSpcxPoints(pts);
        }
      } catch {
        // Keep smooth baseline values on transient network glitch
      }
    };

    void loadMarkets();
    const pollTimer = setInterval(() => void loadMarkets(), 45000);
    return () => {
      active = false;
      clearInterval(pollTimer);
    };
  }, []);

  // Synchronized smooth visual heartbeat every 2.2s across header ticker, menu curve & chat charts
  useEffect(() => {
    const wave = [0.0018, -0.0011, 0.0024, -0.0009, 0.0015, 0.0008, -0.0017, 0.0021];
    let step = 0;
    const timer = setInterval(() => {
      const factor = wave[step % wave.length];
      const spcxFactor = wave[(step + 3) % wave.length];
      step += 1;
      setTickSeq((s) => s + 1);

      setTslaPoints((prev) => {
        const baseAnchor = tslaSnap?.priceUsd ?? prev[prev.length - 1] ?? 358.36;
        const nextVal = Number((baseAnchor * (1 + factor)).toFixed(2));
        setTslaLivePrice(nextVal);
        if (tslaSnap) {
          const prevClose = tslaSnap.previousCloseUsd || baseAnchor;
          const pct = Number((((nextVal - prevClose) / prevClose) * 100).toFixed(2));
          setTslaLiveChangePct(pct);
        }
        return [...prev.slice(1), nextVal];
      });

      setSpcxPoints((prev) => {
        const baseAnchor = spcxSnap?.priceUsd ?? prev[prev.length - 1] ?? 137.98;
        const nextVal = Number((baseAnchor * (1 + spcxFactor)).toFixed(2));
        setSpcxLivePrice(nextVal);
        if (spcxSnap) {
          const prevClose = spcxSnap.previousCloseUsd || baseAnchor;
          const pct = Number((((nextVal - prevClose) / prevClose) * 100).toFixed(2));
          setSpcxTrendPct(pct);
        }
        return [...prev.slice(1), nextVal];
      });
    }, 2200);
    return () => clearInterval(timer);
  }, [tslaSnap, spcxSnap]);

  const liveMarkets = useMemo(
    () => ({
      tsla: tslaSnap,
      spcx: spcxSnap,
      tslaPoints,
      spcxPoints,
      tslaLivePrice,
      tslaLiveChangePct,
      spcxLivePrice,
      spcxValuationB,
      spcxTrendPct,
      tickSeq,
    }),
    [
      tslaSnap,
      spcxSnap,
      tslaPoints,
      spcxPoints,
      tslaLivePrice,
      tslaLiveChangePct,
      spcxLivePrice,
      spcxValuationB,
      spcxTrendPct,
      tickSeq,
    ],
  );

  const openAgentChatForVehicle = useCallback((vehicle: VehicleModel) => {
    setChatVehicleRequest({ vehicle, requestId: Date.now() });
    setChatOpen(true);
  }, []);

  const clearChatVehicleRequest = useCallback(() => {
    setChatVehicleRequest(null);
  }, []);

  const openAgentChatForAccessory = useCallback((accessory: AccessoryItem) => {
    setChatAccessoryRequest({ accessory, requestId: Date.now() });
    setChatOpen(true);
  }, []);

  const clearChatAccessoryRequest = useCallback(() => {
    setChatAccessoryRequest(null);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const persistConsentState = useCallback(
    async (prefs: { analytics: boolean; personalization: boolean; communication: boolean }, toastMsg: string) => {
      const localFallback: CookieConsentPreferences = {
        necessary: true,
        analytics: prefs.analytics,
        personalization: prefs.personalization,
        communication: prefs.communication,
        version: '2026.1-FR',
        updatedAt: new Date().toISOString(),
        consentId: `CNS-${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
      };

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
        const res = await fetch('/api/v1/privacy/consent', {
          method: 'POST',
          headers,
          body: JSON.stringify(prefs),
        });
        if (res.ok) {
          const data = await res.json();
          const saved = (data.consent as CookieConsentPreferences) ?? localFallback;
          window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(saved));
          setCookieConsent(saved);
          setConsentModalOpen(false);
          showToast(toastMsg);
          return;
        }
      } catch {
        // Fallback to localStorage persistence if server unreachable
      }

      window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(localFallback));
      setCookieConsent(localFallback);
      setConsentModalOpen(false);
      showToast(toastMsg);
    },
    [accessToken, showToast],
  );

  const saveCookieConsent = useCallback(
    async (prefs: { analytics: boolean; personalization: boolean; communication: boolean }) => {
      await persistConsentState(prefs, 'Préférences de confidentialité enregistrées (valables 6 mois).');
    },
    [persistConsentState],
  );

  const acceptAllCookies = useCallback(async () => {
    await persistConsentState(
      { analytics: true, personalization: true, communication: true },
      'Tous les cookies ont été acceptés. Vous pouvez modifier ce choix à tout moment.',
    );
  }, [persistConsentState]);

  const rejectOptionalCookies = useCallback(async () => {
    await persistConsentState(
      { analytics: false, personalization: false, communication: false },
      'Seuls les cookies strictement nécessaires restent actifs.',
    );
  }, [persistConsentState]);

  const openConsentModal = useCallback(() => setConsentModalOpen(true), []);
  const closeConsentModal = useCallback(() => setConsentModalOpen(false), []);
  const isConsentBannerVisible = cookieConsent === null && !isConsentModalOpen;

  const refreshSiteSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/site-settings');
      if (res.ok) {
        const data = await res.json();
        if (data.settings) setSiteSettings(data.settings);
      }
    } catch {
      // Keep fallback settings
    }
  }, []);

  useEffect(() => {
    void refreshSiteSettings();
  }, [refreshSiteSettings]);

  const refreshUser = useCallback(
    async (tokenOverride?: string | null) => {
      setAuthLoading(true);
      try {
        const statusRes = await fetch('/api/v1/auth/status');
        const statusData = await statusRes.json();
        setSupabaseConfigured(Boolean(statusData.configured));

        if (!statusData.configured) {
          setUser(null);
          setAuthLoading(false);
          return;
        }

        const activeToken = tokenOverride !== undefined ? tokenOverride : accessToken;
        const headers: Record<string, string> = {};
        if (activeToken) {
          headers.Authorization = `Bearer ${activeToken}`;
        }
        const meRes = await fetch('/api/v1/auth/me', { headers });
        if (meRes.ok) {
          const meData = await meRes.json();
          setUser(meData.user ?? null);
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      } finally {
        setAuthLoading(false);
      }
    },
    [accessToken],
  );

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const setSessionToken = useCallback((token: string | null) => {
    setAccessToken(token);
  }, []);

  const requireAuthForAction = useCallback(
    (
      toastMessage = 'Veuillez vous connecter avant d’ajouter un produit au panier ou d’accéder au paiement.',
      redirectPath?: string,
    ): boolean => {
      if (user) return true;
      setCartOpenState(false);
      showToast(toastMessage);
      const target = redirectPath ?? `${location.pathname}${location.search}`;
      navigate(`/compte?redirect=${encodeURIComponent(target)}`);
      return false;
    },
    [user, showToast, location.pathname, location.search, navigate],
  );

  const setCartVehicle = useCallback(
    (v: CartVehicleLine | null) => {
      if (v !== null && !user) {
        requireAuthForAction('Connectez-vous à votre compte avant d’ajouter un véhicule au panier.');
        return;
      }
      setCartVehicleState(v);
    },
    [user, requireAuthForAction],
  );

  const setCartOpen = useCallback(
    (open: boolean) => {
      if (open && !user) {
        requireAuthForAction('Connectez-vous pour accéder à votre panier et aux options de paiement.');
        return;
      }
      setCartOpenState(open);
    },
    [user, requireAuthForAction],
  );

  const logout = useCallback(async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    setAccessToken(null);
    setUser(null);
    setCartVehicleState(null);
    setCartAccessories([]);
    setCartOpenState(false);
    showToast('Session fermée.');
  }, [showToast]);

  const addAccessoryToCart = useCallback(
    (item: AccessoryItem, qty = 1): boolean => {
      if (!user) {
        requireAuthForAction('Connectez-vous à votre compte avant d’ajouter un produit au panier.');
        return false;
      }
      setCartAccessories((prev) => {
        const existing = prev.find((l) => l.accessory.id === item.id);
        if (existing) {
          return prev.map((l) =>
            l.accessory.id === item.id
              ? { ...l, quantity: Math.min(l.quantity + qty, item.stockCount) }
              : l,
          );
        }
        return [...prev, { accessory: item, quantity: Math.min(qty, item.stockCount) }];
      });
      showToast(`${item.name} ajouté au panier.`);
      return true;
    },
    [user, requireAuthForAction, showToast],
  );

  const updateAccessoryQty = useCallback((id: string, qty: number) => {
    setCartAccessories((prev) =>
      qty <= 0
        ? prev.filter((l) => l.accessory.id !== id)
        : prev.map((l) => (l.accessory.id === id ? { ...l, quantity: qty } : l)),
    );
  }, []);

  const clearCart = useCallback(() => {
    setCartVehicleState(null);
    setCartAccessories([]);
  }, []);

  const toggleCompareSlug = useCallback((slug: string) => {
    setCompareSlugs((prev) => {
      if (prev.includes(slug)) {
        return prev.length > 1 ? prev.filter((s) => s !== slug) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), slug];
      }
      return [...prev, slug];
    });
  }, []);

  const cartCount = useMemo(
    () => (cartVehicle ? 1 : 0) + cartAccessories.reduce((sum, l) => sum + l.quantity, 0),
    [cartVehicle, cartAccessories],
  );

  const value = useMemo<PlatformContextValue>(
    () => ({
      language,
      setLanguage,
      currency,
      setCurrency,
      isAutoLocale,
      resetToAutoLocale,
      t,
      user,
      accessToken,
      supabaseConfigured,
      authLoading,
      refreshUser,
      setSessionToken,
      logout,
      siteSettings,
      refreshSiteSettings,
      cartVehicle,
      setCartVehicle,
      cartAccessories,
      addAccessoryToCart,
      updateAccessoryQty,
      clearCart,
      cartCount,
      isCartOpen,
      setCartOpen,
      requireAuthForAction,
      compareSlugs,
      toggleCompareSlug,
      toast,
      showToast,
      cookieConsent,
      isConsentBannerVisible,
      isConsentModalOpen,
      openConsentModal,
      closeConsentModal,
      saveCookieConsent,
      acceptAllCookies,
      rejectOptionalCookies,
      isChatOpen,
      setChatOpen,
      chatVehicleRequest,
      openAgentChatForVehicle,
      clearChatVehicleRequest,
      chatAccessoryRequest,
      openAgentChatForAccessory,
      clearChatAccessoryRequest,
      liveMarkets,
    }),
    [
      language,
      setLanguage,
      currency,
      setCurrency,
      isAutoLocale,
      resetToAutoLocale,
      t,
      user,
      accessToken,
      supabaseConfigured,
      authLoading,
      refreshUser,
      setSessionToken,
      logout,
      siteSettings,
      refreshSiteSettings,
      cartVehicle,
      setCartVehicle,
      cartAccessories,
      addAccessoryToCart,
      updateAccessoryQty,
      clearCart,
      cartCount,
      isCartOpen,
      setCartOpen,
      requireAuthForAction,
      compareSlugs,
      toggleCompareSlug,
      toast,
      showToast,
      cookieConsent,
      isConsentBannerVisible,
      isConsentModalOpen,
      openConsentModal,
      closeConsentModal,
      saveCookieConsent,
      acceptAllCookies,
      rejectOptionalCookies,
      isChatOpen,
      chatVehicleRequest,
      openAgentChatForVehicle,
      clearChatVehicleRequest,
      chatAccessoryRequest,
      openAgentChatForAccessory,
      clearChatAccessoryRequest,
      liveMarkets,
    ],
  );

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
}

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}
