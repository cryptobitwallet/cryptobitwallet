import test from "node:test";
import assert from "node:assert/strict";
import { verify } from "./verify.mjs";
const hash = "0x" + "a".repeat(64);
const mock =
  (status, chainId = 1n) =>
  () => ({
    getNetwork: async () => ({ chainId }),
    getTransaction: async () =>
      status === "missing"
        ? null
        : {
            hash,
            chainId,
            value: 1000000000000000n,
            to: "recipient",
            from: "sender",
          },
    getTransactionReceipt: async () =>
      status === "pending"
        ? null
        : {
            hash: status === "bad" ? "other" : hash,
            status,
            confirmations: async () => 5,
          },
    destroy() {},
  });
for (const [status, label] of [
  [1, "Successful"],
  [0, "Failed"],
  ["pending", "Pending"],
  [null, "Unknown"],
]) {
  test(label, async () => {
    const r = await verify(hash, "Ethereum", mock(status));
    assert.equal(r.status, label);
    assert.equal(r.amount, "0.001");
    assert.equal(r.confirmations, status === "pending" ? 0 : 5);
  });
}
test("reject malformed, missing, mismatched and wrong-chain results", async () => {
  await assert.rejects(verify("abc", "Ethereum", mock(1)), /hash/);
  await assert.rejects(verify(hash, "Ethereum", mock("missing")), /not found/);
  await assert.rejects(verify(hash, "Ethereum", mock("bad")), /mismatch/);
  await assert.rejects(verify(hash, "Sepolia", mock(1)), /Wrong network/);
  assert.equal(
    (await verify(hash, "Sepolia", mock(1, 11155111n))).status,
    "Successful",
  );
});
