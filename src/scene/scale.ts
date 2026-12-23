/** The amount scale painted on the snow, one pole per power of ten. */
export const MIN = 0.01;
export const MAX = 10_000;
export const POLES = [-2, -1, 0, 1, 2, 3, 4];

export const share = (amount: number) => Math.log10(Math.min(MAX, Math.max(MIN, amount)) / MIN) / Math.log10(MAX / MIN);
export const amountAt = (position: number) => {
  const amount = MIN * (MAX / MIN) ** position;
  return Number(amount.toFixed(amount >= 100 ? 0 : amount >= 10 ? 1 : 2));
};
