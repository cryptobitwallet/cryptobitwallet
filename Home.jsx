import React, { useEffect, useState, useRef } from "react";
import {
  Layers,
  ArrowRight,
  ArrowUpRight,
  ShieldCheck,
  ScanSearch,
  ChartPie,
  Send,
  ChevronDown,
  X,
  Eye,
  EyeOff,
} from "lucide-react";
import { assets } from "./market.mjs";
import "./home.css";

const ranges = {
  "1D": [
    16, 22, 18, 35, 29, 33, 31, 50, 43, 60, 51, 48, 53, 46, 61, 76, 67, 74, 81,
    69, 73, 83, 79, 94,
  ],
  "1W": [
    25, 20, 28, 19, 16, 23, 21, 34, 32, 41, 39, 51, 42, 59, 64, 58, 60, 73, 68,
    84, 76, 82, 70, 77, 73, 88, 85, 95,
  ],
  "1M": [
    11, 22, 18, 19, 31, 25, 30, 22, 24, 39, 36, 41, 55, 52, 60, 51, 46, 49, 38,
    40, 52, 48, 54, 72, 69, 80, 76, 86, 74, 78, 69, 71, 82, 86, 81, 95,
  ],
};
function Preview() {
  const [period, set] = useState("1M");
  const data = ranges[period],
    gain = { "1D": 124.73, "1W": 632.4, "1M": 2186.54 }[period];
  const points = data.map((v, i) => [
    6 + (i * 488) / (data.length - 1),
    154 - v * 1.42,
  ]);
  const line = "M" + points.map((p) => p.join(",")).join(" L");
  const end = points.at(-1);
  return (
    <section className="sample" aria-label="Illustrative portfolio">
      <div className="spread">
        <span className="caption">Portfolio value</span>
        <span className="example">Sample data</span>
      </div>
      <strong className="figure">$24,860.42</strong>
      <div className="spread">
        <span className="gain">
          <ArrowUpRight size={16} />+
          {gain.toLocaleString("en-US", { style: "currency", currency: "USD" })}{" "}
          ({((100 * gain) / (24860.42 - gain)).toFixed(2)}%)
        </span>
        <div className="ranges">
          {Object.keys(ranges).map((p) => (
            <button key={p} aria-pressed={p === period} onClick={() => set(p)}>
              {p}
            </button>
          ))}
        </div>
      </div>
      <svg
        className="plot"
        viewBox="0 0 500 160"
        preserveAspectRatio="none"
        role="img"
        aria-label={"Sample value trend for " + period}
      >
        <defs>
          <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#a684ff" stopOpacity=".39" />
            <stop offset="1" stopColor="#8462ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[24, 66, 108, 150].map((y) => (
          <path
            key={y}
            d={"M0 " + y + "H500"}
            stroke="#ffffff19"
            strokeDasharray="4 6"
          />
        ))}
        <path d={line + " V160 H6 Z"} fill="url(#area)" />
        <path
          d={line}
          fill="none"
          stroke="#b29aff"
          strokeWidth="3"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <circle cx={end[0]} cy={end[1]} r="11" fill="#ad89ff44" />
        <circle
          cx={end[0]}
          cy={end[1]}
          r="5"
          fill="#c8b4ff"
          stroke="white"
          strokeWidth="2"
        />
      </svg>
      <div className="spread">
        <span className="caption">Allocation</span>
        <small>4 assets</small>
      </div>
      <div className="allocation">
        {assets.map(([name, color], i) => (
          <span
            key={name}
            style={{ background: color, flex: [54, 21, 15, 10][i] }}
          />
        ))}
      </div>
      <div className="legend">
        {assets.map(([name, color], i) => (
          <span key={name}>
            <i style={{ background: color }} />
            {name} {[54, 21, 15, 10][i]}%
          </span>
        ))}
      </div>
    </section>
  );
}
const names = ["Ethereum", "Tether", "USD Coin", "Wrapped Bitcoin"];
function Markets() {
  const [feed, set] = useState(null);
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const res = await fetch(
          "https://api.coinbase.com/v2/exchange-rates?currency=USD",
          { cache: "no-store", signal: AbortSignal.timeout(9000) },
        );
        if (!res.ok) throw Error();
        const { data } = await res.json();
        if (live) set(data.rates);
      } catch {
        if (live) set(false);
      }
    }
    load();
    const id = setInterval(load, 60000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, []);
  return (
    <section
      className="quotes"
      aria-label="Supported Ethereum assets and Coinbase USD rates"
    >
      {assets.map(([symbol, color], i) => (
        <div className="coin" key={symbol}>
          <span style={{ background: color }}>
            {i === 0 ? (
              <svg
                viewBox="0 0 24 32"
                width="20"
                height="26"
                aria-hidden="true"
              >
                <path
                  fill="white"
                  d="M12 1 2 17l10 6 10-6zM2 19l10 12 10-12-10 6z"
                />
                <path fill="#5140ae" d="M12 1v22l10-6zm0 24v6l10-12z" />
              </svg>
            ) : (
              ["", "₮", "$", "₿"][i]
            )}
          </span>
          <div>
            <b>{symbol}</b> <small>{names[i]}</small>
            <div>
              {feed?.[symbol] > 0
                ? (1 / Number(feed[symbol])).toLocaleString("en-US", {
                    style: "currency",
                    currency: "USD",
                    minimumFractionDigits: i === 1 || i === 2 ? 4 : 2,
                  })
                : feed === null
                  ? "Loading…"
                  : "Price unavailable"}
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}
const faq = [
  [
    "Can I track a wallet without connecting it?",
    "Yes. After signing in, choose Public address from the wallet menu. Enter an Ethereum address to view balances in read-only mode. This view cannot sign or send payments.",
  ],
  [
    "Which assets can I track?",
    "The Ethereum portfolio shows ETH, USDT, USDC and WBTC. Estimated dollar values use Coinbase exchange rates, refreshed every minute while the portfolio is open.",
  ],
  [
    "What can the website see?",
    "Administrators can review your email, connected address, wallet provider, network, transaction hashes and support messages. Public balance queries use PublicNode. Opening wallet history sends the address to the history service.",
  ],
  [
    "Can I send real funds?",
    "The payment tool only sends test ETH on Sepolia. You review the recipient, amount and fee in your own wallet before approval. Never share recovery words or private keys.",
  ],
];
export default function Home({ login, change, submit, busy, msg }) {
  const ref = useRef(null);
  const [show, toggle] = useState(false);
  function open(mode) {
    change(mode);
    toggle(false);
    ref.current.showModal();
  }
  useEffect(() => {
    if (["/admin", "/staff"].includes(location.pathname))
      ref.current.showModal();
  }, []);
  return (
    <div className="landing" id="top">
      <header>
        <a className="brand row" href="#top">
          <Layers size={37} className="mark" />
          CryptoBitWallet
        </a>
        <nav aria-label="Homepage">
          <a href="#markets">Markets</a>
          <a href="#features">Features</a>
          <a href="#questions">FAQ</a>
        </nav>
        <div className="row">
          <button className="plain" onClick={() => open(true)}>
            Sign in
          </button>
          <button className="primary topcta" onClick={() => open(false)}>
            Get started <ArrowUpRight size={16} />
          </button>
        </div>
      </header>
      <main>
        <div className="intro">
          <div>
            <div className="eyebrow">
              <span />
              Ethereum portfolio tracker
            </div>
            <h1>
              Your crypto,
              <br />
              <em>in clear view.</em>
            </h1>
            <p>
              Track your holdings in dollars, check transactions and explore
              wallet activity across Ethereum.
            </p>
            <div className="actions">
              <button className="primary" onClick={() => open(false)}>
                Create account <ArrowRight size={18} />
              </button>
              <a href="#features">
                Explore features <ChevronDown size={16} />
              </a>
            </div>
            <small className="assurance">
              <ShieldCheck size={17} />
              Your keys stay in your wallet.
            </small>
          </div>
          <Preview />
        </div>
        <div id="markets">
          <Markets />
          <small className="source">
            USD estimates from Coinbase · Updates every minute
          </small>
        </div>
        <section id="features">
          <div className="eyebrow">Portfolio tools</div>
          <h2>Follow your assets from balance to transfer.</h2>
          <div className="tools">
            {[
              [
                ChartPie,
                "Portfolio breakdown",
                "See how much each token contributes to your portfolio and watch the total change during your session.",
              ],
              [
                ScanSearch,
                "Transaction lookup",
                "Paste a transaction hash to check the recipient, amount, status and confirmations on Ethereum or Sepolia.",
              ],
              [
                Send,
                "Practice payments",
                "Try a transfer with Sepolia test ETH. Review the details and approve it in your wallet.",
              ],
            ].map(([Icon, title, text]) => (
              <article key={title}>
                <Icon size={25} />
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="questions">
          <div>
            <div className="eyebrow">FAQ</div>
            <h2>Common questions</h2>
          </div>
          <div>
            {faq.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <ChevronDown size={18} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer>
        <span>© CryptoBitWallet</span>
        <a href="#top">Back to top ↑</a>
      </footer>
      <dialog
        ref={ref}
        onClose={(e) => {
          e.currentTarget.querySelector("form").reset();
          toggle(false);
        }}
        aria-labelledby="accessTitle"
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
      >
        <form onSubmit={submit}>
          <div className="spread">
            <Layers size={39} className="mark" />
            <button
              type="button"
              aria-label="Close"
              onClick={() => ref.current.close()}
            >
              <X size={18} />
            </button>
          </div>
          <h2 id="accessTitle">
            {login
              ? location.pathname === "/staff"
                ? "Staff sign-in"
                : "Welcome back"
              : "Create your account"}
          </h2>
          <label>
            Email address
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <span className="password">
              <input
                name="password"
                key={login ? "login" : "register"}
                type={show ? "text" : "password"}
                minLength={login ? 1 : 10}
                required
                autoComplete={login ? "current-password" : "new-password"}
                placeholder={login ? "Your password" : "At least 10 characters"}
              />
              <button
                type="button"
                aria-label={show ? "Hide password" : "Show password"}
                onClick={() => toggle(!show)}
              >
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
          </label>
          {msg && <p role="status">{msg}</p>}
          <button className="primary" disabled={busy}>
            {busy ? "Please wait…" : login ? "Sign in" : "Create account"}
            <ArrowRight size={17} />
          </button>
          {location.pathname === "/staff" ? (
            <small>
              Use your invited staff account. Contact the administrator if you
              need access.
            </small>
          ) : (
            <button
              type="button"
              className="plain"
              disabled={busy}
              onClick={() => {
                toggle(false);
                change(!login);
              }}
            >
              {login
                ? "New here? Create account"
                : "Already registered? Sign in"}
            </button>
          )}
          <small>
            Administrators can review your email, connected public address,
            wallet name, transaction hashes and support requests. Assigned staff
            can see your email and support conversation.
          </small>
        </form>
      </dialog>
    </div>
  );
}
