import React, { useEffect, useState } from "react";
import { formatEther, isHexString } from "ethers";
import { holdings, summarize } from "./market.mjs";
import { ArrowUpRight, TrendingUp } from "lucide-react";
import "./dashboard.css";
const usd = (n) =>
  n == null
    ? "—"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const short = (s) => s.slice(0, 8) + "…" + s.slice(-6);
const explorer = (network) =>
  "https://" + (network === "Sepolia" ? "sepolia." : "") + "etherscan.io";
export function Portfolio({ wallet }) {
  const [data, set] = useState({ balances: [wallet.balance], points: [] });
  const [tick, refresh] = useState(0);
  useEffect(() => {
    let active = true,
      loading = false;
    async function load() {
      if (loading) return;
      loading = true;
      const [b, p] = await Promise.allSettled([
        holdings(wallet.address),
        fetch("https://api.coinbase.com/v2/exchange-rates?currency=USD", {
          signal: AbortSignal.timeout(10000),
          cache: "no-store",
        }).then((r) => r.json()),
      ]);
      loading = false;
      if (!active) return;
      const balances = b.value || [],
        rates = p.value?.data?.rates;
      const { partial, total } = summarize(balances, rates);
      const time = new Date();
      set((prev) => ({
        balances,
        rates,
        time,
        points: partial
          ? prev.points
          : [...prev.points, { time, total }].slice(-60),
      }));
    }
    load();
    const timer = setInterval(load, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [wallet, tick]);
  const { rows, total, partial } = summarize(data.balances, data.rates);
  let angle = 0;
  const segments = rows.map((r) => {
    const start = angle;
    angle += total ? (360 * (r.value || 0)) / total : 0;
    return r.color + " " + start + "deg " + angle + "deg";
  });
  const values = data.points.map((p) => p.total),
    min = Math.min(...values),
    max = Math.max(...values);
  return (
    <section className="box market">
      <div className="marketHead">
        <div>
          <small>
            Ethereum ·{" "}
            {partial ? "Available USD values" : "Total estimated value"}
          </small>
          <h2 className="total">
            {rows.some((r) => r.value !== null) ? usd(total) : "—"}
          </h2>
          <small>
            {data.time
              ? "Checked " +
                data.time.toLocaleTimeString() +
                " · Refreshes every minute"
              : "Loading assets…"}
          </small>
          {partial && data.time && (
            <p>
              Incomplete data. Missing assets are excluded.{" "}
              <button onClick={() => refresh(tick + 1)}>Retry</button>
            </p>
          )}
        </div>
        <div
          className="ring"
          role="img"
          aria-label="USD allocation by asset"
          style={{
            background: total
              ? "conic-gradient(" + segments.join(",") + ")"
              : "#34344a",
          }}
        >
          <span>{rows.filter((r) => Number(r.amount) > 0).length} held</span>
        </div>
      </div>
      <div className="trend">
        <div className="row">
          <TrendingUp size={17} />
          Session value
        </div>
        {values.length < 2 ? (
          <small>
            Trend begins after two complete snapshots. Keep this view open.
          </small>
        ) : (
          <>
            <svg
              role="img"
              aria-label={
                "Session value from " +
                usd(values[0]) +
                " to " +
                usd(values.at(-1))
              }
              viewBox="0 0 600 90"
              preserveAspectRatio="none"
            >
              <polyline
                fill="none"
                stroke="#66e4ce"
                strokeWidth="3"
                vectorEffect="non-scaling-stroke"
                points={values
                  .map((n, i) =>
                    [
                      (i * 600) / (values.length - 1),
                      max === min ? 45 : 84 - (78 * (n - min)) / (max - min),
                    ].join(","),
                  )
                  .join(" ")}
              />
            </svg>
            <small>
              {data.points[0].time.toLocaleTimeString()} –{" "}
              {data.points.at(-1).time.toLocaleTimeString()} · Low {usd(min)} ·
              High {usd(max)}
            </small>
          </>
        )}
      </div>
      {rows.map((r) => (
        <div className="asset" key={r.symbol}>
          <strong>
            <i style={{ background: r.color }} />
            {r.symbol}
          </strong>
          <div>
            {r.amount ?? "—"}
            <small>{usd(r.price)} per unit</small>
          </div>
          <div>
            {usd(r.value)}
            <small>
              {total && r.value !== null
                ? ((100 * r.value) / total).toFixed(1) + "%"
                : "—"}
            </small>
          </div>
        </div>
      ))}
      <small>
        Indicative USD rates from Coinbase. Includes only these four assets.
        PublicNode receives the public address for balance queries.
      </small>
    </section>
  );
}
export function History({ wallet, events, db }) {
  const [list, set] = useState(null);
  const [status, S] = useState("");
  useEffect(() => {
    if (!wallet) return;
    const c = new AbortController();
    S("Loading recent transactions…");
    db.auth
      .getSession()
      .then(({ data }) =>
        fetch(
          "/api/history?address=" +
            wallet.address +
            "&chain=" +
            (wallet.network === "Ethereum" ? 1 : 11155111),
          {
            signal: c.signal,
            headers: { Authorization: "Bearer " + data.session.access_token },
          },
        ),
      )
      .then((r) => r.json())
      .then((rows) => {
        if (!Array.isArray(rows)) throw Error();
        set(
          rows.filter((r) => isHexString(r.hash, 32) && /^\d+$/.test(r.value)),
        );
        S(rows.length ? "" : "No recent transactions.");
      })
      .catch(() => {
        if (!c.signal.aborted)
          S("On-chain feed unavailable. Open the explorer for full history.");
      });
    return () => c.abort();
  }, [wallet]);
  return (
    <section className="box">
      <h2>Transaction history</h2>
      {wallet ? (
        <>
          <a
            target="_blank"
            rel="noreferrer"
            href={explorer(wallet.network) + "/address/" + wallet.address}
          >
            Full {wallet.network} history ↗
          </a>
          <small>Latest 20 standard transactions · {status}</small>
          {list?.map((tx) => (
            <div key={tx.hash} className="entry">
              <strong>
                {tx.from?.toLowerCase() === wallet.address.toLowerCase()
                  ? "Sent"
                  : "Received"}{" "}
                · {formatEther(tx.value)} ETH ·{" "}
                {tx.isError === "1" ? "Failed" : "Success"}
              </strong>
              <small>{new Date(tx.timeStamp * 1000).toLocaleString()}</small>
              <a
                href={explorer(wallet.network) + "/tx/" + tx.hash}
                target="_blank"
                rel="noreferrer"
              >
                {short(tx.hash)} ↗
              </a>
            </div>
          ))}
        </>
      ) : (
        <p>Choose an address in Portfolio for on-chain history.</p>
      )}
      <h3>Account lookups & payment submissions</h3>
      <small>
        Across all wallets · latest 100 activity records. Check the explorer for
        final status.
      </small>
      {events
        .filter(
          (e) =>
            ["Payment", "Lookup"].includes(e.kind) && isHexString(e.detail, 32),
        )
        .map((e) => (
          <a
            className="row entry"
            key={e.id}
            target="_blank"
            rel="noreferrer"
            href={explorer(e.network) + "/tx/" + e.detail}
          >
            {e.network} · {e.kind} · {short(e.detail)}{" "}
            <ArrowUpRight size={16} />
            <small>{new Date(e.created_at).toLocaleString()}</small>
          </a>
        ))}
    </section>
  );
}
