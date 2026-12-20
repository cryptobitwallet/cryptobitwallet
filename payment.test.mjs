import test from "node:test";
import assert from "node:assert/strict";
import { reviewPayment, sendTestPayment } from "./payment.mjs";
const to = "0x" + "1".repeat(40);
test("reject invalid recipient and amounts", () => {
  for (const s of ["0", "-1", "1e3", "0.0000000000000000001"])
    assert.throws(() => reviewPayment(to, s));
  for (const s of ["0x" + "0".repeat(40), "not an address"])
    assert.throws(() => reviewPayment(s, "1"));
});
test("block mainnet before opening signer", async () => {
  await assert.rejects(
    sendTestPayment({ p: { request: async () => "0x1" } }, { to, amount: "1" }),
    /Sepolia required/,
  );
});
test("pin chain and exact amount", async () => {
  const provider = {
    getSigner: async () => ({ sendTransaction: async (tx) => tx }),
  };
  assert.deepEqual(
    await sendTestPayment(
      { provider, p: { request: async () => "0xaa36a7" } },
      { to, amount: "0.001" },
    ),
    { chainId: 11155111, to, value: 1000000000000000n },
  );
});
