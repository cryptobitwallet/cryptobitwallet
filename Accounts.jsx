import { Chat, Manage } from "./Community.jsx";
import React, { useState } from "react";
const date = (value) => (value ? new Date(value).toLocaleString() : "Never");
export default function Accounts({ users, events, select, db, me, refresh }) {
  const [thread, open] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const visible = users.filter(
    (u) =>
      [u.email, u.uid]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()) &&
      (status === "All" ||
        (status === "Suspended" && u.suspended) ||
        (status === "Support chats" && u.last_message) ||
        (status === "Never signed in" && !u.last_login) ||
        (status === "Awaiting confirmation" && u.confirmed === null)),
  );
  return (
    <>
      <div className="tiles">
        {[
          ["Registered accounts", users.length],
          ["Signed in at least once", users.filter((u) => u.last_login).length],
          ["Support conversations", users.filter((u) => u.last_message).length],
        ].map(([title, value]) => (
          <div className="box" key={title}>
            <small>{title}</small>
            <h2>{value}</h2>
          </div>
        ))}
      </div>
      <section className="box">
        <h2>Account directory</h2>
        <input
          aria-label="Find accounts"
          placeholder="Search email or user ID"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Account status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {[
            "All",
            "Never signed in",
            "Suspended",
            "Support chats",
            ...(users.some((u) => "confirmed" in u)
              ? ["Awaiting confirmation"]
              : []),
          ].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {!visible.length && <p>No matching accounts.</p>}
        {visible.map((u) => (
          <details key={u.uid} className="entry">
            <summary className="cursor-pointer">
              {u.email || u.uid} {u.suspended && " · Suspended"}{" "}
              {u.last_message && " · Chat " + date(u.last_message)}{" "}
              <small>
                {!("confirmed" in u)
                  ? "Confirmation status unavailable"
                  : u.confirmed
                    ? "Email confirmed"
                    : "Awaiting confirmation"}
              </small>
            </summary>
            <small>Joined {date(u.registered)}</small>
            <small>Last login · {date(u.last_login)}</small>
            <small>{u.uid}</small>
            <button className="mt-3" onClick={() => select(u.uid)}>
              Show recent activity
            </button>
            {u.uid !== me && (
              <>
                <button
                  className="mt-3"
                  onClick={() => open(thread === u.uid ? null : u.uid)}
                >
                  {thread === u.uid ? "Close chat" : "Open support chat"}
                </button>
                {thread === u.uid && (
                  <Chat db={db} me={me} member={u.uid} title={u.email} />
                )}
                <Manage user={u} db={db} refresh={refresh} />
              </>
            )}
          </details>
        ))}
      </section>
    </>
  );
}
