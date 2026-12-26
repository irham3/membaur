import { HinkalLogo } from "./logos.tsx";
import { Rise } from "./motion.tsx";

const ROWS = [
  ["That you paid them", "Public", "Not recorded"],
  ["Your wallet and what you pay in", "Public", "Public"],
  ["Their address and what they get", "Public", "Public"],
  ["When each transfer happened", "Public", "Public"],
] as const;

export function Sees() {
  return (
    <section id="sees" className="sees">
      <div className="wrap">
        <Rise><h2>Who paid whom is the part that goes missing</h2></Rise>
        <Rise className="table">
          <table>
            <thead>
              <tr>
                <th scope="col"><span className="hidden">Detail</span></th>
                <th scope="col">A direct payment, <br />seen by anyone</th>
                <th scope="col">Through the pool, <br />seen by anyone</th>
                <th scope="col"><HinkalLogo /></th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([detail, direct, pooled]) => (
                <tr key={detail}><th scope="row">{detail}</th><td>{direct}</td><td>{pooled}</td><td>Sees it</td></tr>
              ))}
            </tbody>
          </table>
        </Rise>
        <p className="caveat">"Not recorded" can still be guessed from size and time. That guess is what Membaur measures. Hinkal also screens the wallets that deposit</p>
      </div>
    </section>
  );
}
