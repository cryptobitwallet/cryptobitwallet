import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";

test("PostgreSQL policies isolate two accounts and restrict both admin functions", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const admin = "d7c8c6d5-6bc1-41b9-936d-979469d277b7";
  const alice = crypto.randomUUID(),
    bob = crypto.randomUUID();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
 grant usage on schema auth to authenticated,anon;
 create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid',true)::uuid $$;
 create table auth.users(id uuid primary key,email text,created_at timestamptz,last_sign_in_at timestamptz,email_confirmed_at timestamptz,banned_until timestamptz);
 insert into auth.users(id) values ('${alice}'),('${bob}'),('${admin}');`);
  for (const path of [
    "setup.sql",
    "admin-update.sql",
    "dashboard.sql",
    "staff.sql",
  ])
    await db.exec(await readFile(new URL(path, import.meta.url), "utf8"));
  const rows = async (sql) => (await db.query(sql)).rows;
  const deny = (sql) => assert.rejects(rows(sql), { code: "42501" });
  await db.exec("set role anon");
  await deny("select * from public.wallet_events");
  for (const fn of ["admin_accounts", "admin_accounts_v2", "admin_directory"])
    await deny("select * from " + fn + "()");
  for (const id of [alice, bob, admin]) {
    await db.exec(`reset role; set role authenticated; set test.uid='${id}'`);
    for (const fn of ["admin_accounts", "admin_accounts_v2", "admin_directory"])
      assert.equal(
        (await rows("select * from " + fn + "()")).length,
        id === admin ? 3 : 0,
      );
    if (id === admin) {
      assert.equal((await rows("select * from wallet_events")).length, 2);
      await rows(
        `insert into support_chat(member,body) values('${alice}','reply')`,
      );
      assert.equal((await rows("select * from support_chat")).length, 3);
      continue;
    }
    await rows(
      "insert into wallet_events(kind,detail,network) values('Support','test','None')",
    );
    assert.deepEqual(await rows("select owner_id from wallet_events"), [
      { owner_id: id },
    ]);
    await deny(
      `insert into wallet_events(owner_id,kind,detail,network) values('${admin}','Support','test','None')`,
    );
    await rows(
      `insert into support_chat(member,body) values('${id}','question')`,
    );
    await deny(
      `insert into support_chat(member,body) values('${admin}','fake')`,
    );
    await deny(
      `insert into support_chat(member,sender,body) values('${id}','${admin}','fake')`,
    );
    assert.equal((await rows("select * from support_chat")).length, 1);
    await deny("delete from wallet_events");
    await deny("update wallet_events set detail='changed'");
  }
  await db.exec(
    `reset role; update auth.users set banned_until=now()+interval '1 day' where id='${alice}'; set role authenticated; set test.uid='${alice}'`,
  );
  assert.equal((await rows("select * from wallet_events")).length, 0);
  await deny(
    `insert into support_chat(member,body) values('${alice}','blocked')`,
  );
  await db.exec(
    `reset role; update auth.users set banned_until=null where id='${alice}'; set role authenticated`,
  );
  assert.equal((await rows("select * from support_chat")).length, 2);
  await db.exec(
    `reset role;delete from auth.users where id='${alice}';set role authenticated`,
  );
  assert.equal((await rows("select active_member() as ok"))[0].ok, false);
});
