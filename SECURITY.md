# Security

Membaur moves real funds on BNB Chain. It has no contracts of its own, and the browser app has not been audited. Its send flow [ran on a copy of BNB Chain](docs/submission.md#how-the-send-flow-was-tested) and has not yet run with real funds. The [threat model](THREAT-MODEL.md) lists what it checks and what it trusts.

## Reporting a problem

Open an [issue](https://github.com/irham3/membaur/issues) that says you have a security report, without the details, and ask for a private contact.

Problems in Hinkal's contracts or API belong to [Hinkal](https://hinkal.io).

## Using it safely

- Use a fresh wallet and a small amount.
- Read what your wallet asks you to sign. The session message moves no funds, the order names every recipient and amount, and the approval is for the deposit amount only.
