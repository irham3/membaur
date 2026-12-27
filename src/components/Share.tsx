import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { encode } from "uqr";
import { isAddress } from "viem";
import { isNobody } from "../lib/wallet.ts";
import { loadSaved, MAX_PAYMENTS, MIN_AMOUNT, readPlan, saveText, writePlan, type Plan } from "../lib/plan.ts";

export type Mode = "pay" | "ask";
type Props = { plan: Plan; mode: Mode; main: boolean; onOpenSaved: (plan: Plan) => void };

function QrCode({ text }: { text: string }) {
  const { data, size } = useMemo(() => encode(text, { border: 3 }), [text]);
  const path = data.flatMap((line, y) => line.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return <svg className="qr" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label="QR code of the link"><path d={path} /></svg>;
}

/** What still keeps the plan from becoming a link, or null. */
function missing({ payments }: Plan, mode: Mode) {
  if (!payments.length || payments.some(({ amount }) => amount < MIN_AMOUNT)) return `Every amount must be ${MIN_AMOUNT} or more`;
  if (payments.length > MAX_PAYMENTS) return `A link holds up to ${MAX_PAYMENTS} payments`;
  if (payments.some(({ address }) => address && !isAddress(address))) return "One address has a typo. Paste it again";
  if (payments.some(({ address }) => isNobody(address))) return "One address belongs to nobody. Money sent there is lost";
  if (mode === "ask" && payments.some(({ address }) => !address)) return "Add your address above to make the link";
  return null;
}

export default function Share({ plan, mode, main, onOpenSaved }: Props) {
  const [saved, setSaved] = useState(loadSaved);
  const [status, setStatus] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [manual, setManual] = useState(false);
  const problem = missing(plan, mode), text = problem ? null : writePlan(plan);
  const link = text && `${location.origin}${location.pathname}#${text}`;
  const stored = saved ? readPlan(saved) : null;

  const copy = async () => {
    if (!link) return;
    const copied = await navigator.clipboard.writeText(link).then(() => true, () => false);
    setManual(!copied);
    setStatus(copied ? (plan.payments.some(({ address }) => !address) ? "Link copied. It still lacks an address, which you can add on the other device" : "Link copied") : "The browser blocked copying. Select the link below");
  };
  const save = (next: string | null) => {
    if (!saveText(next)) {
      setStatus("The browser blocks storage here. Copy the link instead");
      return;
    }
    setSaved(next);
    setStatus(next ? "Saved in this browser" : "Saved plan deleted");
  };

  return (
    <div className="send share" role="group" aria-labelledby="share-title">
      <div className="send-text">
        <h2 className="sub" id="share-title">{mode === "ask" ? "Send this link to the person who pays you" : "Finish later or on your phone"}</h2>
        <p>{mode === "ask" ? "It opens with your amount and address filled in. They confirm the address with you, then pay from their own wallet" : "The link opens this plan in any browser, including the one inside your wallet app"}</p>
        <p>Anyone who has the link can read the amounts and addresses. Our server never receives them</p>
      </div>
      <div className="send-work">
        <div className="actions">
          <button type="button" className={main ? "btn dark" : "btn light"} onClick={copy} disabled={!link}>{mode === "ask" ? "Copy payment link" : "Copy plan link"}</button>
          <button type="button" className="btn light" aria-expanded={showCode && link !== null} onClick={() => setShowCode(!showCode)} disabled={!link}>{showCode ? "Hide QR code" : "Show QR code"}</button>
          {mode === "pay" && text !== saved && <button type="button" className="btn light" onClick={() => save(text)} disabled={!text}>Save in this browser</button>}
          {mode === "pay" && stored && stored !== "damaged" && text !== saved && <button type="button" className="btn light" onClick={() => onOpenSaved(stored)}>Open saved plan</button>}
          {mode === "pay" && saved && <button type="button" className="btn light" onClick={() => save(null)}>Delete saved plan</button>}
        </div>
        <p role="status">{problem ?? status}</p>
        {manual && link && <input className="link-out" aria-label="Link" readOnly value={link} onFocus={(event) => event.target.select()} />}
        <AnimatePresence initial={false}>
          {showCode && link && (
            <motion.div key="code" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.28 }} className="qr-box"><QrCode text={link} /></motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
