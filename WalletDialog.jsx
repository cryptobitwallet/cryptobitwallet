import React, { useRef, useState } from "react";
import {
  QrCode,
  Smartphone,
  Puzzle,
  Eye,
  LifeBuoy,
  ArrowLeft,
  ChevronRight,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import { publicAddress } from "./watch.mjs";
import "./chooser.css";

const choices = [
  [QrCode, "WalletConnect QR", "Scan with a wallet on another device."],
  [Smartphone, "Mobile wallet", "Choose a wallet app on this phone."],
  [Puzzle, "Browser extension", "Use a wallet installed in this browser."],
  [Eye, "Public address", "Track an ETH balance in read-only mode."],
  [LifeBuoy, "Wallet recovery help", "Find instructions for your wallet app."],
];
export default function WalletDialog({
  providers,
  enabled,
  busy,
  connect,
  watch,
}) {
  const dialog = useRef(null);
  const [page, setPage] = useState(-1);
  const [error, setError] = useState("");
  function go(index) {
    setError("");
    setPage(index);
  }
  function choose(provider, name) {
    dialog.current.close();
    connect(provider, name);
  }
  const relay = () => choose(null, "WalletConnect");
  const installed = providers.map(({ provider, info }, i) => (
    <button key={info.uuid || i} onClick={() => choose(provider, info.name)}>
      <Wallet />
      {info.name}
    </button>
  ));
  return (
    <>
      <button
        className="primary"
        disabled={busy}
        onClick={() => {
          go(-1);
          dialog.current.showModal();
        }}
      >
        <Wallet size={19} />
        Connect wallet
      </button>
      <dialog
        ref={dialog}
        className="chooser"
        aria-labelledby="wallet-title"
        onClose={() => go(-1)}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="chooser-body">
          <div className="chooser-head">
            {page >= 0 ? (
              <button
                aria-label="Back to wallet options"
                onClick={() => go(-1)}
              >
                <ArrowLeft size={19} />
              </button>
            ) : (
              <Wallet className="mark" size={40} />
            )}
            <h2 id="wallet-title">
              {page < 0 ? "Connect wallet" : choices[page][1]}
            </h2>
            <button aria-label="Close" onClick={() => dialog.current.close()}>
              <X size={19} />
            </button>
          </div>
          {page === -1 &&
            choices.map(([Icon, title, desc], i) => (
              <button
                className="choice"
                key={title}
                onClick={() => (i === 0 && enabled ? relay() : go(i))}
              >
                <Icon size={23} />
                <span>
                  {title}
                  <small>{desc}</small>
                </span>
                <ChevronRight size={17} />
              </button>
            ))}
          {page === 0 && (
            <p>
              QR pairing is unavailable. Try a browser wallet or a read-only
              address.
            </p>
          )}
          {page === 1 && (
            <>
              <p>
                On your phone, choose your wallet, approve the connection, then
                return here.
              </p>
              {enabled && (
                <button className="primary" onClick={relay}>
                  Choose app with WalletConnect
                </button>
              )}
              <small>
                Already using a wallet’s built-in browser? Choose a detected
                wallet below. Otherwise open {location.origin} inside your
                wallet browser.
              </small>
              {installed}
            </>
          )}
          {page === 2 &&
            (providers.length ? (
              installed
            ) : (
              <>
                <p>
                  No browser wallet detected. Unlock your extension and allow
                  access to this site.
                </p>
                <button
                  onClick={() =>
                    window.dispatchEvent(new Event("eip6963:requestProvider"))
                  }
                >
                  Check again
                </button>
              </>
            ))}
          {page === 3 && (
            <form
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault();
                const fields = e.currentTarget.elements;
                try {
                  const address = publicAddress(fields.address.value);
                  dialog.current.close();
                  watch(address, fields.network.value);
                } catch (err) {
                  setError(err.message);
                }
              }}
            >
              <label>
                Network
                <select name="network">
                  <option>Ethereum</option>
                  <option>Sepolia</option>
                </select>
              </label>
              <label>
                Public Ethereum address
                <input
                  name="address"
                  required
                  placeholder="0x…"
                  spellCheck={false}
                  onChange={() => setError("")}
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <small>
                Only a public address is sent to PublicNode to read the balance.
                This view cannot sign or pay and creates no admin connection
                record.
              </small>
              <button className="primary">View balance</button>
            </form>
          )}
          {page === 4 && (
            <>
              <p>
                Open your wallet’s official app and choose its restore option.
                Once you have access again, return here to connect.
              </p>
              <a
                target="_blank"
                rel="noopener noreferrer"
                href="https://support.metamask.io/configure/wallet/using-the-same-metamask-wallet-on-multiple-devices"
              >
                MetaMask recovery guide ↗
              </a>
              <a
                target="_blank"
                rel="noopener noreferrer"
                href="https://support.trustwallet.com/"
              >
                Trust Wallet support ↗
              </a>
              <small>
                For other wallets, use the help section inside the app. Never
                send recovery words to support.
              </small>
            </>
          )}
          <div className="chooser-foot">
            <ShieldCheck size={19} />
            <small>Never enter a recovery phrase or private key here.</small>
          </div>
        </div>
      </dialog>
    </>
  );
}
