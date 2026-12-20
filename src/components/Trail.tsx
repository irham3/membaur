import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef } from "react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const YOU = 150;
const OTHERS = [50, 100, 200, 250];

/** An illustration of the mechanism, not pool data: one match is a link, several matches are guesses. */
export function Trail() {
  const scope = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
        gsap
          .timeline({ scrollTrigger: { trigger: ".steps", start: "top 75%", end: "bottom 75%", scrub: true } })
          .from(".payout", { opacity: 0, x: -40, duration: 1 })
          .from(".link", { strokeDashoffset: 1, duration: 1 })
          .from(".other", { opacity: 0, duration: 1, stagger: 0.1 }, "+=0.4")
          .from(".guess", { strokeDashoffset: 1, duration: 1, stagger: 0.1 })
          .fromTo(".link", { opacity: 1 }, { opacity: 0.35, duration: 0.5 }, "<");
      });
    },
    { scope },
  );

  return (
    <section ref={scope} className="trail" aria-labelledby="trail-title">
      <h2 id="trail-title">How a private send gets traced</h2>
      <div className="trail-body">
        <svg viewBox="0 0 360 300" role="img" aria-label="Diagram: a deposit and a withdrawal of the same size are easy to pair. With several same-size transfers, the pairing becomes one guess among many.">
          <text x="50" y="18" textAnchor="middle">in</text>
          <text x="310" y="18" textAnchor="middle">out</text>
          <rect x="140" y="36" width="80" height="250" rx="40" />
          <text x="180" y="168" textAnchor="middle">pool</text>
          {OTHERS.map((y) => (
            <path key={y} className="guess" pathLength={1} d={`M50 ${YOU} C 180 ${YOU}, 180 ${y}, 310 ${y}`} />
          ))}
          <path className="link" pathLength={1} d={`M50 ${YOU} L 310 ${YOU}`} />
          {OTHERS.map((y) => (
            <g key={y} className="other">
              <circle className="in" cx="50" cy={y} r="11" />
              <circle cx="310" cy={y} r="9" />
            </g>
          ))}
          <circle className="you-in" cx="50" cy={YOU} r="11" />
          <circle className="payout" cx="310" cy={YOU} r="9" />
        </svg>
        <ol className="steps">
          <li>
            <h3>Your deposit is public</h3>
            <p>The chain shows your wallet, the amount and the time. Say 100.28 USDT.</p>
          </li>
          <li>
            <h3>One matching payout gives you away</h3>
            <p>If 100.28 USDT leaves the pool moments later, anyone can pair the two.</p>
          </li>
          <li>
            <h3>Look-alikes turn it into a guess</h3>
            <p>With other transfers of that size around yours, there are several candidates. Membaur counts them before you send.</p>
          </li>
        </ol>
      </div>
      <p className="note">Diagram, not pool data.</p>
    </section>
  );
}
