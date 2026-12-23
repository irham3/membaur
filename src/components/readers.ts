/** What three readers learn from the same payment. */
export const READERS = {
  plain: {
    sign: "Without the pool",
    title: "Anyone can see who you paid",
    text: "A normal transfer goes straight from you to them. The amount and the time are public too.",
  },
  chain: {
    sign: "With the pool",
    title: "Outsiders see two separate payments",
    text: "One from you to the pool, one from the pool to them. Which belongs to which is a guess, and equal amounts make it an easy one.",
  },
  hinkal: {
    sign: "What Hinkal sees",
    title: "Hinkal sees the whole order",
    text: "Hinkal's enclave and relayer handle it, so they know who you paid. Hinkal also screens the wallets that deposit.",
  },
} as const;
export type Reader = keyof typeof READERS;
