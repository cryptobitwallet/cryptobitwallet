import test from "node:test";
import assert from "node:assert/strict";
import { summarize } from "./market.mjs";
import { onRequestPost } from "./functions/api/accounts.js";

test("portfolio uses reciprocal USD quotes and flags incomplete totals", () => {
  const rates = { ETH: 0.001, USDT: 1, USDC: 1, WBTC: 0.00002 };
  const result = summarize(["1", "2", "3", "0"], rates);
  assert.equal(result.total, 1005);
  assert.equal(result.partial, false);
  assert.equal(summarize(["0", null, "0", "0"], rates).partial, true);
  assert.equal(summarize(["1", "1", "1", "1"], {}).total, 0);
});
test("server rejects non-admin and self changes, requires matching email and applies only confirmed actions", async () => {
  const admin = "d7c8c6d5-6bc1-41b9-936d-979469d277b7";
  const uid = crypto.randomUUID(),
    calls = [];
  const client = () => ({
    auth: {
      getUser: async (id) => ({ data: { user: { id } } }),
      admin: {
        getUserById: async () => ({
          data: { user: { email: "test@example.org" } },
        }),
        updateUserById: async (id, options) => {
          calls.push(options.ban_duration);
          return {};
        },
        deleteUser: async (id) => {
          calls.push(id);
          return {};
        },
      },
    },
  });
  async function run(id, action, target = uid, confirm = "") {
    const request = new Request("https://example.org/api/accounts", {
      method: "POST",
      headers: { Origin: "https://example.org", Authorization: "Bearer " + id },
      body: JSON.stringify({ uid: target, action, confirm }),
    });
    return (
      await onRequestPost(
        { request, env: { SUPABASE_SECRET_KEY: "mock" } },
        client,
      )
    ).status;
  }
  assert.equal(await run(uid, "suspend"), 403);
  assert.equal(await run(admin, "delete", admin), 400);
  assert.equal(await run(admin, "delete"), 400);
  assert.equal(await run(admin, "suspend"), 200);
  assert.equal(await run(admin, "restore"), 200);
  assert.equal(await run(admin, "delete", uid, "test@example.org"), 200);
  assert.deepEqual(calls, ["876000h", "none", uid]);
});
