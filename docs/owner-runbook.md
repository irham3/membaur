# Owner steps

## First live send (by 24 Dec)
1. New wallet in a browser extension. Fund **10 USDT (BEP-20) + 0.003 BNB** on BNB Chain.
2. Have two addresses of your own ready as recipients.
3. `npm ci && npm run dev`, open the printed URL.
4. First payment: `3` USDT. Second: `2` USDT. Keep "Pay out: Right away".
5. "Connect wallet and get quote": sign twice. Read the deposit and fee. **If the fee is above 1 USDT, stop.**
6. "Deposit": approve, send. Wait for both "Paid:" lines.
7. Save the deposit hash, both payout hashes and the order id into `docs/mainnet-runs.md`. Then update the "Send flow" row in the README.

If any step errors, copy the exact message and stop. Nothing is retried automatically.

## Then
- Push the repo to GitHub, deploy `dist/` as a static site, post on X, record the video, submit on HackQuest (track: Hinkal).
