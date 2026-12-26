import { Rise } from "./motion.tsx";

export function Limits() {
  return (
    <section id="limits" className="limits">
      <Rise className="wrap">
        <h2>Before you use it</h2>
        <dl>
          <div><dt>Checking works today</dt><dd>It runs on real pool data and needs no wallet</dd></div>
          <div><dt>Sending has not run with real money yet</dt><dd>The flow is built and rehearsed with a stand-in wallet and API, so start small</dd></div>
          <div><dt>A count is not a guarantee</dt><dd>It compares amounts in USDT and USDC over a limited time. It does not measure anonymity</dd></div>
          <div>
            <dt>If an order fails</dt>
            <dd>"Check for stuck funds" returns them to the same wallet through <a href="https://hinkal.io/docs/hinkal-api-api-reference-recover-stuck-balance">Hinkal's stuck balance recovery</a>. We have not needed it yet, so it is untested</dd>
          </div>
          <div><dt>Hinkal's Ethereum pool was exploited in July 2026</dt><dd>Read <a href="https://hinkal.io/july-2026-incident">their report</a> and keep amounts small</dd></div>
        </dl>
      </Rise>
    </section>
  );
}
