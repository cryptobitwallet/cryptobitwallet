import { getAddress, formatEther, JsonRpcProvider } from "ethers";

export function publicAddress(input) {
  const value = input.trim();
  if (/^0x[0-9a-f]{40}$/i.test(value)) {
    try {
      return getAddress(value);
    } catch {}
  }
  throw Error("Enter a valid public Ethereum address starting with 0x.");
}

export async function watchBalance(
  input,
  network,
  create = (url) => new JsonRpcProvider(url),
) {
  const address = publicAddress(input);
  if (!["Ethereum", "Sepolia"].includes(network))
    throw Error("Unsupported network");
  const main = network === "Ethereum";
  const rpc = create(
    main
      ? "https://ethereum-rpc.publicnode.com"
      : "https://ethereum-sepolia-rpc.publicnode.com",
  );
  try {
    if ((await rpc.getNetwork()).chainId !== (main ? 1n : 11155111n))
      throw Error("Unexpected network");
    const balance = formatEther(await rpc.getBalance(address));
    return {
      address,
      network,
      balance,
      name: "Read-only · Public address",
      watchOnly: true,
    };
  } finally {
    rpc.destroy();
  }
}
