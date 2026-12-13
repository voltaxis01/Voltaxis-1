import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Lock, ShieldCheck, Trash2, Wallet } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { convertEurCents, formatMoneyCents } from '../utils/format';
import {
  connectMetaMaskWallet,
  estimateEthFromEurCents,
  formatChainLabel,
  isMetaMaskAvailable,
  isValidEvmAddress,
  sendEthPaymentViaMetaMask,
} from '../utils/metamask';

export function OrderCheckoutPage() {
  const {
    currency,
    language,
    user,
    authLoading,
    accessToken,
    siteSettings,
    cartVehicle,
    setCartVehicle,
    cartAccessories,
    updateAccessoryQty,
    clearCart,
    cartCount,
    showToast,
  } = usePlatform();
  const navigate = useNavigate();

  const [walletAddress, setWalletAddress] = useState<string>('');
  const [chainId, setChainId] = useState<string>('');
  const [contractAccepted, setContractAccepted] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    txHash: string;
    cryptoAmount: string;
  } | null>(null);

  const vehicleEurCents = cartVehicle?.quote.totalEurCents ?? 0;
  const accessoriesEurCents = cartAccessories.reduce(
    (sum, l) => sum + l.accessory.priceCents * l.quantity + l.accessory.shippingFeeCents,
    0,
  );
  const totalEurCents = vehicleEurCents + accessoriesEurCents;

  const merchantWalletConfigured = isValidEvmAddress(siteSettings.cryptoWalletAddress || '');
  const metaMaskDetected = isMetaMaskAvailable();
  const ethEstimate = estimateEthFromEurCents(totalEurCents, siteSettings.cryptoEthEurRate || 3200);

  async function handleConnectWallet() {
    setErrorMsg(null);
    if (!user) {
      showToast('Connectez-vous à votre espace client avant de connecter votre portefeuille.');
      navigate('/compte?redirect=/commande');
      return;
    }
    try {
      const res = await connectMetaMaskWallet();
      setWalletAddress(res.address);
      setChainId(res.chainId);
      showToast(`Wallet MetaMask connecté : ${res.address.slice(0, 8)}…${res.address.slice(-4)}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Connexion MetaMask impossible.');
    }
  }

  async function handlePayOrderWithMetaMask() {
    setErrorMsg(null);
    if (!user) {
      showToast('Connectez-vous à votre espace client avant de finaliser votre commande.');
      navigate('/compte?redirect=/commande');
      return;
    }
    if (!contractAccepted) {
      setErrorMsg('Veuillez accepter les conditions commerciales et de livraison avant de signer le paiement.');
      return;
    }
    if (!merchantWalletConfigured) {
      setErrorMsg(
        'Le service de paiement crypto sécurisé MetaMask est en cours d’activation. Contactez notre support ou réessayez dans un instant.',
      );
      return;
    }
    if (totalEurCents <= 0) {
      setErrorMsg('Votre panier est vide.');
      return;
    }

    setProcessing(true);
    try {
      const receipt = await sendEthPaymentViaMetaMask({
        toAddress: siteSettings.cryptoWalletAddress,
        eurCents: totalEurCents,
        ethEurRate: siteSettings.cryptoEthEurRate || 3200,
      });

      setWalletAddress(receipt.walletAddress);
      setChainId(receipt.chainId);

      const idempotencyKey = `ord_eth_${user.id.slice(0, 8)}_${Date.now()}`;
      const orderType =
        cartVehicle && cartAccessories.length > 0
          ? 'mixed'
          : cartVehicle
            ? 'vehicle'
            : 'accessories';

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

      const res = await fetch('/api/v1/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          orderType,
          configuration: cartVehicle?.configuration,
          accessoryItems: cartAccessories.map((l) => ({
            accessoryId: l.accessory.id,
            quantity: l.quantity,
          })),
          acceptedContract: true,
          idempotencyKey,
          paymentProvider: 'metamask_eth',
          txHash: receipt.txHash,
          walletAddress: receipt.walletAddress,
          networkChainId: receipt.chainId,
          cryptoAmount: receipt.cryptoAmount,
          tokenSymbol: receipt.tokenSymbol,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(
          data.error ||
            `Transaction diffusée (${receipt.txHash}), mais l’enregistrement en base a rencontré une erreur.`,
        );
        return;
      }

      clearCart();
      setConfirmedOrder({
        orderNumber: data.order.order_number,
        txHash: receipt.txHash,
        cryptoAmount: receipt.cryptoAmount,
      });
      showToast(`Commande ${data.order.order_number} enregistrée avec succès.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Transaction MetaMask annulée ou refusée.');
    } finally {
      setProcessing(false);
    }
  }

  if (confirmedOrder) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16 space-y-6">
        <div className="border border-black/10 rounded-lg p-8 bg-white space-y-5">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-7 h-7 text-[#16A34A]" />
            <div>
              <p className="text-xs font-mono text-[#8A8A8A]">PAIEMENT CRYPTO TRANSMIS · EN ATTENTE VALIDATION</p>
              <h1 className="font-display text-2xl font-bold mt-0.5">
                Commande {confirmedOrder.orderNumber} enregistrée
              </h1>
            </div>
          </div>

          <p className="text-sm text-[#111111]/80 leading-relaxed">
            Votre règlement intégral via MetaMask a bien été enregistré et associé à votre dossier client. Dès
            validation de votre transaction, le statut de votre commande passera automatiquement à confirmé dans votre
            tableau de bord.
          </p>

          <div className="bg-[#F4F4F4] border border-black/10 rounded-md p-4 space-y-2 text-xs font-mono">
            <p>
              <span className="text-[#8A8A8A]">Montant transmis : </span>
              <span className="font-semibold text-[#111111]">{confirmedOrder.cryptoAmount}</span>
            </p>
            <p className="break-all">
              <span className="text-[#8A8A8A]">Référence de règlement : </span>
              <span className="font-semibold text-[#111111]">{confirmedOrder.txHash}</span>
            </p>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/compte"
              className="inline-flex items-center gap-2 px-5 py-3 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C]"
            >
              <span>Suivre ma commande dans mon tableau de bord</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/vehicules"
              className="inline-flex items-center px-5 py-3 border border-black/15 text-xs font-semibold rounded-md hover:border-black/40"
            >
              Retour au catalogue
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-12 space-y-10">
      <div className="border-b border-black/10 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#8A8A8A]">Finalisation commerciale · Paiement intégral sécurisé MetaMask</p>
          <h1 className="font-display text-3xl font-bold tracking-tight mt-1">Validation &amp; Paiement de commande</h1>
          <p className="text-xs text-[#8A8A8A] mt-2 max-w-2xl">
            Vérifiez les options de votre panier, connectez votre portefeuille MetaMask et signez le règlement intégral
            directement vers l’adresse de réception officielle.
          </p>
        </div>
        <Link
          to="/acquisition"
          className="text-xs font-semibold text-[#111111] underline self-start md:self-auto"
        >
          Préférer un paiement par acomptes (MY TESLA PLAN)
        </Link>
      </div>

      {authLoading ? (
        <div className="h-64 bg-[#F4F4F4] rounded-lg animate-pulse" />
      ) : !user ? (
        <div className="border border-black/10 rounded-lg p-10 md:p-12 text-center space-y-5 bg-[#F4F4F4] max-w-2xl mx-auto">
          <div className="w-12 h-12 rounded-full bg-[#111111] text-white inline-flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-bold text-[#111111]">
              Connexion requise pour accéder aux modes et options de paiement
            </h2>
            <p className="text-xs md:text-sm text-[#8A8A8A] max-w-lg mx-auto leading-relaxed">
              Pour consulter votre panier, accéder aux modes de règlement et finaliser une commande en toute sécurité,
              vous devez d’abord vous connecter ou créer votre compte client.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              to="/compte?redirect=/commande"
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#E82127] text-white text-xs font-semibold rounded-md hover:bg-[#c81b20] transition-colors"
            >
              <span>Se connecter / Créer un compte</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/vehicules"
              className="inline-flex items-center px-5 py-3 bg-white border border-black/15 text-xs font-semibold rounded-md hover:border-black/40"
            >
              Retour au catalogue
            </Link>
          </div>
        </div>
      ) : cartCount === 0 ? (
        <div className="border border-black/10 rounded-lg p-12 text-center space-y-4 bg-[#F4F4F4]">
          <p className="font-display text-xl font-bold">Votre panier de commande est actuellement vide</p>
          <p className="text-xs text-[#8A8A8A] max-w-md mx-auto">
            Configurez un véhicule Tesla, sélectionnez une acquisition comptant ou ajoutez des accessoires avant de
            finaliser le paiement.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              to="/configurateur"
              className="px-5 py-2.5 bg-[#111111] text-white text-xs font-semibold rounded-md hover:bg-[#1C1C1C]"
            >
              Configurer un véhicule
            </Link>
            <Link
              to="/acquisition"
              className="px-5 py-2.5 bg-white border border-black/15 text-xs font-semibold rounded-md hover:border-black/40"
            >
              Choisir un mode d’acquisition
            </Link>
            <Link
              to="/accessoires"
              className="px-5 py-2.5 bg-white border border-black/15 text-xs font-semibold rounded-md hover:border-black/40"
            >
              Boutique accessoires
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: Cart & Options Summary */}
          <div className="lg:col-span-7 space-y-6">
            <div className="border border-black/10 rounded-lg bg-white overflow-hidden">
              <div className="bg-[#F4F4F4] px-6 py-4 border-b border-black/10 flex items-center justify-between">
                <h2 className="font-display text-base font-bold">Récapitulatif détaillé du panier</h2>
                <span className="font-mono text-xs text-[#8A8A8A]">{cartCount} article(s)</span>
              </div>

              <div className="divide-y divide-black/10 p-6">
                {cartVehicle && (
                  <div className="pb-5 flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="font-display text-base font-bold">
                        {cartVehicle.quote.modelName} — {cartVehicle.quote.variantName}
                      </p>
                      <p className="text-xs text-[#8A8A8A] font-mono">
                        Devis {cartVehicle.quote.quoteNumber} · Marché France (TVA 20 % incluse)
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1 text-xs pt-2 text-[#111111]/80 font-mono tabular-nums">
                        <span>Base : {formatMoneyCents(convertEurCents(cartVehicle.quote.basePriceCents, currency), currency, language)}</span>
                        <span>Peinture : {formatMoneyCents(convertEurCents(cartVehicle.quote.colorPriceCents, currency), currency, language)}</span>
                        <span>Jantes : {formatMoneyCents(convertEurCents(cartVehicle.quote.wheelPriceCents, currency), currency, language)}</span>
                        <span>Intérieur : {formatMoneyCents(convertEurCents(cartVehicle.quote.interiorPriceCents, currency), currency, language)}</span>
                        <span>Options : {formatMoneyCents(convertEurCents(cartVehicle.quote.optionsPriceCents, currency), currency, language)}</span>
                        <span>Livraison : {formatMoneyCents(convertEurCents(cartVehicle.quote.transportAndPrepCents, currency), currency, language)}</span>
                      </div>
                    </div>
                    <div className="text-right space-y-2 shrink-0">
                      <p className="font-mono text-base font-bold tabular-nums">
                        {formatMoneyCents(convertEurCents(cartVehicle.quote.totalEurCents, currency), currency, language)}
                      </p>
                      <button
                        type="button"
                        onClick={() => setCartVehicle(null)}
                        className="inline-flex items-center gap-1 text-xs text-[#8A8A8A] hover:text-[#DC2626]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Retirer</span>
                      </button>
                    </div>
                  </div>
                )}

                {cartAccessories.map((line) => (
                  <div key={line.accessory.id} className="py-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      {line.accessory.imageUrl && (
                        <img
                          src={line.accessory.imageUrl}
                          alt={line.accessory.name}
                          className="w-16 h-12 object-cover rounded border border-black/10 bg-[#F4F4F4]"
                        />
                      )}
                      <div>
                        <p className="text-sm font-semibold">{line.accessory.name}</p>
                        <p className="text-xs text-[#8A8A8A] font-mono">
                          {line.accessory.sku} · Qté : {line.quantity}
                        </p>
                        <div className="flex items-center gap-2 mt-1.5 text-xs">
                          <button
                            type="button"
                            onClick={() => updateAccessoryQty(line.accessory.id, line.quantity - 1)}
                            className="px-2 py-0.5 border border-black/15 rounded"
                          >
                            -
                          </button>
                          <span className="font-mono">{line.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateAccessoryQty(line.accessory.id, line.quantity + 1)}
                            className="px-2 py-0.5 border border-black/15 rounded"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                    <p className="font-mono text-sm font-bold tabular-nums">
                      {formatMoneyCents(
                        convertEurCents(
                          line.accessory.priceCents * line.quantity + line.accessory.shippingFeeCents,
                          currency,
                        ),
                        currency,
                        language,
                      )}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: MetaMask Secure Crypto Checkout */}
          <div className="lg:col-span-5 space-y-5">
            <div className="border border-black/10 rounded-lg p-6 bg-white space-y-5">
              <div className="flex items-center justify-between border-b border-black/10 pb-4">
                <div className="flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-[#E82127]" />
                  <h2 className="font-display text-lg font-bold">Paiement Crypto Sécurisé MetaMask</h2>
                </div>
                <Lock className="w-4 h-4 text-[#16A34A]" />
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[#8A8A8A]">Total TTC à régler</span>
                  <span className="font-mono text-xl font-bold tabular-nums">
                    {formatMoneyCents(convertEurCents(totalEurCents, currency), currency, language)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs bg-[#F4F4F4] p-3 rounded border border-black/10">
                  <span className="text-[#8A8A8A]">Contre-valeur estimée (ETH)</span>
                  <span className="font-mono font-bold text-[#111111] tabular-nums">
                    {ethEstimate.ethAmountStr} ETH
                  </span>
                </div>
                <p className="text-[11px] text-[#8A8A8A] font-mono">
                  Taux configuré : 1 ETH = {siteSettings.cryptoEthEurRate.toLocaleString('fr-FR')} € · Réseau :{' '}
                  {siteSettings.cryptoNetworkName}
                </p>
              </div>

              <div className="border border-black/10 rounded-md p-4 bg-[#F4F4F4] space-y-2 text-xs">
                <p className="font-semibold text-[#111111]">Adresse de réception plateforme</p>
                {merchantWalletConfigured ? (
                  <p className="font-mono break-all text-[#111111]">{siteSettings.cryptoWalletAddress}</p>
                ) : (
                  <p className="text-[#F59E0B] leading-relaxed">
                    Adresse de réception crypto en cours de paramétrage. Veuillez contacter notre service support pour
                    finaliser l’activation.
                  </p>
                )}
              </div>

              {/* Wallet Connection Status */}
              <div className="space-y-3">
                {walletAddress ? (
                  <div className="border border-black/15 rounded-md p-3 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 text-[#16A34A] font-semibold">
                      <ShieldCheck className="w-4 h-4" />
                      <span>MetaMask connecté</span>
                    </div>
                    <p className="font-mono break-all text-[#111111]">{walletAddress}</p>
                    <p className="text-[#8A8A8A] font-mono">{formatChainLabel(chainId)}</p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleConnectWallet}
                    className="w-full py-2.5 px-4 border border-black/20 bg-white text-[#111111] text-xs font-semibold rounded-md hover:border-black transition-colors"
                  >
                    {metaMaskDetected ? 'Connecter mon portefeuille MetaMask' : 'MetaMask requis (Détection navigateur)'}
                  </button>
                )}
              </div>

              {!user && (
                <div className="border border-black/15 rounded-md p-3 text-xs bg-[#F4F4F4] space-y-2">
                  <p className="font-semibold text-[#111111]">Compte client requis pour suivre votre commande</p>
                  <p className="text-[#8A8A8A]">
                    Connectez-vous ou créez votre compte afin que votre transaction MetaMask soit liée à votre tableau de
                    bord client.
                  </p>
                  <Link to="/compte" className="inline-block font-semibold text-[#E82127] underline">
                    Se connecter / Créer un compte
                  </Link>
                </div>
              )}

              <label className="flex items-start gap-2.5 text-xs text-[#111111]/85 cursor-pointer">
                <input
                  type="checkbox"
                  checked={contractAccepted}
                  onChange={(e) => setContractAccepted(e.target.checked)}
                  className="mt-0.5 accent-[#111111]"
                />
                <span>
                  Je confirme le règlement intégral par transaction crypto sécurisée MetaMask et j’accepte les
                  conditions commerciales VoltAxis France.
                </span>
              </label>

              {errorMsg && <p className="text-xs text-[#DC2626] font-medium">{errorMsg}</p>}

              <button
                type="button"
                disabled={processing || !merchantWalletConfigured}
                onClick={handlePayOrderWithMetaMask}
                className="w-full py-3.5 px-5 bg-[#E82127] text-white text-sm font-semibold rounded-md hover:bg-[#c81b20] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                <Wallet className="w-4 h-4" />
                <span>
                  {processing ? 'Signature MetaMask en cours...' : `Payer intégralement (${ethEstimate.ethAmountStr} ETH)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
