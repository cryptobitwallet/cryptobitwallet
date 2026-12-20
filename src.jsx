import { Portfolio, History } from "./Portfolio.jsx";
import { Chat, Alerts } from "./Community.jsx";
import React, { useState as state, useEffect as effect } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import { Layers } from "lucide-react";
import Home from "./Home.jsx";
import { BrowserProvider, formatEther, isHexString } from "ethers";
import "./style.css";
import WalletDialog from "./WalletDialog.jsx";
import { watchBalance } from "./watch.mjs";
import Accounts from "./Accounts.jsx";
import { Team, StaffDesk, SetPassword } from "./Staff.jsx";
import { verify } from "./verify.mjs";
import { pair, endPairing } from "./wallet.mjs";
import { reviewPayment, sendTestPayment } from "./payment.mjs";
const inviteLink =
  location.pathname === "/staff" &&
  new URLSearchParams(location.hash.slice(1)).get("type") === "invite";
const db = createClient(
  "https://eltpdhttdrwpeajncvtq.supabase.co",
  "sb_publishable_mt20wguPn9b4EvuE0_qwhg_A7Z0bxxw",
);
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID;
const discovered = new Map();
window.addEventListener("eip6963:announceProvider", (e) =>
  discovered.set(e.detail.info.uuid, e.detail),
);
window.dispatchEvent(new Event("eip6963:requestProvider"));
function App() {
  const [setup, setupMode] = state(inviteLink);
  const [user, U] = state(),
    [login, L] = state(["/admin", "/staff"].includes(location.pathname)),
    [msg, M] = state(""),
    [busy, B] = state(false);
  effect(() => {
    const { data } = db.auth.onAuthStateChange((_, s) => {
      U(s?.user || null);
      M("");
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function submit(e) {
    e.preventDefault();
    B(true);
    M("");
    try {
      const credentials = Object.fromEntries(new FormData(e.target));
      const { data, error } =
        await db.auth[login ? "signInWithPassword" : "signUp"](credentials);
      if (error) throw error;
      if (!data.session)
        M("Check your email for a confirmation link, then sign in.");
    } catch (err) {
      M(err.message);
    } finally {
      B(false);
    }
  }
  if (user === undefined)
    return (
      <main role="status" className="py-10">
        Loading…
      </main>
    );
  if (!user)
    return (
      <Home
        login={login}
        change={(value) => {
          L(location.pathname === "/staff" || value);
          M("");
        }}
        submit={submit}
        busy={busy}
        msg={msg}
      />
    );
  return (
    <>
      <header>
        <div className="row brand">
          <Layers size={39} className="mark" />
          CryptoBitWallet
        </div>
        <button
          onClick={async () => {
            await db.auth.signOut({ scope: "local" });
            setupMode(false);
            await endPairing().catch(() => {});
          }}
        >
          Sign out
        </button>
      </header>
      <main>
        {setup ? (
          <SetPassword db={db} user={user} done={() => setupMode(false)} />
        ) : (
          <Dashboard key={user.id} user={user} />
        )}
      </main>
      <footer>
        © CryptoBitWallet
        <span>Never share a recovery phrase or private key.</span>
      </footer>
    </>
  );
}
function Dashboard({ user }) {
  const admin = user.id === "d7c8c6d5-6bc1-41b9-936d-979469d277b7";
  const [tab, T] = state(
      admin && location.pathname === "/admin"
        ? "Admin"
        : location.pathname === "/staff"
          ? "Customers"
          : "Portfolio",
    ),
    [events, E] = state([]),
    [users, A] = state([]),
    [error, F] = state(""),
    [msg, M] = state(""),
    [busy, B] = state(false),
    [wallet, W] = state(null),
    [receipt, R] = state(null),
    [review, V] = state(null),
    [filter, H] = state("");
  const [, redraw] = state(0);
  effect(() => {
    const update = () => redraw((n) => n + 1);
    window.addEventListener("eip6963:announceProvider", update);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    return () => window.removeEventListener("eip6963:announceProvider", update);
  }, []);
  const [active, allow] = state(null);
  const [staff, setStaff] = state(null);
  effect(() => {
    let live = true;
    async function check() {
      const [r, role] = await Promise.all([
        db.rpc("active_member"),
        db.rpc("is_support_staff"),
      ]);
      if (live) setStaff(role.data === true);
      if (live) allow(r.error ? "error" : r.data);
    }
    check();
    const id = setInterval(check, 30000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, []);
  const request = React.useRef(0);
  async function refresh() {
    const token = ++request.current;
    let q = db
      .from("wallet_events")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (tab !== "Admin") q = q.eq("owner_id", user.id);
    const { data, error } = await q;
    if (token !== request.current) return;
    if (error) {
      F("Activity unavailable. Check the Supabase setup and connection.");
      return;
    }
    E(data);
    F("");
    if (tab === "Admin" && admin) {
      let r = await db.rpc("admin_directory");
      if (r.error?.code === "PGRST202") r = await db.rpc("admin_accounts");
      if (token !== request.current) return;
      if (r.error) F(r.error.message);
      else A(r.data);
    }
  }
  effect(() => {
    if (active !== true) return;
    refresh();
    if (tab === "Admin") {
      const id = setInterval(refresh, 15000);
      return () => clearInterval(id);
    }
  }, [tab, active]);
  async function record(kind, detail, network = "None") {
    const { error } = await db
      .from("wallet_events")
      .insert({ kind, detail, network });
    if (error) {
      F("Activity could not be saved. Check Supabase setup.");
      return false;
    }
    await refresh();
    return true;
  }
  async function run(fn) {
    B(true);
    M("");
    try {
      await fn();
    } catch (e) {
      M(e.shortMessage || e.message || "Request cancelled");
    } finally {
      B(false);
    }
  }
  function watch(address, network) {
    return run(async () => W(await watchBalance(address, network)));
  }
  async function connect(p, name, refreshOnly = false) {
    if (!p) p = await pair(projectId);
    const provider = new BrowserProvider(p);
    const [address] = await provider.send("eth_requestAccounts", []);
    const id = Number((await provider.getNetwork()).chainId);
    if (![1, 11155111].includes(id))
      throw Error("Select Ethereum or Sepolia in your wallet and reconnect.");
    const network = id === 1 ? "Ethereum" : "Sepolia";
    const balance = formatEther(await provider.getBalance(address));
    W({ address, network, balance, p, provider, name });
    if (!refreshOnly)
      await record("Connection", address + " · " + name, network);
  }
  effect(() => {
    if (!wallet?.p) return;
    const reset = () => {
      W(null);
      V(null);
      M("Wallet changed or disconnected. Reconnect to refresh.");
    };
    const keys = ["chainChanged", "accountsChanged", "disconnect"];
    keys.forEach((k) => wallet.p.on?.(k, reset));
    return () => keys.forEach((k) => wallet.p.removeListener?.(k, reset));
  }, [wallet]);
  async function lookup(hash, network) {
    R(null);
    R(await verify(hash, network));
    await record("Lookup", hash, network);
  }
  async function pay() {
    const tx = await sendTestPayment(wallet, review);
    V(null);
    M(
      "Submitted on Sepolia. Save this hash and verify the result before retrying. " +
        tx.hash,
    );
    await record("Payment", tx.hash, "Sepolia");
  }
  if (active !== true)
    return (
      <p className="box">
        {active === null
          ? "Checking account…"
          : active === false
            ? "Account access is suspended or unavailable."
            : "Cannot verify access. Check your connection and dashboard database setup, then reload."}
      </p>
    );
  const providers = [...discovered.values()];
  if (!providers.length && window.ethereum)
    providers.push({
      info: { name: "Browser wallet" },
      provider: window.ethereum,
    });

  return (
    <div className="grid gap-6 py-10">
      <small>{user.email}</small>
      {admin && <Alerts db={db} />}
      <nav>
        {[
          "Portfolio",
          "History",
          "Verify",
          "Pay",
          "Support",
          ...(staff ? ["Customers"] : []),
          ...(admin ? ["Admin"] : []),
        ].map((t) => (
          <button
            key={t}
            disabled={busy}
            className={tab === t ? "active" : ""}
            onClick={() => {
              if (t === tab) return;
              E([]);
              H("");
              T(t);
              M("");
              V(null);
              R(null);
            }}
          >
            {t}
          </button>
        ))}
      </nav>
      {error && (
        <p role="alert" className="text-amber-200">
          {error}
        </p>
      )}
      {tab === "Customers" &&
        (staff ? (
          <StaffDesk db={db} me={user.id} />
        ) : (
          <p>
            {staff === null
              ? "Checking staff access…"
              : "No staff access. Contact the administrator or choose Portfolio."}
          </p>
        ))}
      {tab === "History" && <History db={db} wallet={wallet} events={events} />}
      {tab === "Portfolio" && wallet?.network === "Ethereum" && (
        <Portfolio key={wallet.address} wallet={wallet} />
      )}
      {tab === "Portfolio" && (
        <section className="box">
          <h2>Wallet overview</h2>
          {wallet ? (
            <>
              <small>
                {wallet.network} · {wallet.name}
              </small>
              {wallet.network === "Sepolia" && (
                <h2>{wallet.balance} test ETH</h2>
              )}
              <p>{wallet.address}</p>
              <div className="row">
                <button
                  disabled={busy}
                  onClick={() =>
                    wallet.watchOnly
                      ? watch(wallet.address, wallet.network)
                      : run(() => connect(wallet.p, wallet.name, true))
                  }
                >
                  Refresh balances
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      W(null);
                      if (wallet.p?.isWalletConnect) await endPairing();
                    })
                  }
                >
                  {wallet.watchOnly ? "Stop viewing" : "Disconnect from page"}
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                Connect a wallet or view a public address. Connections share
                your address, network and provider with the administrator.
              </p>
              <WalletDialog
                providers={providers}
                enabled={Boolean(projectId)}
                busy={busy}
                connect={(p, name) => run(() => connect(p, name))}
                watch={watch}
              />
            </>
          )}
        </section>
      )}
      {tab === "Verify" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.target.elements;
            run(() => lookup(f.tx.value.trim(), f.net.value));
          }}
        >
          <h2>Verify transaction</h2>
          <label>
            Network
            <select disabled={busy} onChange={() => R(null)} name="net">
              <option>Ethereum</option>
              <option>Sepolia</option>
            </select>
          </label>
          <label>
            Transaction hash
            <input
              disabled={busy}
              onChange={() => R(null)}
              required
              name="tx"
              placeholder="0x…"
            />
          </label>
          <button disabled={busy} className="primary">
            Check on chain
          </button>
          {receipt && (
            <div key={receipt.hash}>
              <h3>
                {receipt.network} · {receipt.status} · {receipt.amount} ETH
              </h3>
              <p>From {receipt.from}</p>
              <p>To {receipt.to}</p>
              <small>{receipt.hash}</small>
              <small>Confirmations · {receipt.confirmations}</small>
              <a
                href={
                  "https://" +
                  (receipt.network === "Sepolia" ? "sepolia." : "") +
                  "etherscan.io/tx/" +
                  receipt.hash
                }
                target="_blank"
                rel="noreferrer"
              >
                View on explorer ↗
              </a>
            </div>
          )}
        </form>
      )}
      {tab === "Pay" && (
        <section className="box">
          <h2>Send Sepolia test ETH</h2>
          {wallet?.watchOnly ? (
            <p>
              Read-only mode. Stop viewing this address in Portfolio and connect
              a Sepolia wallet to send test ETH.
            </p>
          ) : wallet?.network !== "Sepolia" ? (
            <p>
              Switch your wallet to Sepolia and connect from Portfolio to make a
              test payment.
            </p>
          ) : review ? (
            <>
              <p>From {wallet.address}</p>
              <p>To {review.to}</p>
              <h3>{review.amount} test ETH plus network fee</h3>
              <small>
                Check the fee and destination in your wallet before approving.
              </small>
              <button
                disabled={busy}
                onClick={() => run(pay)}
                className="primary"
              >
                Continue to wallet
              </button>
              <button disabled={busy} onClick={() => V(null)}>
                Cancel
              </button>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = e.target.elements;
                run(() => {
                  V(reviewPayment(f.recipient.value, f.amount.value));
                });
              }}
            >
              <label>
                Recipient address
                <input required name="recipient" pattern="0x[a-fA-F0-9]{40}" />
              </label>
              <label>
                Test ETH
                <input required name="amount" inputMode="decimal" />
              </label>
              <button disabled={busy}>Review payment</button>
            </form>
          )}
        </section>
      )}
      {tab === "Support" && (
        <Chat db={db} me={user.id} member={user.id} title="Support chat" />
      )}
      {busy && <p>Working…</p>}
      {msg && (
        <p className="break-all" role="status">
          {msg}
        </p>
      )}
      {admin && tab === "Admin" && (
        <Team users={users} me={user.id} db={db} refresh={refresh} />
      )}
      {admin && tab === "Admin" && (
        <Accounts
          db={db}
          me={user.id}
          refresh={refresh}
          users={users}
          events={events}
          select={(id) => {
            H(id);
            document.getElementById("activity")?.scrollIntoView();
          }}
        />
      )}
      <section id="activity" className="box">
        <div className="row justify-between">
          <h2>{tab === "Admin" ? "All account activity" : "Your activity"}</h2>
          <button onClick={refresh}>Refresh</button>
        </div>
        <small>
          Latest 100 entries. Wallet addresses and hashes are user-reported.
          Check each transaction on chain.
        </small>
        <input
          placeholder="Filter by address, email or event"
          aria-label="Filter activity"
          value={filter}
          onChange={(e) => H(e.target.value)}
        />
        {filter && <button onClick={() => H("")}>Clear filter</button>}
        {!events.some((e) =>
          [
            e.owner_id,
            e.kind,
            e.detail,
            e.network,
            users.find((u) => u.uid === e.owner_id)?.email,
          ]
            .join(" ")
            .toLowerCase()
            .includes(filter.toLowerCase()),
        ) && <p>No matching recent activity.</p>}
        {events.map((e) => {
          const email =
            tab === "Admin"
              ? users.find((u) => u.uid === e.owner_id)?.email || e.owner_id
              : "";
          return (
            [email, e.owner_id, e.kind, e.detail, e.network]
              .join(" ")
              .toLowerCase()
              .includes(filter.toLowerCase()) && (
              <article className="entry" key={e.id}>
                <small>
                  {email} · {new Date(e.created_at).toLocaleString()}
                </small>
                <strong>
                  {e.kind} {e.network === "None" ? "" : e.network}
                </strong>
                <p>{e.detail}</p>
                {["Lookup", "Payment"].includes(e.kind) &&
                  isHexString(e.detail, 32) && (
                    <a
                      href={
                        "https://" +
                        (e.network === "Sepolia" ? "sepolia." : "") +
                        "etherscan.io/tx/" +
                        e.detail
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      View on explorer ↗
                    </a>
                  )}
              </article>
            )
          );
        })}
      </section>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
