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

- **Who, and why now:** someone paying a supplier from a wallet that shows its whole balance. In 14 days, 15 of 85 USDT withdrawals from the pool could be paired with a deposit by size.
- **Why privacy is essential:** the product measures what a private payment still gives away, before it is sent.
- **Why BNB Chain and Hinkal:** the counts come from Hinkal's own pool on BNB Chain, and the payment goes through that pool.
- **What is new:** the check comes before the send and uses the pool's real history. We found no other entry in this track that describes one.

## How the send flow was tested

On 23 December 2026 the production build ran in a browser with a stand-in wallet and a stand-in Hinkal API. No funds moved and Hinkal was not called. On 27 December the flow moved to `/app`, and the first two cases, the low balance and low gas messages, a refused connection, an account change and Disconnect were run again the same way.

| Case | Result |
|---|---|
| Quote, approve, deposit, paid | Ends with the deposit and payout linked to BscScan |
| Page reloaded after the deposit | The order can still be checked |
| Approval refused, then tried again | The same quote continues |
| Deposit refused in the wallet | Nothing is sent, the same quote continues |
| Wallet gives no clear answer to the deposit | The quote is closed so it cannot be paid twice, and the order can still be checked |
| BNB Chain missing from the wallet | The app adds it, then continues |
| No BNB for gas | Stops before any signature |
| Hinkal unreachable | Says so. Nothing is sent |
| Fee far above the expected one | Order refused |
| Test run of the deposit fails | Deposit not sent |
| Payout fails | Reported as failed. "Check for stuck funds" asks for one signature and returns them |
| Copy record | The clipboard holds the deposit and no payout link. "Copy record with payouts" adds the payout link |
| Browser blocks copying | The panel says so and points at the links in the list |

The panel was rebuilt on 26 December 2026. The first, second, fourth, fifth and ninth rows and the stuck funds recovery were run again the same way, with the same results. The other rows were not repeated.

Later that day payment links were added. The first, fourth, fifth and ninth rows and the recovery were run again with the same results. Also run in a browser: making a link and its QR code, opening it on a desktop and a phone size, a damaged link, saving, reopening and deleting a plan, a wallet without funds and a refused network change. A quote stays blocked until each address from a link is ticked.

What this cannot show: whether the live API accepts our signatures, and whether recovery works on real stuck funds.
