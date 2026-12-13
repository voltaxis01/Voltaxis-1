import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  Maximize2,
  X,
} from 'lucide-react';
import type { AccessoryItem, VehicleModel } from '../../shared/types';
import { AgentChatButton } from '../components/AgentChatButton';
import { SmartHorizontalRail } from '../components/SmartHorizontalRail';
import { VehicleImage } from '../components/VehicleImage';
import { usePlatform } from '../context/PlatformContext';
import { convertEurCents, formatCommercialStatus, formatMoneyCents } from '../utils/format';

export function VehicleDetailPage() {
  const { slug } = useParams();
  const { currency, language, user, addAccessoryToCart, toggleCompareSlug } = usePlatform();
  const [vehicle, setVehicle] = useState<VehicleModel | null>(null);
  const [accessories, setAccessories] = useState<AccessoryItem[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setActivePhotoIdx(0);
    setLightboxOpen(false);
    fetch(`/api/v1/vehicles/${slug}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.vehicle) {
          setVehicle(d.vehicle);
          setAccessories(d.compatibleAccessories ?? []);
          setSelectedVariantId(d.vehicle.variants[0]?.id ?? '');
        }
      })
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return <div className="max-w-[1440px] mx-auto px-6 py-16 text-sm text-[#8A8A8A]">Chargement de la fiche...</div>;
  }

  if (!vehicle) {
    return (
      <div className="max-w-[1440px] mx-auto px-6 py-16">
        <p className="text-base font-semibold">Véhicule introuvable.</p>
        <Link to="/vehicules" className="text-sm text-[#E82127] underline mt-2 inline-block">
          Retour au catalogue
        </Link>
      </div>
    );
  }

  const gallery = Array.from(new Set([vehicle.imageUrl, ...(vehicle.galleryUrls ?? [])].filter(Boolean)));
  const currentPhoto = gallery[activePhotoIdx] ?? vehicle.imageUrl;
  const activeVariant = vehicle.variants.find((v) => v.id === selectedVariantId) ?? vehicle.variants[0];
  const canOrder = vehicle.commercialStatus !== 'unavailable' && vehicle.commercialStatus !== 'retired';

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-10 space-y-12">
      <div>
        <Link to="/vehicules" className="inline-flex items-center gap-1.5 text-xs text-[#8A8A8A] hover:text-[#111111]">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Retour au catalogue France</span>
        </Link>
      </div>

      {/* Main Split: Interactive Multi-View Gallery & Purchase Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="relative bg-[#F4F4F4] rounded-lg overflow-hidden aspect-[4/3] lg:flex-1 lg:min-h-[420px] group">
            <VehicleImage
              src={currentPhoto}
              alt={`${vehicle.modelName} — vue ${activePhotoIdx + 1}`}
              className="w-full h-full object-cover"
            />

            {gallery.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setActivePhotoIdx((prev) => (prev - 1 + gallery.length) % gallery.length)}
                  aria-label="Photo précédente"
                  className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white inline-flex items-center justify-center absolute left-3 top-1/2 -translate-y-1/2 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActivePhotoIdx((prev) => (prev + 1) % gallery.length)}
                  aria-label="Photo suivante"
                  className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white inline-flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}

            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between pointer-events-none">
              <span className="px-2.5 py-1 rounded bg-black/65 text-white font-mono text-[11px] tabular-nums">
                {activePhotoIdx + 1} / {gallery.length}
              </span>
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label="Agrandir la photo"
                className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-black/65 hover:bg-black/85 text-white text-[11px] font-medium transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Agrandir</span>
              </button>
            </div>
          </div>

          {gallery.length > 1 && (
            <div className="grid grid-cols-4 gap-3">
              {gallery.map((imgUrl, idx) => (
                <button
                  key={imgUrl}
                  type="button"
                  onClick={() => setActivePhotoIdx(idx)}
                  aria-label={`Afficher la vue ${idx + 1}`}
                  className={`aspect-[4/3] rounded-md overflow-hidden bg-[#F4F4F4] border-2 transition-all ${
                    idx === activePhotoIdx
                      ? 'border-[#E82127] opacity-100'
                      : 'border-transparent opacity-70 hover:opacity-100 hover:border-black/25'
                  }`}
                >
                  <VehicleImage src={imgUrl} alt={`${vehicle.modelName} miniature ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 flex flex-col justify-between gap-6 border border-black/10 rounded-lg p-6 md:p-8">
          <div className="space-y-4">
            <p className="text-xs text-[#8A8A8A]">
              {vehicle.generation} · {vehicle.year} · {formatCommercialStatus(vehicle.commercialStatus, language)}
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight">{vehicle.modelName}</h1>
            <p className="text-sm text-[#111111]/80 leading-relaxed">{vehicle.summary}</p>
            {vehicle.promoNote && (
              <p className="text-xs font-medium text-[#111111] bg-[#F4F4F4] border border-black/10 rounded-md px-3.5 py-2.5">
                {vehicle.promoNote}
              </p>
            )}

            {/* Version Selector */}
            <div className="space-y-2 pt-2">
              <p className="text-xs font-semibold">Versions disponibles ({vehicle.homologationNorm})</p>
              <div className="space-y-2">
                {vehicle.variants.map((vr) => (
                  <button
                    key={vr.id}
                    type="button"
                    onClick={() => setSelectedVariantId(vr.id)}
                    className={`w-full text-left p-3.5 rounded-md border flex items-center justify-between gap-3 transition-colors ${
                      vr.id === activeVariant?.id
                        ? 'border-[#111111] bg-[#F4F4F4]'
                        : 'border-black/15 hover:border-black/40'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold">{vr.name}</p>
                      <p className="text-xs text-[#8A8A8A] tabular-nums">
                        {vr.wltpRangeKm} km WLTP · 0-100 km/h en {vr.acceleration0100Sec} s · Stock : {vr.stockCount}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums shrink-0">
                      {vr.basePriceCents > 0
                        ? formatMoneyCents(convertEurCents(vr.basePriceCents, currency), currency, language)
                        : 'N/A'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-black/10">
            {!canOrder && (
              <div className="p-3 bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-md flex items-start gap-2 text-xs">
                <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                <span>
                  Ce modèle figure dans le référentiel à titre informatif uniquement et n’est pas ouvert à la vente en France actuellement.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {canOrder && (
                <Link
                  to={`/configurateur?model=${vehicle.id}&variant=${activeVariant?.id ?? ''}`}
                  className="py-3 px-4 bg-[#E82127] text-white text-xs font-semibold rounded-md hover:bg-[#c81b20] inline-flex items-center justify-center gap-2"
                >
                  <span>{vehicle.commercialStatus === 'pre_order' ? 'Configurer & Réserver' : 'Configurer ce modèle'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
              {canOrder && (
                <Link
                  to={`/acquisition?priceCents=${activeVariant?.basePriceCents ?? 3699000}`}
                  className="py-3 px-4 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C] text-center"
                >
                  Démarrer mon acquisition
                </Link>
              )}
            </div>

            <AgentChatButton vehicle={vehicle} variant="full" />

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => toggleCompareSlug(vehicle.slug)}
                className="font-medium text-[#111111] underline hover:text-[#E82127]"
              >
                Ajouter au comparateur
              </button>
              <Link to="/assistance" className="text-[#8A8A8A] hover:text-[#111111]">
                Demander un devis personnalisé
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Lightbox Modal for Gallery */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4 md:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={`Galerie ${vehicle.modelName}`}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Fermer la galerie"
            className="self-end mb-3 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="relative max-w-5xl w-full aspect-[16/10] bg-black rounded-lg overflow-hidden">
            <img
              src={currentPhoto}
              alt={`${vehicle.modelName} plein écran`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
            {gallery.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setActivePhotoIdx((prev) => (prev - 1 + gallery.length) % gallery.length)}
                  aria-label="Photo précédente"
                  className="w-10 h-10 rounded-full bg-black/65 hover:bg-black text-white inline-flex items-center justify-center absolute left-4 top-1/2 -translate-y-1/2"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActivePhotoIdx((prev) => (prev + 1) % gallery.length)}
                  aria-label="Photo suivante"
                  className="w-10 h-10 rounded-full bg-black/65 hover:bg-black text-white inline-flex items-center justify-center absolute right-4 top-1/2 -translate-y-1/2"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
          <p className="mt-3 text-xs text-white/75 font-mono tabular-nums">
            {vehicle.modelName} · Vue {activePhotoIdx + 1} sur {gallery.length}
          </p>
        </div>
      )}

      {/* Used Vehicle Certified Inspection Block */}
      {vehicle.usedDetails && (
        <section className="border border-black/10 rounded-lg p-6 bg-[#F4F4F4]">
          <h2 className="font-display text-lg font-bold mb-4">Rapport d’inspection occasion vérifié</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <div>
              <p className="text-[#8A8A8A]">Kilométrage</p>
              <p className="font-mono font-semibold tabular-nums mt-0.5">
                {vehicle.usedDetails.mileageKm.toLocaleString('fr-FR')} km
              </p>
            </div>
            <div>
              <p className="text-[#8A8A8A]">Mise en circulation</p>
              <p className="font-mono font-semibold tabular-nums mt-0.5">{vehicle.usedDetails.firstRegistrationYear}</p>
            </div>
            <div>
              <p className="text-[#8A8A8A]">Santé batterie mesurée</p>
              <p className="font-mono font-semibold tabular-nums mt-0.5">{vehicle.usedDetails.batteryHealthPct} % SoH</p>
            </div>
            <div>
              <p className="text-[#8A8A8A]">Référence inspection</p>
              <p className="font-mono font-semibold mt-0.5">{vehicle.usedDetails.inspectionReportRef}</p>
            </div>
          </div>
          <p className="text-xs text-[#111111]/80 mt-4">
            <strong>Historique :</strong> {vehicle.usedDetails.knownHistory} — <strong>Défauts déclarés :</strong>{' '}
            {vehicle.usedDetails.declaredDefects.join(' · ')}
          </p>
        </section>
      )}

      {/* Full Specifications & Provenance */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="border border-black/10 rounded-lg p-6">
          <h2 className="font-display text-lg font-bold mb-4">Caractéristiques techniques ({activeVariant?.name})</h2>
          <dl className="divide-y divide-black/10 text-xs">
            {[
              ['Motorisation', activeVariant?.drivetrain],
              ['Autonomie officielle (WLTP)', `${activeVariant?.wltpRangeKm} km`],
              ['Accélération 0-100 km/h', `${activeVariant?.acceleration0100Sec} s`],
              ['Vitesse maximale', `${activeVariant?.topSpeedKmh} km/h`],
              ['Puissance maximale vérifiée', activeVariant?.powerKw ? `${activeVariant.powerKw} kW` : 'Non publiée'],
              ['Capacité batterie utile/brute', activeVariant?.batteryKwh ? `${activeVariant.batteryKwh} kWh` : 'Non publiée'],
              ['Consommation homologuée', `${activeVariant?.consumptionWhKm} Wh/km`],
              ['Recharge DC maximale', `${vehicle.maxChargeKw} kW`],
              ['Dimensions (L × l × h)', vehicle.dimensionsMm],
              ['Poids à vide', `${vehicle.weightKg} kg`],
              ['Volume de chargement', `${vehicle.cargoLiters} L`],
              ['Places', vehicle.seats],
            ].map(([label, val]) => (
              <div key={String(label)} className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-[#8A8A8A]">{label}</dt>
                <dd className="font-mono font-medium tabular-nums text-right">{val}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="border border-black/10 rounded-lg p-6 space-y-4">
          <h2 className="font-display text-lg font-bold">Source, garanties et approvisionnement</h2>
          <dl className="divide-y divide-black/10 text-xs">
            {[
              ['Fournisseur / Circuit', vehicle.supplierName],
              ['Origine de production', vehicle.originCountry],
              ['Délai estimatif France', vehicle.deliveryEstimate],
              ['Garanties applicables', vehicle.warrantySummary],
              ['Source documentaire', vehicle.sourceName],
              ['Dernière vérification', vehicle.verifiedAt],
              ['Validité tarifaire', activeVariant?.priceValidUntil],
            ].map(([label, val]) => (
              <div key={String(label)} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-4">
                <dt className="text-[#8A8A8A] shrink-0">{label}</dt>
                <dd className="font-medium text-right">{val}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Compatible Accessories */}
      {accessories.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-xl font-bold">Accessoires & Énergie certifiés compatibles ({vehicle.modelName})</h2>
            <Link to="/accessoires" className="text-xs font-semibold text-[#111111] hover:text-[#E82127] inline-flex items-center gap-1 whitespace-nowrap">
              <span>Voir tout le catalogue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <SmartHorizontalRail
            itemCount={Math.min(accessories.length, 6)}
            desktopGridClassName="md:grid-cols-3 md:gap-6"
            ariaLabel={`Accessoires compatibles ${vehicle.modelName}`}
          >
            {accessories.slice(0, 6).map((acc) => (
              <div
                key={acc.id}
                className="w-[84vw] max-w-[340px] shrink-0 snap-start md:w-auto md:max-w-none border border-black/10 rounded-lg overflow-hidden bg-white flex flex-col justify-between"
              >
                <div>
                  {acc.imageUrl && (
                    <div className="aspect-[16/10] bg-[#F4F4F4] overflow-hidden">
                      <VehicleImage src={acc.imageUrl} alt={acc.name} className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="p-5">
                    <p className="text-xs text-[#8A8A8A]">{acc.categoryLabel} · {acc.sku}</p>
                    <h3 className="font-display text-base font-semibold mt-1">{acc.name}</h3>
                    <p className="text-xs text-[#8A8A8A] mt-1.5 line-clamp-2">{acc.description}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between px-5 pb-5 pt-3 border-t border-black/10">
                  <span className="font-mono text-sm font-semibold tabular-nums">
                    {formatMoneyCents(convertEurCents(acc.priceCents, currency), currency, language)}
                  </span>
                  <button
                    type="button"
                    onClick={() => addAccessoryToCart(acc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#111111] text-white text-xs font-medium rounded hover:bg-[#1C1C1C]"
                  >
                    {user ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    <span>{user ? 'Ajouter' : 'Connexion'}</span>
                  </button>
                </div>
              </div>
            ))}
          </SmartHorizontalRail>
        </section>
      )}
    </div>
  );
}
