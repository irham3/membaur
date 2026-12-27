import { MotionConfig } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Account } from "./components/Account.tsx";
import type { Source } from "./components/Arrival.tsx";
import { Mark } from "./components/Mark.tsx";
import { Plan, type Row } from "./components/Plan.tsx";
import type { Mode } from "./components/Share.tsx";
import { report, split, trafficPer } from "./lib/analyze.ts";
import { loadDraft, saveDraft, type Form as DraftForm } from "./lib/draft.ts";
import { readPlan, type Plan as PlanData } from "./lib/plan.ts";
import type { Token } from "./lib/sqd.ts";
import { flowsOf, useFlows } from "./useFlows.ts";
import { useWallet } from "./useWallet.ts";

const ASK = "#ask";

/** Once read, a plan leaves the address bar, which would go on naming amounts that are no longer on screen. */
const dropLink = () => history.replaceState(null, "", location.pathname);

const row = (amount: string, address = ""): Row => ({ id: crypto.randomUUID(), address, amount });
const rowsOf = (plan: PlanData) => plan.payments.map(({ address, amount }) => row(String(amount), address));
const addressesOf = (plan: PlanData) => [...new Set(plan.payments.map(({ address }) => address).filter(Boolean))];

type Form = { rows: Row[]; windowSeconds: number };
type Forms = Record<Mode, Form>;

const empty = (): Form => ({ rows: [row("")], windowSeconds: 0 });
const formOf = (plan: PlanData): Form => ({ rows: rowsOf(plan), windowSeconds: plan.windowSeconds });
const kept = ({ rows, windowSeconds }: DraftForm): Form => ({ rows: rows.map(({ amount, address }) => row(amount, address)), windowSeconds });
const plain = ({ rows, windowSeconds }: Form): DraftForm => ({ rows: rows.map(({ address, amount }) => ({ address, amount })), windowSeconds });
const union = (all: string[], more: string[]) => [...new Set([...all, ...more])];

/** What the app starts with: the link that was opened, and what this tab last held. */
function firstView() {
  const arrived = readPlan(location.hash), draft = loadDraft(), linked = draft?.linked ?? [];
  const forms: Forms = { pay: draft ? kept(draft.forms.pay) : empty(), ask: draft ? kept(draft.forms.ask) : empty() };
  if (arrived === "damaged") return { mode: "pay" as Mode, token: "USDT" as Token, forms: { ...forms, pay: empty() }, linked, source: "damaged" as Source };
  if (arrived) return { mode: "pay" as Mode, token: arrived.token, forms: { ...forms, pay: formOf(arrived) }, linked: union(linked, addressesOf(arrived)), source: "link" as Source };
  return { mode: location.hash === ASK ? "ask" as Mode : draft?.mode ?? "pay", token: draft?.token ?? "USDT", forms, linked, source: draft?.source ?? null };
}

export function App() {
  const { pool, freshness, error } = useFlows();
  const [first] = useState(firstView);
  const [token, setToken] = useState<Token>(first.token);
  const [mode, setMode] = useState<Mode>(first.mode);
  const [forms, setForms] = useState<Forms>(first.forms);
  const [source, setSource] = useState<Source | null>(first.source);
  // Addresses nobody typed here. Each needs the payer's tick before a wallet can open.
  const [linked, setLinked] = useState<string[]>(first.linked);
  const [checked, setChecked] = useState<string[]>([]);
  const wallet = useWallet(token);

  const { rows, windowSeconds } = forms[mode];
  const setRows = (change: (all: Row[]) => Row[]) => setForms((all) => ({ ...all, [mode]: { ...all[mode], rows: change(all[mode].rows) } }));
  const setWindowSeconds = (seconds: number) => setForms((all) => ({ ...all, [mode]: { ...all[mode], windowSeconds: seconds } }));

  useEffect(() => {
    saveDraft({ mode, token, forms: { pay: plain(forms.pay), ask: plain(forms.ask) }, linked, source });
  }, [mode, token, forms, linked, source]);

  const flows = useMemo(() => flowsOf(pool, token), [pool, token]);
  const payments = useMemo(() => rows.map((r) => ({ address: r.address.trim(), amount: Number(r.amount) })).filter((r) => r.amount > 0), [rows]);
  const result = useMemo(() => report(flows, token, payments.map((payment) => payment.amount)), [flows, token, payments]);
  const span = pool ? pool.toTime - pool.fromTime : 0;

  const open = useCallback((plan: PlanData | "damaged", from: Source) => {
    setSource(plan === "damaged" ? "damaged" : from);
    setChecked([]);
    setMode("pay");
    scrollTo(0, 0);
    // The page says nothing was filled in, so nothing older may stand there either.
    setForms((all) => ({ ...all, pay: plan === "damaged" ? empty() : formOf(plan) }));
    if (plan === "damaged") return;
    setToken(plan.token);
    // Added, never replaced: an address that came from a link needs the tick wherever it shows up again.
    setLinked((all) => union(all, addressesOf(plan)));
  }, []);
  const show = useCallback((next: Mode) => {
    setSource((from) => (from === "damaged" ? null : from));
    setMode(next);
  }, []);
  useEffect(() => {
    if (readPlan(location.hash)) dropLink();
  }, []);
  useEffect(() => {
    const follow = () => {
      const plan = readPlan(location.hash);
      if (plan) {
        dropLink();
        open(plan, "link");
      }
      else if (location.hash === ASK) show("ask");
    };
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, [open, show]);

  const changeMode = (next: Mode) => {
    // A reload keeps the view, and does not bring back a link that was left behind.
    history.replaceState(null, "", next === "ask" ? ASK : location.pathname);
    show(next);
  };
  const update = (id: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const breakUp = (target: Row) =>
    setRows((all) => all.flatMap((r) => (r.id === target.id ? split(flows, token, Number(r.amount)).map((a) => row(String(a), r.address)) : r)));
  const trial = (amount: string) => {
    setWindowSeconds(0);
    setRows((all) => [{ ...(all[0] ?? row(amount)), amount }]);
  };

  return (
    <MotionConfig reducedMotion="user">
      <header className="top tool">
        <a href="./" className="brand"><Mark />Membaur</a>
        <nav aria-label="Main"><a href="docs.html">Docs</a></nav>
        {wallet.address && <Account address={wallet.address} onChain={wallet.onChain} funds={wallet.funds} token={token} onDisconnect={wallet.disconnect} />}
      </header>
      <main>
        <Plan
          flows={flows} until={pool?.toTime ?? 0} freshness={freshness} token={token} rows={rows} payments={payments} result={result} windowSeconds={windowSeconds} known={pool !== null} error={error}
          mode={mode} source={source} linked={linked} checked={checked} wallet={wallet} onMode={changeMode} onOpenSaved={(plan) => open(plan, "saved")}
          onCheck={(address, on) => setChecked((all) => (on ? [...all, address] : all.filter((other) => other !== address)))}
          traffic={trafficPer(flows, token, windowSeconds, span)}
          onToken={setToken} onWindow={setWindowSeconds} onRow={update} onSplit={breakUp}
          onRemove={(id) => setRows((all) => all.filter((r) => r.id !== id))} onAdd={() => setRows((all) => [...all, row("")])} onTrial={trial}
        />
      </main>
    </MotionConfig>
  );
}
