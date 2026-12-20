import { Contract, JsonRpcProvider, formatUnits } from "ethers";
export const assets = [
  ["ETH", "#a697ff"],
  ["USDT", "#47dcb0", "0xdac17f958d2ee523a2206206994597c13d831ec7", 6],
  ["USDC", "#5caaff", "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", 6],
  ["WBTC", "#ffbd74", "0x2260fac5e5542a773aa44fbcfedf7c193bc2c599", 8],
];
export async function holdings(address) {
  const rpc = new JsonRpcProvider("https://ethereum-rpc.publicnode.com", 1, {
    staticNetwork: true,
  });
  try {
    const values = await Promise.allSettled(
      assets.map(async ([symbol, , contract, decimals]) => {
        if (!contract) return formatUnits(await rpc.getBalance(address), 18);
        const token = new Contract(
          contract,
          ["function balanceOf(address) view returns (uint256)"],
          rpc,
        );
        return formatUnits(await token.balanceOf(address), decimals);
      }),
    );
    return values.map((v) => (v.status === "fulfilled" ? v.value : null));
  } finally {
    rpc.destroy();
  }
}
export function summarize(balances, rates) {
  const rows = assets.map(([symbol, color], i) => {
    const price =
      Number(rates?.[symbol]) > 0 ? 1 / Number(rates[symbol]) : null;
    const amount = balances[i] ?? null;
    return {
      symbol,
      color,
      amount,
      price,
      value: price && amount !== null ? price * Number(amount) : null,
    };
  });
  const total = rows.reduce((n, r) => n + (r.value ?? 0), 0);
  return { rows, total, partial: rows.some((r) => r.value === null) };
}
