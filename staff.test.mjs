import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "./functions/api/accounts.js";
const admin = "d7c8c6d5-6bc1-41b9-936d-979469d277b7";
test("staff invitations require owner approval and link only the invited identity", async () => {
  const uid = crypto.randomUUID(),
    email = "agent@example.org",
    calls = [];
  const client = () => ({
    auth: {
      getUser: async (id) => ({ data: { user: { id } } }),
      admin: {
        inviteUserByEmail: async (address, opts) => {
          calls.push([address, opts.redirectTo]);
          return {
            data: {
              user: { id: uid, email, invited_at: new Date().toISOString() },
            },
          };
        },
      },
    },
    from: (table) => ({
      insert: async (row) => {
        calls.push([table, row]);
        return {};
      },
    }),
  });
  const run = async (id) =>
    (
      await onRequestPost(
        {
          request: new Request("https://example.org/api/accounts", {
            method: "POST",
            headers: {
              Origin: "https://example.org",
              Authorization: "Bearer " + id,
            },
            body: JSON.stringify({ action: "invite", email }),
          }),
          env: { SUPABASE_SECRET_KEY: "mock" },
        },
        client,
      )
    ).status;
  assert.equal(await run(uid), 403);
  assert.equal(calls.length, 0);
  assert.equal(await run(admin), 200);
  assert.deepEqual(calls, [
    [email, "https://cryptobitwallet.pages.dev/staff"],
    ["support_staff", { uid }],
  ]);
});
test("staff isolation, customer reassignment, suspension, removal and chat history", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const [a, b, c, d] = Array.from({ length: 4 }, () => crypto.randomUUID());
  await db.exec(`create role anon; create role authenticated; create role service_role;create schema auth;
 grant usage on schema auth to authenticated,anon;
 create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid',true)::uuid $$;
 create table auth.users(id uuid primary key,email text,created_at timestamptz,last_sign_in_at timestamptz,email_confirmed_at timestamptz,banned_until timestamptz);
 insert into auth.users(id,email_confirmed_at) values ${[admin, a, b, c, d].map((id) => "('" + id + "',now())").join(",")};`);
  for (const file of [
    "setup.sql",
    "admin-update.sql",
    "dashboard.sql",
    "staff.sql",
    "staff.sql",
  ])
    await db.exec(await readFile(new URL(file, import.meta.url), "utf8"));
  const as = (id) =>
    db.exec(`reset role;set role authenticated;set test.uid='${id}'`);
  const rows = async (sql) => (await db.query(sql)).rows;
  const change = (action, id, agent = null) =>
    rows(
      `select staff_change('${action}','${id}',${agent ? "'" + agent + "'" : "null"})`,
    );
  const chat = (id) =>
    rows(`insert into support_chat(member,body) values('${id}','Hello')`);
  const count = async (table) => (await rows("select * from " + table)).length;
  const denied = (p) => assert.rejects(p, { code: "42501" });
  await db.exec("set role anon");
  await denied(rows("select * from my_customers()"));
  await as(c);
  await denied(change("grant", c));
  await chat(c);
  await rows(
    "insert into wallet_events(kind,detail,network) values('Support','private','None')",
  );
  await as(d);
  await chat(d);
  await as(admin);
  await change("grant", a);
  await change("grant", b);
  await assert.rejects(change("assign", admin, a));
  await assert.rejects(change("assign", c, d));
  await change("assign", c, a);
  await as(a);
  assert.equal(await count("my_customers()"), 1);
  for (const table of [
    "wallet_events",
    "admin_directory()",
    "customer_assignments",
    "support_staff",
  ])
    assert.equal(await count(table), 0);
  assert.equal(await count("support_chat"), 1);
  await chat(c);
  await denied(chat(d));
  await denied(change("assign", d, a));
  await as(admin);
  await change("assign", c, b);
  await as(a);
  assert.equal(await count("support_chat"), 0);
  await denied(chat(c));
  await as(b);
  assert.equal(await count("support_chat"), 2);
  await db.exec(
    `reset role;update auth.users set banned_until=now()+interval '1 day' where id='${b}';set role authenticated`,
  );
  await denied(chat(c));
  assert.equal(await count("my_customers()"), 0);
  await as(admin);
  await change("unassign", c);
  await change("assign", c, a);
  await change("revoke", a);
  assert.equal(await count("customer_assignments"), 0);
  await as(a);
  await denied(chat(c));
  await as(c);
  assert.equal(await count("support_chat"), 2);
});
