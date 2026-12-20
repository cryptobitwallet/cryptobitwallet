import React, { useEffect, useState } from "react";
import { UserPlus, Users, MessageCircle } from "lucide-react";
import { Chat } from "./Community.jsx";

export function Team({ db, users, me, refresh }) {
  const [team, set] = useState(null),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [message, M] = useState("");
  const [email, mail] = useState(""),
    [query, search] = useState(""),
    [filter, F] = useState("all");
  async function load() {
    const [members, links] = await Promise.all([
      db.from("support_staff").select("uid"),
      db.from("customer_assignments").select("customer,agent"),
    ]);
    if (members.error || links.error) {
      E("Staff setup unavailable. Check staff.sql and refresh.");
      set(null);
      return;
    }
    E("");
    set({
      ids: new Set(members.data.map((m) => m.uid)),
      owner: new Map(links.data.map((l) => [l.customer, l.agent])),
    });
  }
  useEffect(() => {
    load();
  }, [users]);
  async function run(fn) {
    B(true);
    M("");
    try {
      const result = await fn();
      M(result);
      await Promise.all([refresh(), load()]);
    } catch (e) {
      M(e.message || "Could not save this change. Refresh and try again.");
    } finally {
      B(false);
    }
  }
  function invite(e) {
    e.preventDefault();
    if (!window.confirm("Send a staff invitation to " + email.trim() + "?"))
      return;
    run(async () => {
      const { data } = await db.auth.getSession();
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + data.session.access_token,
        },
        body: JSON.stringify({ action: "invite", email: email.trim() }),
      });
      const result = await res.json();
      if (res.ok) mail("");
      return result.message;
    });
  }
  function change(operation, user, staff_id = null) {
    const person = users.find((u) => u.uid === staff_id);
    const question = {
      grant:
        "Grant staff access to " +
        user.email +
        " and clear their own customer assignment?",
      revoke:
        "Remove staff access for " +
        user.email +
        "? Their customers will become unassigned.",
      assign:
        "Assign " +
        user.email +
        " to " +
        person?.email +
        "? They will see the entire support conversation.",
      unassign: "Remove the assigned staff member from " + user.email + "?",
    };
    if (!window.confirm(question[operation])) return;
    run(async () => {
      const { error } = await db.rpc("staff_change", {
        operation,
        target: user.uid,
        staff_id,
      });
      if (error) throw error;
      return "Saved changes for " + user.email;
    });
  }
  if (!team)
    return (
      <section className="box">
        <p>{error || "Loading team…"}</p>
      </section>
    );
  const staff = users.filter((u) => team.ids.has(u.uid));
  const customers = users.filter((u) => u.uid !== me && !team.ids.has(u.uid));
  const visible = customers.filter(
    (u) =>
      (u.email || u.uid).toLowerCase().includes(query.toLowerCase()) &&
      (filter === "all" || (team.owner.get(u.uid) || "none") === filter),
  );
  return (
    <section className="box">
      <div className="row">
        <Users />
        <h2>Staff & assignments</h2>
      </div>
      <p>
        Staff can read and reply to assigned customers’ support chats. Only you
        can change access.
      </p>
      <form onSubmit={invite}>
        <label>
          New staff email
          <input
            required
            type="email"
            value={email}
            autoComplete="off"
            onChange={(e) => mail(e.target.value)}
            placeholder="name@example.com"
          />
        </label>
        <button disabled={busy} className="primary">
          <UserPlus size={17} />
          Invite staff
        </button>
      </form>
      {message && <p role="status">{message}</p>}
      <h3>Team · {staff.length}</h3>
      {staff.map((u) => (
        <div className="entry" key={u.uid}>
          <strong>{u.email}</strong>
          <small>
            {u.suspended
              ? "Suspended"
              : u.confirmed
                ? "Active"
                : "Invitation pending"}{" "}
            · {customers.filter((c) => team.owner.get(c.uid) === u.uid).length}{" "}
            assigned
          </small>
          <button
            disabled={busy}
            className="danger mt-2"
            onClick={() => change("revoke", u)}
          >
            Remove staff access
          </button>
        </div>
      ))}
      <h3>
        Customer assignments ·{" "}
        {customers.filter((u) => !team.owner.has(u.uid)).length} unassigned
      </h3>
      <input
        type="search"
        aria-label="Find customer"
        placeholder="Find customer by email"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <select
        aria-label="Filter by staff"
        value={filter}
        onChange={(e) => F(e.target.value)}
      >
        <option value="all">All customers</option>
        <option value="none">Unassigned</option>
        {staff.map((s) => (
          <option key={s.uid} value={s.uid}>
            {s.email}
          </option>
        ))}
      </select>
      {!visible.length && <small>No matching customers.</small>}
      {visible.map((u) => (
        <div key={u.uid} className="entry">
          <strong>{u.email || u.uid}</strong>
          <label className="mt-2">
            Assigned staff
            <select
              disabled={busy}
              value={team.owner.get(u.uid) || ""}
              onChange={(e) =>
                change(
                  e.target.value ? "assign" : "unassign",
                  u,
                  e.target.value || null,
                )
              }
            >
              <option value="">Unassigned</option>
              {staff.map((s) => (
                <option
                  disabled={s.suspended || !s.confirmed}
                  key={s.uid}
                  value={s.uid}
                >
                  {s.email}
                  {s.suspended
                    ? " (suspended)"
                    : !s.confirmed
                      ? " (pending)"
                      : ""}
                </option>
              ))}
            </select>
          </label>
          {u.confirmed && !u.suspended && (
            <button
              disabled={busy}
              className="mt-3"
              onClick={() => change("grant", u)}
            >
              Grant staff access
            </button>
          )}
        </div>
      ))}
    </section>
  );
}

export function StaffDesk({ db, me }) {
  const [customers, C] = useState([]),
    [id, choose] = useState(""),
    [query, Q] = useState(""),
    [error, E] = useState("");
  useEffect(() => {
    let live = true;
    async function load() {
      const r = await db.rpc("my_customers");
      if (!live) return;
      C(r.data || []);
      E(r.error ? "Could not load customers." : "");
    }
    load();
    const timer = setInterval(load, 10000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  const current = customers.find((c) => c.uid === id);
  return (
    <>
      <section className="box">
        <div className="row">
          <MessageCircle />
          <h2>My customers · {customers.length}</h2>
        </div>
        {error && <p role="alert">{error}</p>}
        <input
          type="search"
          placeholder="Search assigned customers"
          aria-label="Search assigned customers"
          value={query}
          onChange={(e) => Q(e.target.value)}
        />
        {!customers.length && <p>No customers assigned yet.</p>}
        {customers
          .filter((c) => c.email?.toLowerCase().includes(query.toLowerCase()))
          .map((c) => (
            <button
              key={c.uid}
              className={c.uid === id ? "active" : ""}
              onClick={() => choose(c.uid)}
            >
              {c.email}
              <small>
                {c.last_message
                  ? new Date(c.last_message).toLocaleString()
                  : "Start chat"}
              </small>
            </button>
          ))}
      </section>
      {current && (
        <Chat
          key={current.uid}
          db={db}
          me={me}
          member={current.uid}
          title={"Support · " + current.email}
        />
      )}
    </>
  );
}

export function SetPassword({ db, user, done }) {
  const [error, E] = useState(""),
    [busy, B] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const { password, repeat } = e.target.elements;
    if (password.value !== repeat.value) {
      E("Passwords must match.");
      return;
    }
    B(true);
    try {
      const r = await db.auth.updateUser({ password: password.value });
      if (r.error) throw r.error;
      done();
    } catch (err) {
      E(err.message);
    } finally {
      B(false);
    }
  }
  return (
    <form className="max-w-md mx-auto my-10" onSubmit={submit}>
      <h2>Set your staff password</h2>
      <p>{user.email}</p>
      <label>
        New password
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
        />
      </label>
      <label>
        Confirm password
        <input
          name="repeat"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
        />
      </label>
      <small>
        Use at least 12 characters. Never share your password with an
        administrator.
      </small>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        Save password
      </button>
    </form>
  );
}
