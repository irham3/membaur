import { Rise } from "./motion.tsx";

/** What the app does, beside a picture of it. */
export function InApp({ href }: { href: string }) {
  return (
    <section id="app" className="in-app">
      <Rise className="wrap">
        <div className="in-app-text">
          <h2>What you do in the app</h2>
          <dl>
            <div><dt>Pay someone</dt><dd>Bring an amount and an address. Check it, split it if that helps, then send from your own wallet</dd></div>
            <div><dt>Get paid</dt><dd>Share a link with your amount and address filled in</dd></div>
          </dl>
          <a className="btn dark" href={href}>Pay someone</a>
          <p>Sending needs a browser wallet with USDT or USDC and a little BNB for gas. You see Hinkal's fee before any money moves</p>
        </div>
        <picture>
          <source media="(max-width: 699px)" srcSet="app-phone.webp" width={750} height={1400} />
          <img src="app.webp" width={2000} height={1250} loading="lazy" decoding="async" alt="The app with a payment of 137.42 USDT split into 52, 52, 2.94 and 30.48, the past payouts of each size, and a chart of past payouts by amount" />
        </picture>
      </Rise>
    </section>
  );
}
