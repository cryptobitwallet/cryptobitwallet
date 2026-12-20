import { getAddress, parseEther } from "ethers";

export function reviewPayment(recipient, input) {
  const to = getAddress(recipient.trim());
  const amount = input.trim();
  if (
    BigInt(to) === 0n ||
    !/^\d+(\.\d{1,18})?$/.test(amount) ||
    parseEther(amount) <= 0n
  )
    throw Error(
      "Enter a nonzero recipient and a positive amount with up to 18 decimal places.",
    );
  return { to, amount };
}

export async function sendTestPayment(wallet, review) {
  if (wallet?.watchOnly)
    throw Error("Read-only addresses cannot send payments.");
  const { provider, address, p } = wallet;
  const { to, amount } = reviewPayment(review.to, review.amount);
  if (BigInt(await p.request({ method: "eth_chainId" })) !== 11155111n)
    throw Error("Sepolia required");
  const signer = await provider.getSigner(address);
  return signer.sendTransaction({
    chainId: 11155111,
    to,
    value: parseEther(amount),
  });
}
