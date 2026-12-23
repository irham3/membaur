import { AnimatePresence, motion } from "motion/react";
import { lazy, Suspense, useMemo, useState } from "react";
import { Observer } from "./components/Observer.tsx";
import { MAX, MIN, Plot, tidy } from "./components/Plot.tsx";
import { Trail } from "./components/Trail.tsx";
import { matches, report, split, trafficPer, type Verdict } from "./lib/analyze.ts";
import type { Token } from "./lib/sqd.ts";
import { useFlows, type Freshness } from "./useFlows.ts";

// The wallet and signing code is only needed once someone decides to send.
const SendPanel = lazy(() => import("./components/SendPanel.tsx"));

type Row = { id: string; address: string; amount: string };

const EXAMPLES = ["137.42", "100", "10"];

const WINDOWS = [
  { seconds: 0, label: "Right away" },
  { seconds: 3600, label: "Within 1 hour" },
  { seconds: 21600, label: "Within 6 hours" },
  { seconds: 86400, label: "Within 24 hours" },
];

const VERDICT: Record<Verdict, string> = {
  alone: "No past withdrawal looks like this",
  thin: "Few look-alikes",
  covered: "Has a crowd",
};

const FRESHNESS: Record<Freshness, string> = {
  loading: "loading",
  "topping-up": "reading newer blocks",
  current: "current",
  snapshot: "saved snapshot, the archive did not answer in time",
};

const row = (amount: string, address = ""): Row => ({ id: crypto.randomUUID(), address, amount });
const date = (t: number) => new Date(t * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function App() {
  const { pool, freshness, error } = useFlows();
  const [token, setToken] = useState<Token>("USDT");
  const [rows, setRows] = useState<Row[]>(() => [row("137.42")]);
  const [windowSeconds, setWindowSeconds] = useState(0);

  const payments = useMemo(
    () => rows.map((r) => ({ address: r.address.trim(), amount: Number(r.amount) })).filter((r) => r.amount > 0),
    [rows],
  );
  const amounts = payments.map((p) => p.amount);
  const flows = pool?.flows ?? [];
  const result = report(flows, token, amounts);
  const mine = flows.filter((f) => f.token === token);
  const withdrawals = mine.filter((f) => f.dir === "out").length;
  const traced = matches(mine).size;
  const days = pool ? Math.max(1, Math.round((pool.toTime - pool.fromTime) / 86400)) : 0;
  const traffic = pool ? trafficPer(flows, token, windowSeconds, pool.toTime - pool.fromTime) : 0;

  const first = amounts[0] ?? 0;
  const lookalike = result.pieces[0]?.count ?? 0;
  const pickAmount = (amount: number) =>
    setRows((all) => all.map((r, i) => (i === 0 ? { ...r, amount: String(amount) } : r)));

  const update = (id: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const startTrial = (amount: string) => {
    setWindowSeconds(0);
    setRows((all) => [row(amount, all[0]?.address)]);
    document.getElementById("plan")?.scrollIntoView();
  };
  const breakUp = (target: Row) =>
    setRows((all) =>
      all.flatMap((r) => (r.id === target.id ? split(flows, token, Number(r.amount)).map((a) => row(String(a), r.address)) : r)),
    );

  return (
    <>
      <header className="hero">
        <div className="wrap">
        <nav aria-label="Page">
          <img className="logo" src="brand/logo-on-dark.svg" alt="Membaur" width="152" height="34" />
          <a href="#plan">Try an amount</a>
          <a href="#trail-title">How tracing works</a>
          <a href="https://github.com/irham3/membaur">Code</a>
        </nav>
          <div className="headline">
            <h1>Check your trail before you send</h1>
            <p className="lead">
              A shielded pool hides you only when other transfers look like yours.{" "}
              {pool && withdrawals > 0 && (
                <>
                  In {days} days, <strong>{traced} of {withdrawals}</strong> {token} withdrawals from Hinkal's BNB pool matched a deposit of the same size made up to a day earlier.
                </>
              )}
            </p>
          </div>
          <div className="readout" aria-live="polite">
            <motion.b key={`${first}-${lookalike}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              {pool ? lookalike : "–"}
            </motion.b>
            <span>
              past {lookalike === 1 ? "withdrawal looks" : "withdrawals look"} like {first.toLocaleString("en-US")} {token}
            </span>
          </div>
        </div>

        {error && (
          <p className="error wrap" role="alert">
            {error} <button type="button" onClick={() => location.reload()}>Try again</button>
          </p>
        )}

        <figure>
          {pool ? <Plot pool={pool} token={token} pieces={amounts} onPick={pickAmount} /> : <div className="skeleton">{error ? "No pool data" : "Loading pool history…"}</div>}
          <div className="wrap">
            <label className="slider">
              Your amount. Drag it, or tap the chart. No wallet needed.
              <input
                type="range"
                min={Math.log10(MIN)}
                max={Math.log10(MAX)}
                step="0.01"
                value={Math.log10(Math.min(MAX, Math.max(MIN, first || MIN)))}
                aria-valuetext={`${first} ${token}`}
                onChange={(e) => pickAmount(tidy(10 ** Number(e.target.value)))}
              />
            </label>
            <div className="examples" role="group" aria-label="Try an example amount">
              {EXAMPLES.map((amount) => (
                <button key={amount} type="button" aria-pressed={rows.length === 1 && rows[0]?.amount === amount} onClick={() => setRows([row(amount)])}>
                  {Number(amount).toLocaleString("en-US")}
                </button>
              ))}
            </div>
            <ul className="legend">
              <li><i className="key in" />Deposit</li>
              <li><i className="key out" />Withdrawal</li>
              <li><i className="key traced" />Withdrawal that matches an earlier deposit</li>
              <li><i className="key yours" />Your amount</li>
            </ul>
            <figcaption>
              Amount left to right on a log scale, newest at the top.
              {pool && ` Data ${date(pool.fromTime)} to ${date(pool.toTime)}, ${FRESHNESS[freshness]}.`}
            </figcaption>
          </div>
        </figure>
      </header>

      <main id="main">

      {error && (
        <p className="error" role="alert">
          {error} <button type="button" onClick={() => location.reload()}>Try again</button>
        </p>
      )}

      <section className="plan" id="plan" aria-labelledby="plan-title">
        <h2 id="plan-title">Your payment</h2>
        <div className="plan-form">
        <div className="controls">
          <label>
            Token
            <select value={token} onChange={(e) => setToken(e.target.value as Token)}>
              <option>USDT</option>
              <option>USDC</option>
            </select>
          </label>
          <label>
            Pay out
            <select value={windowSeconds} onChange={(e) => setWindowSeconds(Number(e.target.value))}>
              {WINDOWS.map((w) => (
                <option key={w.seconds} value={w.seconds}>{w.label}</option>
              ))}
            </select>
          </label>
        </div>

        <ul className="rows">
          <AnimatePresence initial={false}>
            {rows.map((r) => {
              const amount = Number(r.amount);
              const piece = result.pieces.find((p) => p.amount === amount);
              return (
                <motion.li key={r.id} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <label className="amount">
                    Amount
                    <input inputMode="decimal" value={r.amount} onChange={(e) => update(r.id, { amount: e.target.value.replace(",", ".").replace(/[^\d.]/g, "") })} />
                  </label>
                  <label className="address">
                    Recipient
                    <input value={r.address} placeholder="0x…" spellCheck={false} autoComplete="off" onChange={(e) => update(r.id, { address: e.target.value })} />
                  </label>
                  <div className="row-actions">
                    <button type="button" onClick={() => breakUp(r)} disabled={amount < 2}>Split</button>
                    <button type="button" onClick={() => setRows((all) => all.filter((o) => o.id !== r.id))} disabled={rows.length === 1}>Remove</button>
                  </div>
                  <p className={`verdict ${piece?.verdict ?? ""}`} aria-live="polite">
                    {piece ? `${VERDICT[piece.verdict]}${piece.count ? `: ${piece.count} past ${piece.count === 1 ? "withdrawal looks" : "withdrawals look"} like it` : ""}` : "Enter an amount"}
                    {piece?.equalsDeposit && <span>. Same size as your deposit</span>}
                  </p>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
        <button type="button" onClick={() => setRows((all) => [...all, row("")])}>Add payment</button>
        </div>

        {amounts.length === 0 && <p className="note">Enter an amount above to see how many past transfers look like it.</p>}
        {amounts.length > 0 && (
          <ul className="facts">
            <li>
              Your deposit of {result.total} {token} is public. Past deposits about that size: {result.depositLookalikes}.
            </li>
            {result.pieces.length > 1 && <li>The pieces still add up to the deposit. Time between them and other people's traffic are what blur that.</li>}
            <li>
              {windowSeconds === 0
                ? "Paid right away, deposit and payout sit seconds apart."
                : `In a window this long the pool usually sees about ${traffic < 1 ? "less than one" : Math.round(traffic)} other ${token} transfers.`}
            </li>
          </ul>
        )}
      </section>


      <Observer token={token} amount={first} lookalikes={lookalike} />

      <Suspense>
        <SendPanel token={token} rows={payments} windowSeconds={windowSeconds} onTrial={startTrial} />
      </Suspense>

      <Trail />

      <section className="limits" aria-labelledby="limits-title">
        <h2 id="limits-title">What stays private, and what does not</h2>
        <dl>
          <dt>Hidden on chain</dt>
          <dd>Which recipient your wallet paid, once enough other transfers look like yours. Recipients are paid by the pool, not by you.</dd>
          <dt>Public</dt>
          <dd>Your wallet and deposit amount, every recipient and payout amount, and the time of each.</dd>
          <dt>Who still sees the order</dt>
          <dd>Hinkal's enclave and relayer see recipients and amounts. Hinkal screens depositing wallets.</dd>
          <dt>What the counts cannot tell you</dt>
          <dd>They compare amounts in USDT and USDC only, over a limited window. They do not measure anonymity. A count of zero is a warning, a high count is not a guarantee.</dd>
          <dt>If an order fails</dt>
          <dd>
            Use "Check for stuck funds" with the same wallet. It returns them through <a href="https://hinkal.io/docs/hinkal-api-api-reference-recover-stuck-balance">Hinkal's stuck balance recovery</a>. We have not needed it yet, so it is untested.
          </dd>
        </dl>
      </section>
      </main>
    </>
  );
}
