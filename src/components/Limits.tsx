import { Rise } from "./motion.tsx";

export function Limits() {
  return (
    <section id="limits" className="limits">
      <Rise className="wrap">
        <h2>Before you use it</h2>
        <dl>
          <div><dt>Start small</dt><dd>We have rehearsed sending, but never with real money. Try 3 USDT first</dd></div>
          <div><dt>Your money passes through Hinkal</dt><dd>Its Ethereum pool was exploited in July 2026. Read <a href="https://hinkal.io/july-2026-incident">their report</a></dd></div>
          <div><dt>If a payment gets stuck</dt><dd>The app asks Hinkal to send it back to your wallet. <a href="docs.html#stuck">How that works</a></dd></div>
        </dl>
      </Rise>
    </section>
  );
}
