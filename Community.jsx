import React, { useState, useEffect, useRef } from "react";
import { Bell, Send } from "lucide-react";
export function Alerts({ db }) {
  const [items, set] = useState([]),
    [seen, mark] = useState(() =>
      Number(localStorage.getItem("cbw-seen") || 0),
    );
  useEffect(() => {
    let live = true;
    async function load() {
      const [accounts, connections] = await Promise.all([
        db.rpc("admin_directory"),
        db
          .from("wallet_events")
          .select("created_at,owner_id")
          .eq("kind", "Connection")
          .order("created_at", { ascending: false })
          .limit(30),
      ]);
      if (!live || !accounts.data) return;
      const users = accounts.data;
      const notices = users.flatMap((u) => [
        [u.registered, "Registration", u.email],
        [u.last_message, "Chat update", u.email],
      ]);
      for (const c of connections.data || [])
        notices.push([
          c.created_at,
          "Wallet connection reported",
          users.find((u) => u.uid === c.owner_id)?.email || c.owner_id,
        ]);
      set(
        notices
          .filter((n) => n[0])
          .sort((a, b) => Date.parse(b[0]) - Date.parse(a[0]))
          .slice(0, 30),
      );
    }
    load();
    const timer = setInterval(load, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  const unread = items.filter((i) => Date.parse(i[0]) > seen).length;
  return (
    <details className="alerts">
      <summary className="row cursor-pointer">
        <Bell size={18} />
        Notifications <strong aria-live="polite">{unread} new</strong>
      </summary>
      <small>Latest 30 · updates every 30 seconds</small>
      <button
        onClick={() => {
          const t = Date.parse(items[0]?.[0]) || 0;
          mark(t);
          localStorage.setItem("cbw-seen", String(t));
        }}
      >
        Mark all read
      </button>
      {items.map(([time, label, email], i) => (
        <div className="entry" key={i}>
          <strong>{label}</strong> · {email}
          <small>{new Date(time).toLocaleString()}</small>
        </div>
      ))}
    </details>
  );
}
export function Chat({ db, member, me, title }) {
  const [messages, set] = useState([]),
    [draft, D] = useState(""),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  const bottom = useRef(null),
    version = useRef(0);
  async function load() {
    const n = ++version.current;
    const r = await db
      .from("support_chat")
      .select("*")
      .eq("member", member)
      .order("id", { ascending: false })
      .limit(100);
    if (n !== version.current) return;
    if (r.error) {
      E("Chat unavailable. Check your connection or dashboard setup.");
      return;
    }
    set(r.data.reverse());
  }
  useEffect(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => {
      clearInterval(timer);
      version.current++;
    };
  }, [member]);
  useEffect(() => {
    if (bottom.current) bottom.current.scrollTop = bottom.current.scrollHeight;
  }, [messages.at(-1)?.id]);
  async function send(e) {
    e.preventDefault();
    if (!draft.trim() || busy) return;
    B(true);
    E("");
    const r = await db
      .from("support_chat")
      .insert({ member, body: draft.trim() });
    if (r.error) E("Message could not be sent.");
    else {
      D("");
      await load();
    }
    B(false);
  }
  return (
    <section className="box">
      <h2>{title}</h2>
      <small>
        Administrators and assigned staff can read this thread · Latest 100
        messages · Updates every 5 seconds
      </small>
      <div className="messages" ref={bottom} role="log">
        {!messages.length && <p>Start a conversation below.</p>}
        {messages.map((m) => (
          <div
            className={"bubble " + (m.sender === me ? "mine" : "")}
            key={m.id}
          >
            <small>
              {m.sender === me
                ? "You"
                : m.sender === member
                  ? "Customer"
                  : "Support"}{" "}
              · {new Date(m.sent_at).toLocaleString()}
            </small>
            {m.body}
          </div>
        ))}
      </div>
      <form onSubmit={send}>
        <label>
          Message
          <textarea
            disabled={busy}
            value={draft}
            onChange={(e) => D(e.target.value)}
            required
            maxLength={1000}
            placeholder="Leave out passwords, private keys and recovery phrases."
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy || !draft.trim()} className="primary">
          <Send size={17} />
          Send message
        </button>
      </form>
    </section>
  );
}
export function Manage({ db, user, refresh }) {
  const [action, A] = useState(""),
    [confirmation, C] = useState(""),
    [busy, B] = useState(false),
    [msg, M] = useState("");
  async function change() {
    B(true);
    M("");
    try {
      const { data } = await db.auth.getSession();
      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + data.session.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action, uid: user.uid, confirm: confirmation }),
      });
      const result = await response.json();
      M(result.message);
      if (response.ok) {
        A("");
        C("");
        await refresh();
      }
    } catch {
      M("Could not verify the result. Refresh before retrying.");
    } finally {
      B(false);
    }
  }
  return (
    <div className="mt-3">
      {!action ? (
        <div className="row">
          <button onClick={() => A(user.suspended ? "restore" : "suspend")}>
            {user.suspended ? "Restore access" : "Suspend"}
          </button>
          <button className="danger" onClick={() => A("delete")}>
            Delete account
          </button>
        </div>
      ) : (
        <div className="grid gap-3">
          <p>
            Confirm {action} for {user.email}?
          </p>
          {action === "delete" && (
            <label>
              Permanently deletes the account, activity and chat. Type the full
              email to confirm.
              <input
                value={confirmation}
                onChange={(e) => C(e.target.value)}
                autoComplete="off"
              />
            </label>
          )}
          <div className="row">
            <button
              disabled={busy}
              onClick={() => {
                A("");
                C("");
              }}
            >
              Cancel
            </button>
            <button
              className="danger"
              disabled={
                busy ||
                (action === "delete" &&
                  (!confirmation || confirmation !== user.email))
              }
              onClick={change}
            >
              Confirm {action}
            </button>
          </div>
        </div>
      )}
      <p role="status">{msg}</p>
    </div>
  );
}
