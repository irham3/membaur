export function Limits() {
  return (
    <section id="limits" data-cover className="limits">
      <h2>What stays private, and what does not</h2>
      <dl>
        <dt>Hidden on chain</dt>
        <dd>Which person your wallet paid, once enough other transfers look like yours. The pool pays them, not you.</dd>
        <dt>Public</dt>
        <dd>Your wallet and deposit amount, every receiving address and payout amount, and the time of each.</dd>
        <dt>Who still sees the order</dt>
        <dd>Hinkal's enclave and relayer see addresses and amounts. Hinkal screens depositing wallets.</dd>
        <dt>What the counts cannot tell you</dt>
        <dd>They compare amounts in USDT and USDC only, over a limited window. They do not measure anonymity. A count of zero is a warning, a high count is not a guarantee.</dd>
        <dt>If an order fails</dt>
        <dd>
          Use "Check for stuck funds" with the same wallet. It returns them through <a href="https://hinkal.io/docs/hinkal-api-api-reference-recover-stuck-balance">Hinkal's stuck balance recovery</a>. We have not needed it yet, so it is untested.
        </dd>
      </dl>
    </section>
  );
}
