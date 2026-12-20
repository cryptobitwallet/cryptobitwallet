let initializing;
export async function pair(projectId, load = () => import("@walletconnect/ethereum-provider")) {
  if (!/^[a-f0-9]{32}$/i.test(projectId || ""))
    throw Error("WalletConnect configuration unavailable.");
  const { EthereumProvider } = await load();
  initializing ??= EthereumProvider.init({
    projectId,
    optionalChains: [1, 11155111],
    showQrModal: true,
    metadata: {
      name: "CryptoBitWallet",
      description: "Ethereum portfolio and Sepolia test payments",
      url: location.origin,
      icons: [location.origin + "/wallet.svg"],
    },
  }).catch((err) => {
    initializing = null;
    throw err;
  });
  const p = await initializing;
  if (p.session) await p.disconnect();
  await p.connect();
  return p;
}
export async function endPairing() {
  const p = await initializing;
  if (p?.session) await p.disconnect();
}
