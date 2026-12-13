export interface MetaMaskPaymentReceipt {
  txHash: string;
  walletAddress: string;
  chainId: string;
  cryptoAmount: string;
  tokenSymbol: 'ETH';
}

interface Eip1193Provider {
  isMetaMask?: boolean;
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

function getEthereumProvider(): Eip1193Provider | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { ethereum?: Eip1193Provider };
  return win.ethereum ?? null;
}

export function isMetaMaskAvailable(): boolean {
  return Boolean(getEthereumProvider());
}

export function isValidEvmAddress(addr: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(addr.trim());
}

export function estimateEthFromEurCents(
  eurCents: number,
  ethEurRate: number,
): { ethAmountStr: string; weiHex: string } {
  const safeRateCents = BigInt(Math.max(100, Math.round((ethEurRate > 0 ? ethEurRate : 3200) * 100)));
  const safeEurCents = BigInt(Math.max(1, Math.round(eurCents)));
  const weiBigInt = (safeEurCents * 10n ** 18n) / safeRateCents;
  const finalWei = weiBigInt > 0n ? weiBigInt : 1n;

  const whole = finalWei / 10n ** 18n;
  const frac = (finalWei % 10n ** 18n).toString().padStart(18, '0').slice(0, 6);
  return {
    ethAmountStr: `${whole.toString()}.${frac}`,
    weiHex: `0x${finalWei.toString(16)}`,
  };
}

export function formatChainLabel(chainId: string): string {
  switch (chainId.toLowerCase()) {
    case '0x1':
      return 'Ethereum Mainnet (0x1)';
    case '0xaa36a7':
      return 'Ethereum Sepolia Testnet (0xaa36a7)';
    case '0x89':
      return 'Polygon Mainnet (0x89)';
    case '0xa4b1':
      return 'Arbitrum One (0xa4b1)';
    case '0x2105':
      return 'Base Mainnet (0x2105)';
    default:
      return `Réseau EVM (${chainId})`;
  }
}

export async function connectMetaMaskWallet(): Promise<{ address: string; chainId: string }> {
  const provider = getEthereumProvider();
  if (!provider) {
    throw new Error(
      'Extension MetaMask non détectée dans votre navigateur. Installez MetaMask pour signer un règlement crypto sécurisé.',
    );
  }

  const accounts = (await provider.request({ method: 'eth_requestAccounts' })) as string[];
  if (!Array.isArray(accounts) || accounts.length === 0 || !isValidEvmAddress(accounts[0])) {
    throw new Error('Aucun compte MetaMask autorisé.');
  }

  const chainId = (await provider.request({ method: 'eth_chainId' })) as string;
  return {
    address: accounts[0],
    chainId: typeof chainId === 'string' ? chainId : '0x1',
  };
}

export async function sendEthPaymentViaMetaMask(params: {
  toAddress: string;
  eurCents: number;
  ethEurRate: number;
}): Promise<MetaMaskPaymentReceipt> {
  const to = params.toAddress.trim();
  if (!isValidEvmAddress(to)) {
    throw new Error(
      'Le service de règlement crypto MetaMask est en cours d’initialisation. Merci de réessayer dans un instant ou de contacter notre support.',
    );
  }

  const { address: fromAddress, chainId } = await connectMetaMaskWallet();
  const { ethAmountStr, weiHex } = estimateEthFromEurCents(params.eurCents, params.ethEurRate);
  const provider = getEthereumProvider()!;

  const txHash = (await provider.request({
    method: 'eth_sendTransaction',
    params: [
      {
        from: fromAddress,
        to,
        value: weiHex,
      },
    ],
  })) as string;

  if (typeof txHash !== 'string' || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
    throw new Error('La transaction MetaMask n’a pas retourné un identifiant (txHash) valide.');
  }

  return {
    txHash,
    walletAddress: fromAddress,
    chainId,
    cryptoAmount: `${ethAmountStr} ETH`,
    tokenSymbol: 'ETH',
  };
}
