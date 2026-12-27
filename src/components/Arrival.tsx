import { useEffect, useRef } from "react";

export type Source = "link" | "saved" | "damaged";
type Props = { source: Source; addresses: string[]; checked: string[]; onCheck: (address: string, on: boolean) => void };

const TITLES: Record<Source, string> = { link: "This plan came from a link", saved: "This is your saved plan", damaged: "This payment link is damaged" };

/** Shown when a plan was not typed here. The payer confirms each address before a wallet can open. */
export function Arrival({ source, addresses, checked, onCheck }: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), [source]);
  return (
    <div className="arrival">
      <div>
        <h2 className="sub" ref={title} tabIndex={-1}>{TITLES[source]}</h2>
        {source === "damaged" && <p>Part of it is missing or changed, so nothing was filled in. Ask for the link again</p>}
        {addresses.length > 0 && <p>Ask the person you are paying for their address, not in the same chat as the link. Tick it here if every character matches. If you made this plan, compare it with your own copy</p>}
        {source === "saved" && !addresses.length && <p>It names no address yet. Add who you pay below</p>}
      </div>
      {addresses.length > 0 && (
        <ul>
          {addresses.map((address) => (
            <li key={address}>
              <label>
                <input type="checkbox" checked={checked.includes(address)} onChange={(event) => onCheck(address, event.target.checked)} />
                <code aria-label={address}>{address.match(/^0x|.{1,4}/g)?.map((part, i) => <span key={i}>{part}</span>)}</code>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
