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
| Someone reads this browser tab's storage | It holds the order id, transaction hashes and a session key until the tab closes. The key can read orders and balances. Moving funds still needs a wallet signature |
| Calldata that does something else inside Hinkal's contracts | Not checked. This trusts Hinkal |
| A flaw in Hinkal's contracts | Not handled. Keep amounts small |

## Not covered

Linking by wallet history, IP address, reuse of recipient addresses, or anything off chain.
