<img src="public/brand/logo.svg" alt="Membaur" width="190">

Membaur shows how easy your payment is to trace before you send it through [Hinkal](https://hinkal.io) on BNB Chain.

**Live:** https://membaur.vercel.app. *Membaur* is Indonesian for "to blend in".

## The problem

A shielded pool cuts the on-chain link between sender and recipient. Amounts and times stay public. If you deposit 100.2784 USDT and 100.2784 USDT leaves the pool a moment later, the link is back.

In the 14 days to 20 December 2026, 15 of 85 USDT withdrawals from Hinkal's BNB Chain pool matched a deposit of the same size made up to a day earlier. The app recounts this from the data it loads, so the live number moves.

![The Membaur page: an amount to pay and the note that no past withdrawal looks like it](docs/desktop.png)

## Try it

Open the site. No wallet is needed to check an amount: pick 137.42, 100 or 1,000, or type your own, then press Split and change the payout window. Sending needs a browser wallet on BNB Chain with USDT or USDC and a little BNB for gas.

## How it works

```mermaid
flowchart LR
  chain[BNB Chain transfers] -->|public archive| app[Membaur in your browser]
  app -->|count look-alikes, split| plan[Your payment plan]
  plan -->|EIP-712 signature| api[Hinkal API]
  app -->|approve exact amount, deposit| pool[Hinkal pool]
  api --> pool
  pool -->|pays| recipients[Recipients]
```

| Step | Call to the [Hinkal REST API](https://hinkal.io/docs/hinkal-api-api-reference), EIP-712 mode |
|---|---|
| Open a session | `personal_sign`, then `POST /create-session` with `useEIP712: true` |
| Order | EIP-712 `PrivateSend` over recipients and amounts, then `POST /private-send` |
| Fund | `approve` for exactly `amountIn`, then the returned deposit transaction |
| Follow | `GET /private-send/{orderId}` |

Before anything is signed on chain, the app refuses an order whose target or spender is not a [published Hinkal contract](https://hinkal.io/docs/security-and-compliance-smart-contract-addresses), that asks for BNB or another chain, or whose deposit is far above what you asked for. The code is in `src/lib/hinkal.ts`.

## Privacy limits

- Hidden on chain: which recipient your wallet paid, once enough other transfers look like yours.
- Public: your wallet and deposit amount, every recipient and payout amount, and the times.
- Hinkal's enclave and relayer see the order. Hinkal screens depositing wallets.
- The counts are not an anonymity score. They compare amounts only, for USDT and USDC (native BNB is not read), over a limited window.
- A split still adds up to the deposit. A longer window helps only if other people use the pool in it.
- The order check bounds what can move to the approved `amountIn`. It cannot read what the calldata does inside Hinkal's contracts, so that part trusts Hinkal.
- Several pieces to the same address have not been tried against the live API.
- If an order fails, funds are recovered through [Hinkal's stuck balance endpoints](https://hinkal.io/docs/hinkal-api-api-reference-recover-stuck-balance). The app does not do that for you.
- Hinkal's Ethereum pool was [exploited in July 2026](https://hinkal.io/july-2026-incident). Keep amounts small.

## What is real and what is not

| Part | Status |
|---|---|
| Pool history and counts | Real BNB Chain mainnet data. Counterparty addresses are not stored or shown |
| Pool drawing in the header | Sizes come from real transfers; their paths and timing are drawn for illustration |
| Diagram "How a private send gets traced" | An illustration, not pool data |
| Send flow | Calls the live Hinkal API. **Not yet run with funds**, so there are no transaction hashes yet |
| Contracts of our own | None |

## Run it

Node 22.18 or newer.

```bash
npm ci
npm run dev
```

`npm test`, `npm run lint` and `npm run build` check it. `dist/` is a static site with no backend and no API key. `npm run snapshot -- 14` refreshes the committed pool history (slow, reads a public archive).

## Addresses on BNB Chain

| What | Address |
|---|---|
| Hinkal pool read by the app | `0x7cb60446d7635c68edf1c568cac74a1f98c1cfa4` |
| USDT | `0x55d398326f99059fF775485246999027B3197955` |
| USDC | `0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d` |
