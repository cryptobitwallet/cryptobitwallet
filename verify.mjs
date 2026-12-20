import { isHexString, formatEther, JsonRpcProvider } from "ethers";
export async function verify(
  hash,
  network,
  makeRpc = (url) => new JsonRpcProvider(url),
) {
  if (!isHexString(hash, 32))
    throw Error("Enter a 0x-prefixed transaction hash with 64 hex digits.");
  const main = network === "Ethereum";
  if (!main && network !== "Sepolia") throw Error("Unsupported network");
  const rpc = makeRpc(
    main
      ? "https://ethereum-rpc.publicnode.com"
      : "https://ethereum-sepolia-rpc.publicnode.com",
  );
  try {
    const chain = main ? 1n : 11155111n;
    if ((await rpc.getNetwork()).chainId !== chain)
      throw Error("Wrong network returned");
    const tx = await rpc.getTransaction(hash);
    if (!tx) throw Error("Transaction not found on " + network);
    const receipt = await rpc.getTransactionReceipt(hash);
    if (
      tx.hash.toLowerCase() !== hash.toLowerCase() ||
      (tx.chainId && tx.chainId !== chain) ||
      (receipt && receipt.hash.toLowerCase() !== hash.toLowerCase())
    )
      throw Error("Transaction mismatch");
    return {
      hash,
      network,
      from: tx.from,
      to: tx.to || "Contract creation",
      amount: formatEther(tx.value),
      status: !receipt
        ? "Pending"
        : receipt.status === 1
          ? "Successful"
          : receipt.status === 0
            ? "Failed"
            : "Unknown",
      confirmations: receipt ? await receipt.confirmations() : 0,
    };
  } finally {
    rpc.destroy();
  }
}
