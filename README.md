# Membaur

See how easy your payment is to trace before you send it through a shielded pool on BNB Chain, then send it with [Hinkal](https://hinkal.io).

**Live:** https://membaur.vercel.app

*Membaur* is Indonesian for "to blend in".

## The problem

A shielded pool cuts the on-chain link between sender and recipient. The amounts and times stay public. If you deposit 100.2784 USDT and 100.2784 USDT leaves the pool a moment later, the link is back.

That happens on BNB Chain today. Membaur reads the USDT and USDC transfers into and out of Hinkal's pool and shows how often a withdrawal matches an earlier deposit.

## What it does

1. Reads the real pool history (no wallet needed).
2. Counts, for each payment you plan, how many past withdrawals look like it.
3. Splits an amount into sizes the pool has seen before, and lets you spread payouts over 1 to 24 hours.
4. Sends through Hinkal: you sign the exact recipients and amounts, approve exactly the deposit, and Hinkal's relayer pays the recipients from the pool.

## Run it

Node 22.18 or newer.

```bash
npm ci
npm run dev
```

Refresh the committed pool snapshot (slow, reads a public archive):

```bash
npm run snapshot -- 14
```

Checks: `npm test`, `npm run lint`, `npm run build`. The build in `dist/` is a static site; there is no backend and no API key.

## How the Hinkal integration works

`src/lib/hinkal.ts` uses the [Hinkal REST API](https://hinkal.io/docs/hinkal-api-api-reference) in EIP-712 mode.

| Step | Call |
|---|---|
| Open a session | `personal_sign`, then `POST /create-session` with `useEIP712: true` |
| Order | EIP-712 `PrivateSend` over recipients and amounts, then `POST /private-send` |
| Fund | `approve` for exactly `amountIn`, then the returned deposit transaction |
| Follow | `GET /private-send/{orderId}` |

Before anything is signed on chain, the app refuses an order whose target or spender is not a [published Hinkal contract](https://hinkal.io/docs/security-and-compliance-smart-contract-addresses), that asks for BNB or another chain, or whose deposit is far above what you asked for.

## Real and simulated

| Part | Status |
|---|---|
| Pool history and counts | Real BNB mainnet data |
| Send flow | Calls the live Hinkal API. **Not yet run with funds** |
| Contracts of our own | None |

## What stays private, and limits

- Hidden on chain: which recipient your wallet paid, once enough other transfers look like yours.
- Public: your wallet and deposit amount, every recipient and payout amount, and the times.
- Hinkal's enclave and relayer see the order. Hinkal screens depositing wallets.
- The counts are not an anonymity score. They compare amounts only, for USDT and USDC (native BNB is not read), over a limited window.
- A split still adds up to the deposit. A longer window helps only if other people use the pool in it.
- The order check bounds what can move to the approved `amountIn`. It cannot read what the calldata does inside Hinkal's contracts: that part trusts Hinkal.
- Several pieces to the same address have not been tried against the live API yet.
- If an order fails, funds are recovered through [Hinkal's stuck balance endpoints](https://hinkal.io/docs/hinkal-api-api-reference-recover-stuck-balance). The app does not do that for you.
- Hinkal's Ethereum pool was [exploited in July 2026](https://hinkal.io/july-2026-incident). Keep amounts small.
- Counterparty addresses are not stored or shown.
