import { useMemo, useState, type ReactNode } from "react";
import { parseUnits } from "viem";
import { money } from "../lib/format.ts";
import { CHAIN_ID, checkOrder, CONTRACTS, DECIMALS } from "../lib/hinkal.ts";
import { Swap } from "./motion.tsx";

const ASKED = 137.42;
const PAYMENTS = [{ address: "0x1111111111111111111111111111111111111111", amount: ASKED }] as const;
const POOL = CONTRACTS[0] ?? "0x";
const STRANGER = "0x9F3a0000000000000000000000000000000041Bc";
const FEE = "0.48";

type Reply = { to: string; amountIn: string; chainId: number };
const GOOD: Reply = { to: POOL, amountIn: "137.9", chainId: CHAIN_ID };
const CASES: { label: string; change?: Partial<Reply> }[] = [
  { label: "As it should be" },
  { label: "The deposit goes to an unknown contract", change: { to: STRANGER } },
  { label: "The deposit is larger than you asked", change: { amountIn: "150" } },
  { label: "The deposit is on another chain", change: { chainId: 1 } },
];

const units = (amount: string) => parseUnits(amount, DECIMALS).toString();
const short = (address: string) => `"${address.slice(0, 10)}…${address.slice(-6)}"`;

/** Runs the same check the send flow runs. */
function judge({ to, amountIn, chainId }: Reply) {
  try {
    checkOrder({ orderId: "example", approvalAddress: POOL, amountIn: units(amountIn), fee: units(FEE), txData: { to, data: "0x", value: "0", chainId } }, [...PAYMENTS]);
    return { title: "Passed, your wallet can open", reason: `You asked to send ${ASKED} USDT. The deposit is ${money(Number(amountIn))} with the fee, to a contract Hinkal publishes` };
  } catch (cause) {
    return { title: "Refused", reason: cause instanceof Error ? cause.message.replace(/\.$/, "") : String(cause) };
  }
}

export default function OrderCheck() {
  const [index, setIndex] = useState(0);
  const change = CASES[index]?.change ?? {}, reply = { ...GOOD, ...change };
  const { to, amountIn, chainId } = reply;
  const verdict = useMemo(() => judge({ to, amountIn, chainId }), [to, amountIn, chainId]);
  const value = (key: keyof Reply, text: string): ReactNode => (key in change ? <mark>{text}</mark> : text);
  return (
    <div className="order-grid">
      <div>
        <h2>A bad order never reaches your wallet</h2>
        <p className="intro">Hinkal's API returns the deposit to sign. Membaur checks it against what you asked for, and refuses it when something is off. Change the reply and see</p>
        <div className="cases" role="group" aria-label="Reply from the API">
          {CASES.map(({ label }, i) => <button key={label} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>{label}</button>)}
        </div>
      </div>
      <div className="code">
        <div className="code-head"><span>Reply to POST /private-send</span><span>Example</span></div>
        <pre tabIndex={0} aria-label="Example reply">
          {"{\n  \"orderId\": \"example\",\n  \"approvalAddress\": "}{short(POOL)}
          {",\n  \"amountIn\": "}{value("amountIn", `"${units(amountIn)}"`)}
          {`,\n  "fee": "${units(FEE)}",\n  "txData": {\n    "to": `}{value("to", short(to))}
          {",\n    \"chainId\": "}{value("chainId", String(chainId))}{",\n    \"value\": \"0\"\n  }\n}"}
        </pre>
        <div className="result" aria-live="polite"><Swap id={String(index)}><b>{verdict.title}</b><p>{verdict.reason}</p></Swap></div>
      </div>
    </div>
  );
}
