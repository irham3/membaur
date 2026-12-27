import { Rise } from "./motion.tsx";

/** What the app does, beside a picture of it. */
export function InApp({ href }: { href: string }) {
  return (
    <section id="app" className="in-app">
      <Rise className="wrap">
        <div className="in-app-text">
          <h2>Plan, share and send</h2>
          <dl>
            <div><dt>Pay someone</dt><dd>Split the amount, spread it over a day, and see how many past payouts match each piece</dd></div>
            <div><dt>Get paid</dt><dd>Send a link with your amount and address filled in. The payer confirms the address before they can send</dd></div>
          </dl>
          <a className="btn dark" href={href}>Open the app</a>
          <p>Planning and sharing need no wallet</p>
        </div>
        <picture>
          <source media="(max-width: 699px)" srcSet="app-phone.webp" width={750} height={1400} />
          <img src="app.webp" width={2000} height={1250} loading="lazy" decoding="async" alt="The app with a payment of 137.42 USDT split into 52, 52, 2.94 and 30.48, the past payouts of each size, and a chart of past payouts by amount" />
        </picture>
      </Rise>
    </section>
  );
}
