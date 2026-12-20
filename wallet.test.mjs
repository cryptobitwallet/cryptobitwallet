import test from "node:test";
import assert from "node:assert/strict";
import { pair, endPairing } from "./wallet.mjs";

test("QR pairing requests Ethereum and Sepolia, clears stale sessions and disconnects", async () => {
  await assert.rejects(pair(""), /configuration/);
  globalThis.location = new URL("https://example.org");
  const calls = [];
  const provider = {
    session: {},
    async connect() {
      calls.push("connect");
      this.session = {};
    },
    async disconnect() {
      calls.push("disconnect");
      this.session = null;
    },
  };
  const init = async (options) => {
    assert.equal(options.showQrModal, true);
    assert.deepEqual(options.optionalChains, [1, 11155111]);
    assert.equal(options.metadata.url, location.origin);
    return provider;
  };
  assert.equal(
    await pair("a".repeat(32), async () => ({ EthereumProvider: { init } })),
    provider,
  );
  await endPairing();
  assert.deepEqual(calls, ["disconnect", "connect", "disconnect"]);
});
import { watchBalance } from "./watch.mjs";
import { sendTestPayment } from "./payment.mjs";

test("invalid address input never reaches RPC", async () => {
  let calls = 0;
  for (const value of ["0x123", "0x" + "a".repeat(64), "invalid input"]) {
    await assert.rejects(
      watchBalance(value, "Ethereum", () => calls++),
      /public Ethereum/,
    );
  }
  assert.equal(calls, 0);
});

test("watch-only balances cannot sign payments", async () => {
  for (const [network, chainId] of [
    ["Ethereum", 1n],
    ["Sepolia", 11155111n],
  ]) {
    const address = "0x" + "1".repeat(40);
    const view = await watchBalance(address, network, () => ({
      getNetwork: async () => ({ chainId }),
      getBalance: async (to) => {
        assert.equal(to, address);
        return 1000000000000000000n;
      },
      destroy() {},
    }));
    assert.equal(view.balance, "1.0");
    assert.equal(view.provider, undefined);
    await assert.rejects(sendTestPayment(view, {}), /Read-only/);
  }
});
