# Threat model

## What is protected

The statement "this wallet paid that recipient". A plain transfer writes it on chain. Through Hinkal's pool, the deposit and the payout are separate entries.

## Who can still learn it

| Observer | What they can learn | What Membaur does |
|---|---|---|
| Anyone reading the chain | Deposits, payouts, amounts, times. They can pair a deposit and a payout of the same size | Counts look-alikes before you send, and offers splitting and delayed payout |
| Hinkal's enclave and relayer | The full order: recipients and amounts | Nothing. This is how the service works |
| Whoever serves the web page | Could change the code you run | Static site with a Content-Security-Policy. You can run it from source |
| The public archive (SQD) | That your browser read pool history, and your IP address | Nothing. Your planned amounts are not sent to it |

## Attacks on the send

| Risk | Handling |
|---|---|
| A changed API answer points your deposit elsewhere | Target and spender must be published Hinkal contracts, chain 56, no BNB value |
| A changed API answer asks for more money | Deposit must be within the requested sum plus 1% and 1 token, and the approval is for exactly that amount |
| You pay twice because a send was interrupted | An order without a final answer blocks a new quote for that account, also in another tab or after the browser was closed. If the browser blocks storage, the page says so before the deposit |
| Money goes to an address nobody holds | The empty address, the two coins' contracts and Hinkal's contracts are refused as recipients |
| Someone reads this browser's storage | It holds the paying address, order id, transaction hashes and a session key until the order is paid, returned or put aside, and the tab holds a finished one until it closes. Disconnect takes them off the screen, not out of storage, so the order is not lost. The key can read orders and balances. Moving funds still needs a wallet signature |
| Calldata that does something else inside Hinkal's contracts | Not checked. This trusts Hinkal |
| A flaw in Hinkal's contracts | Not handled. Keep amounts small |

## Payment links and saved plans

| Risk | Handling |
|---|---|
| A link names the attacker's address | The payer must tick each full address before a quote. No wallet prompt opens on its own. Membaur cannot tell whose address it is, so the page asks the payer to confirm it outside the chat that carried the link |
| A link is cut, changed or oversized | It is refused whole: only USDT or USDC, 1 to 10 payments, full addresses, plain decimal amounts and the listed payout times. An address whose checksum is wrong cannot be quoted |
| Someone else reads the link | It holds the amounts and addresses in plain text. The part after # is not sent to the web server, but chat apps, browser history and anyone who receives the link can read it. The page says so |
| Someone else uses this browser | What you typed stays in the tab until it closes, so a reload does not clear the form. An address from a link still needs your tick afterwards. A saved plan stays in local storage, only if you press Save, until you delete it. It asks for the same address check when opened |

## Not covered

Linking by wallet history, IP address, reuse of recipient addresses, or anything off chain.
