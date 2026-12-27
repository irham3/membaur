![Membaur: private payments on BNB Chain, checked before you send. A red trail of footprints runs through Hinkal's pool among the trails of real payouts](public/og.jpg)

[![CI](https://github.com/irham3/membaur/actions/workflows/ci.yml/badge.svg)](https://github.com/irham3/membaur/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-16181b)](LICENSE)

Membaur sends private payments on BNB Chain through [Hinkal](https://hinkal.io)'s pool, and shows first whether the amount would link the payment to you.

<p>
  Built on <a href="https://www.bnbchain.org"><img src="docs/built-on-bnb-chain.svg" alt="BNB Chain" height="44" align="middle"></a>
  &nbsp; Uses <a href="https://hinkal.io"><img src="docs/uses-hinkal.svg" alt="Hinkal" height="44" align="middle"></a>
</p>

It is for someone paying a supplier or a freelancer from a wallet that shows its whole balance.

*Membaur* is Indonesian for "to blend in". The demo video is recorded and not published yet.

## Use it

There is nothing to install and no account.

- **Check an amount:** type it or drag the red trail at **https://membaur.pages.dev**. No wallet needed.
- **Get paid:** open the [app](https://membaur.pages.dev/app), choose Get paid, enter an amount and your address, and send the link. It opens with both filled in, and the payer has to confirm your full address before a wallet can open.
- **Pay someone:** plan it in the [app](https://membaur.pages.dev/app), then connect a browser wallet with USDT or USDC on BNB Chain and about 0.0004 BNB for gas. The app switches the network and says what is missing. You see the fee before any money moves, and a payment that arrived cannot be undone, so start with the 3 USDT trial.
- **Finish later:** copy the plan as a link for another device, or save it in the browser and delete it when done.

The [docs](https://membaur.pages.dev/docs) cover each step, the link format for invoice tools, and what to do when something fails.

## For judges

Entry for the Hinkal track of the BNB Chain Privacy Hackathon. The rubric lines are the track's own words.

| Requirement | Where it is met | Status |
|---|---|---|
| Real-world usefulness: "Identify the user and a problem where transaction privacy matters." | [The problem](#the-problem) | Met |
| End-to-end integration: "Demonstrate a working Hinkal flow on BNB Chain mainnet." | [`src/lib/hinkal.ts`](src/lib/hinkal.ts), "Send it through Hinkal's pool" in the [app](https://membaur.pages.dev/app), after connecting | **Not yet met.** The flow ran on a copy of BNB Chain against Hinkal's real contracts. The first payment with real funds, and its hash, comes next |
| Privacy design: "Explain what the flow protects and any limits." | [What an onlooker sees](#what-an-onlooker-sees), [Privacy limits](#privacy-limits), [THREAT-MODEL.md](THREAT-MODEL.md) | Met |
| Usability: "Show a focused experience that users can complete." | The live site: check an amount or share a payment link without a wallet, then quote and send | Checking and sharing: met. Sending: 20 situations passed on a copy of BNB Chain |
| Codebase and app website | This repository, https://membaur.pages.dev and https://membaur.pages.dev/app | Met |
| Video pitch and X post | Both prepared, neither published | **Not yet met** |

## The problem

A shielded pool cuts the on-chain link between sender and recipient. Amounts and times stay public. If you deposit 100.2784 USDT and 100.2784 USDT leaves the pool a moment later, the link is back. The payer needs to know that before sending.

In the 14 days to 27 December 2026, 22 of 123 USDT withdrawals from Hinkal's BNB Chain pool matched a deposit of the same size made up to a day earlier ([the data](public/flows.json), read from the chain through the SQD public archive). The app recounts this from the data it loads, so the live number moves.

![The Membaur page: snow seen from above, with a red trail going into Hinkal's pool and out again among 123 real payouts, and the answer "Easy to link to you"](docs/desktop.jpg)

The page uses one picture throughout: snow seen from above. The steel plate is Hinkal's pool, each grey trail is a real past payout that leaves at the angle of its amount, and red is only ever your own payment. "Others see" takes the red away.

## What Hinkal does here

Hinkal's pool holds the deposit and its relayer pays the recipients, so the payer's wallet never pays them directly. The app talks to Hinkal's REST API from the browser, with no server of ours in between:

| Call | Used for |
|---|---|
| `POST /create-session` | A session key, signed by the wallet |
| `POST /private-send` | The order: recipients, amounts, payout window. Returns the deposit transaction |
| `GET /private-send/{orderId}` | Which payouts have completed |
| `GET /stuck-balances`, `POST /recover-stuck-balance` | Getting funds back after a failed payout |

## How it works

```mermaid
sequenceDiagram
  participant You
  participant M as Membaur (browser)
  participant H as Hinkal API
  participant C as BNB Chain
  M->>C: read pool transfers (public archive)
  M->>You: how many look like your amount
  You->>M: recipients and amounts
  M->>H: create session (wallet signature)
  M->>H: private-send (EIP-712 over recipients and amounts)
  H-->>M: deposit transaction
  M->>M: check contracts, chain and deposit size
  You->>C: approve exact amount, deposit
  H->>C: relayer pays recipients from the pool
  M->>H: poll the order
```

The app checks your balance and gas before asking for a signature, and test-runs the deposit before sending it. It refuses an order whose target or spender is not a [published Hinkal contract](https://hinkal.io/docs/security-and-compliance-smart-contract-addresses), that asks for BNB or another chain, or whose deposit is more than 1% plus 1 token above what you asked for.

## What an onlooker sees

| | Plain transfer | Through the pool |
|---|---|---|
| Your wallet and the amount you move | Public | Public, on the deposit |
| Recipient address and amount | Public | Public, on the payout |
| That you paid that recipient | Stated by the transaction | Not stated. It can still be guessed from amount and time when nothing else looks alike |

## Privacy limits

- Hinkal's enclave and relayer see recipients and amounts. Hinkal screens depositing wallets.
- The counts are not an anonymity score. They compare amounts only, for USDT and USDC (native BNB is not read), over a limited window.
- A split still adds up to the deposit. A longer window helps only if other people use the pool in it.
- The order check bounds what can move to the approved amount. It cannot read what the calldata does inside Hinkal's contracts, so that part trusts Hinkal.
- Several pieces to the same address have not been tried against the live API.
- If an order fails, funds are recovered through [Hinkal's stuck balance endpoints](https://hinkal.io/docs/hinkal-api-api-reference-recover-stuck-balance). "Check for stuck funds" in the app does this for the wallet that paid. It checks both coins and works in the test with a stand-in API, not yet on real stuck funds.
- Hinkal's Ethereum pool was [exploited in July 2026](https://hinkal.io/july-2026-incident). Keep amounts small.

## Real and simulated

| Part | Status |
|---|---|
| Pool history, counts, grey trails and "Real pairs" | Real BNB Chain mainnet data. Counterparty addresses are not stored or shown |
| Red trail on the first screen | Your planned payment, not a real one |
| "One payment, four ways to send it" | An example of 137.42 USDT. The other payouts in its list are real |
| "Try the check" in the docs | An example reply, judged by the same function the send flow uses |
| Payment links and saved plans | Real. The plan stays after # in the link, or in your browser if you save it |
| Send flow | Calls the live Hinkal API. Tested on a copy of BNB Chain with Hinkal's real contracts and a stand-in for its API, failures included ([list](docs/submission.md#how-the-send-flow-was-tested)). No payment with real funds yet |
| Contracts of our own | None |

## Addresses and transactions

| What (BNB Chain) | Address |
|---|---|
| Hinkal pool, read by the app | [`0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4`](https://bscscan.com/address/0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4) |
| Other published Hinkal contracts a deposit may target | `0x22EC8949E47795E01A8e42D60f7681075071fD95`, `0x0fAb8C78cC588D2dc2B96971685747FC980c08fb` |
| USDT | `0x55d398326f99059fF775485246999027B3197955` |
| USDC | `0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d` |

Transaction hashes from this app: none yet.

## Contributing

Node 22.18 or newer. No API key and no environment variables.

```bash
git clone https://github.com/irham3/membaur && cd membaur
npm ci
npm run dev
```

`npm test`, `npm run lint` and `npm run build` check it. `npm run snapshot -- 14` refreshes the committed pool history (slow).

## More

The BNB Chain and Hinkal logos belong to their owners, who do not endorse this project ([sources](public/brand/partners/SOURCES.md)).

[Submission check](docs/submission.md) · [Security](SECURITY.md) · [Threat model](THREAT-MODEL.md) · [Design references](docs/design-references.md) · [MIT license](LICENSE)
