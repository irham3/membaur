import { Rise } from "./motion.tsx";

const ROWS = [
  ["That you paid them", "Public", "Not on record"],
  ["Your wallet and what you pay in", "Public", "Public"],
  ["Their address and what they get", "Public", "Public"],
  ["When each transfer happened", "Public", "Public"],
] as const;

export function Sees() {
  return (
    <section id="sees" className="sees">
      <div className="wrap">
        <Rise><h2>What others can see</h2></Rise>
        <Rise className="table">
          <table>
            <thead>
              <tr>
                <th scope="col"><span className="hidden">Detail</span></th>
                <th scope="col">Paid directly</th>
                <th scope="col">Through the pool</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([detail, direct, pooled]) => (
                <tr key={detail}><th scope="row">{detail}</th><td>{direct}</td><td>{pooled}</td></tr>
              ))}
            </tbody>
          </table>
        </Rise>
        <p className="caveat">Size and time can still give you away. Hinkal itself sees all of this, but nothing is sent to us</p>
      </div>
    </section>
  );
}
