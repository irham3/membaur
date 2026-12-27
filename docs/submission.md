# Submission check: Hinkal track, BNB Chain Privacy Hackathon

Checked 24 December 2026 against the [official page](https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon). Deadline: 15 January 2027, 23:59 UTC.

<p>
  Built on <a href="https://www.bnbchain.org"><img src="built-on-bnb-chain.svg" alt="BNB Chain" height="44" align="middle"></a>
  &nbsp; Uses <a href="https://hinkal.io"><img src="uses-hinkal.svg" alt="Hinkal" height="44" align="middle"></a>
</p>

| Requirement | Where it is met | State |
|---|---|---|
| "Use the Hinkal SDK, API, Wallet-as-a-Service, or MCP" | REST API in EIP-712 mode, [`src/lib/hinkal.ts`](../src/lib/hinkal.ts) | Built. Tested against stand-ins only |
| "ship at least one end-to-end flow on BNB Chain mainnet" | "Send it through Hinkal's pool" in the app at `/app`, after connecting | **Not met.** No payment has run with real funds, so there is no transaction hash |
| "Demonstrate the full flow" | Video | **Not met.** Waits for the first real payment |
| "identify the user problem and Hinkal integration" | [README](../README.md#the-problem) | Met |
| "explain which transaction details stay private" | [README](../README.md#what-an-onlooker-sees), [THREAT-MODEL.md](../THREAT-MODEL.md), the limits section on the site | Met |
| Real-world usefulness | [README](../README.md#the-problem). Not tested with outside users | Partly met |
| Usability: "a focused experience that users can complete" | Checking an amount and sharing a payment link need no wallet. Sending takes four wallet prompts | Partly met, until a real payment completes |
| Codebase, app website | This repository, https://membaur.pages.dev and https://membaur.pages.dev/app | Met |
| X post, video pitch | Both prepared, neither published | **Not met** |

## The idea in four answers

- **Who, and why now:** someone paying a supplier from a wallet that shows its whole balance. In the 14 days to 27 December 2026, 22 of 123 USDT withdrawals from the pool could be paired with a deposit by size.
- **Why privacy is essential:** the product measures what a private payment still gives away, before it is sent.
- **Why BNB Chain and Hinkal:** the counts come from Hinkal's own pool on BNB Chain, and the payment goes through that pool.
- **What is new:** the check comes before the send and uses the pool's real history. We found no other entry in this track that describes one.

## How the send flow was tested

On 27 December 2026 the production build ran in a browser with a stand-in wallet and a stand-in Hinkal API, in 29 separate rehearsals. No funds moved and Hinkal's order API was not called.

| Case | Result |
|---|---|
| Quote, approve, deposit, paid | Ends with the deposit and payout linked to BscScan |
| Either signature refused | Nothing is sent. The quote can be asked for again |
| Approval refused, or it fails on chain | No deposit is sent. The same quote continues |
| Deposit refused in the wallet | Nothing is sent. The same quote continues |
| Page reloaded while filling in the form | The form comes back. An address that came from a link still needs its tick |
| Wallet gives no clear answer to the deposit | The quote closes and a new one stays blocked until the order is checked or put aside, also after a reload |
| Page left while the deposit prompt is open, or while the payout is awaited | The browser warns first. After a reload the order can still be checked |
| Deposit fails on chain, or is cancelled in the wallet | Says no money entered the pool and offers a new quote |
| Deposit sped up in the wallet | The new transaction is followed and recorded |
| Deposit slow to confirm | Says not to pay again, and keeps asking Hinkal |
| Test run of the deposit fails | Deposit not sent |
| Network changed after the quote, or BNB Chain missing from the wallet | The app switches or adds it, then continues |
| Network change refused | Says it works on BNB Chain only |
| Account changed or disconnected during a send | No further wallet prompt. The order stays with the account that paid |
| Too little of the coin, or no BNB for gas | Stops before any signature and offers the wallet's address |
| Wallet's node down, or a wallet request already open | Says so before any signature |
| Hinkal unreachable, silent for a minute, or rejecting the order | Says so. Nothing is sent |
| Fee far above the expected one, or an unknown contract | Order refused |
| Quote older than five minutes | Refused. A new one is needed |
| Payout fails | Reported as failed. "Check for stuck funds" asks for two signatures and returns them |
| Order status cannot be read | Says so, and the check can be stopped |
| Address with a typo, a token contract, the empty address or the paying wallet | No quote |
| Payment without an amount | No quote, so no recipient is dropped in silence |
| Browser blocks copying | The record appears as text to select |

Balances were also read from the live chain through a public BNB Chain node, and Hinkal's three contracts and both coins' 18 decimals were confirmed there.

What this cannot show: whether the live API accepts our signatures, and whether recovery works on real stuck funds.
