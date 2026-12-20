import React, { useState as state, useEffect as effect } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import {
  Wallet,
  Layers,
  ArrowUpRight,
  ScanSearch,
  ChartPie,
  ShieldCheck,
} from "lucide-react";
import { BrowserProvider, formatEther, isHexString } from "ethers";
import "./style.css";
import Accounts from "./Accounts.jsx";
import { verify } from "./verify.mjs";
import { pair, endPairing } from "./wallet.mjs";
import { reviewPayment, sendTestPayment } from "./payment.mjs";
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
  const [user, U] = state(),
    [login, L] = state(location.pathname === "/admin"),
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
  return (
    <>
      <header>
        <div className="row brand">
          <Layers size={39} className="mark" />
          CryptoBitWallet
        </div>
        {user ? (
          <button
            onClick={async () => {
              await db.auth.signOut({ scope: "local" });
              await endPairing().catch(() => {});
            }}
          >
            Sign out
          </button>
        ) : (
          <button
            onClick={() => {
              L(!login);
              M("");
            }}
          >
            {login ? "Create account" : "Sign in"} <ArrowUpRight size={17} />
          </button>
        )}
      </header>
      <main>
        {user === undefined ? (
          "Loading…"
        ) : user ? (
          <Dashboard key={user.id} user={user} />
        ) : (
          <>
            <div className="hero">
              <section>
                <div className="row text-violet-300 text-sm">
                  <span className="size-2 bg-emerald-300 rounded-full" />{" "}
                  Ethereum · Sepolia testnet
                </div>
                <h1>
                  Your crypto,
                  <br />
                  <em>in clear view.</em>
                </h1>
                <p className="text-lg max-w-md">
                  Track your ETH balance, verify transfers and try payments on
                  Sepolia in one place.
                </p>
                <div className="row mt-7">
                  <ShieldCheck />
                  <small>You approve connections in your wallet.</small>
                </div>
              </section>
              <form onSubmit={submit}>
                <h2>{login ? "Welcome back" : "Create your account"}</h2>
                <label>
                  Email address
                  <input
                    required
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                  />
                </label>
                <label>
                  Password
                  <input
                    required
                    name="password"
                    type="password"
                    minLength={login ? 1 : 10}
                    autoComplete={login ? "current-password" : "new-password"}
                    placeholder={
                      login ? "Your password" : "At least 10 characters"
                    }
                  />
                </label>
                <button disabled={busy} className="primary">
                  {busy ? "Please wait…" : login ? "Sign in" : "Create account"}{" "}
                  →
                </button>
                {msg && <p role="status">{msg}</p>}
                <small>
                  Administrators can review your email, connected public
                  address, wallet name, transaction hashes and support requests.
                </small>
              </form>
            </div>
            <div className="tiles">
              {[
                [
                  ChartPie,
                  "Portfolio",
                  "View ETH across connected accounts, one at a time.",
                ],
                [
                  ScanSearch,
                  "Transaction lookup",
                  "Check status, recipient and amount by hash.",
                ],
                [
                  Wallet,
                  "Test payments",
                  "Review the recipient and amount before you send.",
                ],
              ].map(([I, t, d]) => (
                <section className="box" key={t}>
                  <I size={29} />
                  <h3>{t}</h3>
                  <p>{d}</p>
                </section>
              ))}
            </div>
          </>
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
      admin && location.pathname === "/admin" ? "Admin" : "Portfolio",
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
      let r = await db.rpc("admin_accounts_v2");
      if (r.error?.code === "PGRST202") r = await db.rpc("admin_accounts");
      if (token !== request.current) return;
      if (r.error) F(r.error.message);
      else A(r.data);
    }
  }
  effect(() => {
    refresh();
  }, [tab]);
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
  async function connect(p, name) {
    if (!p) p = await pair(projectId);
    const provider = new BrowserProvider(p);
    const [address] = await provider.send("eth_requestAccounts", []);
    const id = Number((await provider.getNetwork()).chainId);
    if (![1, 11155111].includes(id))
      throw Error("Select Ethereum or Sepolia in your wallet and reconnect.");
    const network = id === 1 ? "Ethereum" : "Sepolia";
    const balance = formatEther(await provider.getBalance(address));
    W({ address, network, balance, p, provider, name });
    await record("Connection", address + " · " + name, network);
  }
  effect(() => {
    if (!wallet) return;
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
  const providers = [...discovered.values()];
  if (!providers.length && window.ethereum)
    providers.push({
      info: { name: "Browser wallet" },
      provider: window.ethereum,
    });

  return (
    <div className="grid gap-6 py-10">
      <small>{user.email}</small>
      <nav>
        {[
          "Portfolio",
          "Verify",
          "Pay",
          "Support",
          ...(admin ? ["Admin"] : []),
        ].map((t) => (
          <button
            key={t}
            disabled={busy}
            className={tab === t ? "active" : ""}
            onClick={() => {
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
      {tab === "Portfolio" && (
        <section className="box">
          <h2>Wallet overview</h2>
          {wallet ? (
            <>
              <small>
                {wallet.network} · {wallet.name}
              </small>
              <h2>{wallet.balance} ETH</h2>
              <p>{wallet.address}</p>
              <div className="row">
                <button
                  disabled={busy}
                  onClick={() => run(() => connect(wallet.p, wallet.name))}
                >
                  Refresh balance
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      W(null);
                      if (wallet.p.isWalletConnect) await endPairing();
                    })
                  }
                >
                  Disconnect from page
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                Choose a wallet to share your public address. Your address,
                network and provider will appear in admin activity.
              </p>
              <div className="row">
                {providers.map(({ provider, info }, i) => (
                  <button
                    disabled={busy}
                    className="primary"
                    key={i}
                    onClick={() => run(() => connect(provider, info.name))}
                  >
                    <Wallet />
                    {info.name}
                  </button>
                ))}
                {projectId && (
                  <button
                    disabled={busy}
                    onClick={() => run(() => connect(null, "WalletConnect"))}
                  >
                    WalletConnect · QR or mobile app
                  </button>
                )}
              </div>
              {projectId && (
                <small>
                  On mobile, choose your wallet app and return here after
                  approval. On desktop, scan the QR code with your wallet.
                </small>
              )}
              {!providers.length && !projectId && (
                <p>
                  Open this page in your wallet’s browser or install an Ethereum
                  wallet extension and reload.
                </p>
              )}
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
          {wallet?.network !== "Sepolia" ? (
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
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.target;
            run(async () => {
              if (await record("Support", f.note.value.trim())) {
                M("Request sent to the administrator.");
                f.reset();
              }
            });
          }}
        >
          <h2>Contact support</h2>
          <label>
            Describe your issue. Leave out passwords, keys and recovery phrases.
            <textarea required name="note" maxLength={500} />
          </label>
          <button disabled={busy}>Send request</button>
        </form>
      )}
      {busy && <p>Working… Check your wallet for any approval request.</p>}
      {msg && (
        <p className="break-all" role="status">
          {msg}
        </p>
      )}
      {admin && tab === "Admin" && (
        <Accounts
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
