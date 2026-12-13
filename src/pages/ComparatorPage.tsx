import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { VehicleModel } from '../../shared/types';
import { AgentChatButton } from '../components/AgentChatButton';
import { VehicleImage } from '../components/VehicleImage';
import { usePlatform } from '../context/PlatformContext';
import { convertEurCents, formatCommercialStatus, formatMoneyCents } from '../utils/format';

export function ComparatorPage() {
  const { currency, language, compareSlugs, toggleCompareSlug } = usePlatform();
  const [vehicles, setVehicles] = useState<VehicleModel[]>([]);

  useEffect(() => {
    fetch('/api/v1/vehicles')
      .then((r) => r.json())
      .then((d) => setVehicles(d.vehicles ?? []));
  }, []);

  const compared = vehicles.filter((v) => compareSlugs.includes(v.slug));

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-12 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-black/10">
        <div>
          <p className="text-xs text-[#8A8A8A]">Comparaison stricte sous norme homogène WLTP · 2 à 4 modèles</p>
          <h1 className="font-display text-3xl font-bold tracking-tight mt-1">Comparateur automobile</h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {vehicles.map((v) => {
            const active = compareSlugs.includes(v.slug);
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => toggleCompareSlug(v.slug)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border ${
                  active ? 'bg-[#111111] text-white border-[#111111]' : 'bg-white text-[#111111] border-black/15'
                }`}
              >
                {v.modelName}
              </button>
            );
          })}
        </div>
      </div>

      {compared.length < 2 ? (
        <p className="text-sm text-[#8A8A8A] py-8">Sélectionnez au moins deux véhicules ci-dessus pour comparer leurs caractéristiques.</p>
      ) : (
        <div className="overflow-x-auto border border-black/10 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-black/10 bg-[#F4F4F4]">
                <th className="p-4 font-semibold text-[#8A8A8A] w-56">Critère (Norme WLTP)</th>
                {compared.map((v) => (
                  <th key={v.id} className="p-4 min-w-[220px]">
                    <div className="aspect-[16/10] rounded overflow-hidden bg-white mb-3">
                      <VehicleImage src={v.imageUrl} alt={v.modelName} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <Link to={`/vehicules/${v.slug}`} className="font-display text-base font-bold hover:text-[#E82127]">
                        {v.modelName}
                      </Link>
                      <AgentChatButton vehicle={v} variant="icon" />
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10">
              {[
                {
                  label: 'Prix d’entrée France',
                  render: (v: VehicleModel) =>
                    v.variants[0]?.basePriceCents
                      ? formatMoneyCents(convertEurCents(v.variants[0].basePriceCents, currency), currency, language)
                      : 'Non commercialisé',
                },
                { label: 'Version de référence', render: (v: VehicleModel) => v.variants[0]?.name ?? '—' },
                { label: 'Autonomie maximale WLTP', render: (v: VehicleModel) => `${Math.max(...v.variants.map((x) => x.wltpRangeKm))} km` },
                { label: 'Meilleure accélération 0-100', render: (v: VehicleModel) => `${Math.min(...v.variants.map((x) => x.acceleration0100Sec))} s` },
                { label: 'Transmission', render: (v: VehicleModel) => v.variants[0]?.drivetrain ?? '—' },
                { label: 'Consommation de base', render: (v: VehicleModel) => `${v.variants[0]?.consumptionWhKm ?? '—'} Wh/km` },
                { label: 'Dimensions', render: (v: VehicleModel) => v.dimensionsMm },
                { label: 'Volume coffre max', render: (v: VehicleModel) => `${v.cargoLiters} L` },
                { label: 'Puissance de charge DC max', render: (v: VehicleModel) => `${v.maxChargeKw} kW` },
                { label: 'Statut commercial France', render: (v: VehicleModel) => formatCommercialStatus(v.commercialStatus, language) },
                { label: 'Garanties', render: (v: VehicleModel) => v.warrantySummary },
              ].map((row) => (
                <tr key={row.label} className="hover:bg-[#F4F4F4]/60">
                  <td className="p-4 font-medium text-[#8A8A8A]">{row.label}</td>
                  {compared.map((v) => (
                    <td key={v.id} className="p-4 font-mono tabular-nums align-top">
                      {row.render(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
