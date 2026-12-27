// Hinkal REST API, EIP-712 mode: the wallet signs the exact recipients and amounts of every send.
// https://hinkal.io/docs/hinkal-api-api-reference-private-send
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { getAddress, isAddress, isHex, parseUnits, type Address, type Hex, type TypedDataDefinition, type TypedDataDomain } from "viem";
import { TOKENS, type Token } from "./sqd.ts";

const API = "https://api.hinkal.io";
export const CHAIN_ID = 56;
/** USDT and USDC use 18 decimals on BNB Chain. */
export const DECIMALS = 18;

/** Published BNB Chain contracts. A deposit is only signed if it targets one of them. */
export const CONTRACTS: readonly Address[] = [
  "0x7cb60446d7635C68EDf1c568cac74A1f98c1Cfa4",
  "0x22EC8949E47795E01A8e42D60f7681075071fD95",
  "0x0fAb8C78cC588D2dc2B96971685747FC980c08fb",
];

export type Payment = { address: Address; amount: number };
export type Order = {
  orderId: string;
  approvalAddress: Address;
  amountIn: bigint;
  fee: bigint;
  tx: { to: Address; data: Hex };
};
export type OrderStatus = {
  status: "processing" | "scheduled" | "failed";
  scheduledTransactions?: { status: string; scheduledTime: string; txHash: string | null }[];
};
export type Progress = { state: "waiting" | "paid" | "failed"; paid: string[]; done: number; total: number };
export type Session = { sessionId: string; secretKey: Uint8Array };
export type Signer = {
  address: Address;
  signMessage: (message: string) => Promise<Hex>;
  signTypedData: (data: TypedDataDefinition) => Promise<Hex>;
};

export const requestSignature = (payload: string, secretKey: Uint8Array) =>
  bytesToHex(secp256k1.sign(utf8ToBytes(payload), secretKey));

export const sessionMessage = (sessionId: string, publicKey: string) =>
  `Authorize Hinkal session\nSession ID: ${sessionId}\nPublic Key: ${publicKey}`;

export const recipientUnits = (payments: Payment[]) =>
  payments
    .map((p) => ({ recipient: getAddress(p.address), amount: parseUnits(p.amount.toFixed(6), DECIMALS) }))
    .sort((a, b) => (a.recipient.toLowerCase() < b.recipient.toLowerCase() ? -1 : 1));

const DOMAIN: TypedDataDomain = { name: "Hinkal Enclave", chainId: CHAIN_ID };

type SendRequest = { sessionId: string; nonce: string; token: Token; payments: Payment[]; completeBy?: number };

export function privateSendTypedData({ sessionId, nonce, token, payments, completeBy }: SendRequest) {
  return {
    domain: DOMAIN,
    primaryType: "PrivateSend" as const,
    types: {
      RecipientAmount: [
        { name: "recipient", type: "address" },
        { name: "amount", type: "int256" },
      ],
      PrivateSend: [
        { name: "nonce", type: "string" },
        { name: "sessionId", type: "string" },
        { name: "chainId", type: "uint256" },
        { name: "tokenAddress", type: "address" },
        { name: "recipients", type: "RecipientAmount[]" },
        ...(completeBy ? [{ name: "txCompletionTime", type: "uint256" }] : []),
      ],
    },
    message: {
      nonce,
      sessionId,
      chainId: BigInt(CHAIN_ID),
      tokenAddress: getAddress(TOKENS[token]),
      recipients: recipientUnits(payments),
      ...(completeBy ? { txCompletionTime: BigInt(completeBy) } : {}),
    },
  };
}

type RecoverRequest = { sessionId: string; nonce: string; token: Token; recipient: Address };

export function recoverTypedData({ sessionId, nonce, token, recipient }: RecoverRequest) {
  return {
    domain: DOMAIN,
    primaryType: "RecoverStuckBalance" as const,
    types: {
      RecoverStuckBalance: [
        { name: "nonce", type: "string" },
        { name: "sessionId", type: "string" },
        { name: "chainId", type: "uint256" },
        { name: "tokenAddress", type: "string" },
        { name: "recipient", type: "string" },
        { name: "kind", type: "string" },
        { name: "vaultAddress", type: "string" },
      ],
    },
    message: {
      nonce,
      sessionId,
      chainId: BigInt(CHAIN_ID),
      tokenAddress: TOKENS[token] as string,
      recipient: getAddress(recipient) as string,
      kind: "utxo",
      vaultAddress: "",
    },
  };
}

/** Hinkal answered and said no, so nothing happened on its side. */
class Refusal extends Error {}

async function read<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => null)) as (T & { success?: boolean; error?: string }) | null;
  if (res.status >= 500 || !body) throw new Error("Hinkal has a problem on its side. Try again in a few minutes.");
  if (!res.ok || body.success === false) throw new Refusal(`Hinkal refused the request${typeof body.error === "string" ? `: ${body.error.slice(0, 160).replace(/\.$/, "")}` : ""}.`);
  return body;
}

const ANSWER_MS = 60_000;

const call = (path: string, init: RequestInit) =>
  fetch(API + path, { ...init, signal: AbortSignal.timeout(ANSWER_MS) }).catch((cause: unknown) => {
    if (cause instanceof DOMException && cause.name === "TimeoutError") throw new Error("Hinkal did not answer within a minute. Try again.");
    throw new Error("Could not reach Hinkal. Check your connection and try again.");
  });

const post = <T>(path: string, body: string, headers: Record<string, string> = {}) =>
  call(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body }).then(read<T>);

function get<T>(session: Session, route: string, path: string, params: Record<string, string> = {}): Promise<T> {
  const query = new URLSearchParams({ sessionId: session.sessionId, nonce: crypto.randomUUID(), ...params }).toString();
  const signature = requestSignature(`GET ${route}\n${query}`, session.secretKey);
  return call(`${path}?${query}`, { headers: { "x-hinkal-request-signature": signature } }).then(read<T>);
}

export async function createSession(signer: Signer): Promise<Session> {
  const sessionId = crypto.randomUUID();
  const secretKey = secp256k1.utils.randomSecretKey();
  const clientPublicKey = bytesToHex(secp256k1.getPublicKey(secretKey, true));
  const signature = await signer.signMessage(sessionMessage(sessionId, clientPublicKey));
  const body = JSON.stringify({
    signature,
    address: signer.address,
    sessionId,
    nonce: crypto.randomUUID(),
    clientPublicKey,
    useEIP712: true,
  });
  await post("/create-session", body, { "x-hinkal-request-signature": requestSignature(body, secretKey) });
  return { sessionId, secretKey };
}

type RawOrder = {
  orderId: string;
  approvalAddress: string;
  amountIn: string;
  txData: { to: string; data: string; value?: string; chainId?: number };
};

const isAmount = (value: unknown) => typeof value === "string" && /^\d+$/.test(value);

function isOrder(raw: unknown): raw is RawOrder {
  if (typeof raw !== "object" || raw === null) return false;
  const { orderId, approvalAddress, amountIn, txData } = raw as Partial<RawOrder>;
  return typeof orderId === "string" && typeof approvalAddress === "string" && isAddress(approvalAddress) && isAmount(amountIn)
    && typeof txData === "object" && typeof txData.to === "string" && isAddress(txData.to) && isHex(txData.data)
    && (txData.value === undefined || isAmount(txData.value));
}

/** Rejects any order that would move more than asked, or through an unknown contract. */
export function checkOrder(raw: unknown, payments: Payment[]): Order {
  if (!isOrder(raw)) throw new Error("Hinkal sent an order this page cannot read. Nothing was sent.");
  const known = new Set(CONTRACTS.map((c) => c.toLowerCase()));
  const { to, data, value, chainId } = raw.txData;
  if (!known.has(to.toLowerCase()) || !known.has(raw.approvalAddress.toLowerCase())) {
    throw new Error("The order points at a contract Hinkal does not publish for BNB Chain. Nothing was sent.");
  }
  if (BigInt(value ?? "0") !== 0n || (chainId !== undefined && chainId !== CHAIN_ID)) {
    throw new Error("The order asks for BNB or another chain. Nothing was sent.");
  }
  const asked = recipientUnits(payments).reduce((sum, r) => sum + r.amount, 0n);
  const amountIn = BigInt(raw.amountIn);
  const ceiling = asked + asked / 100n + parseUnits("1", DECIMALS);
  if (amountIn < asked || amountIn > ceiling) {
    throw new Error("The deposit amount is outside what you asked for plus fees. Nothing was sent.");
  }
  return {
    orderId: raw.orderId,
    approvalAddress: getAddress(raw.approvalAddress),
    amountIn,
    // Counted here, not taken from the reply, so the quote always adds up.
    fee: amountIn - asked,
    tx: { to: getAddress(to), data: data as Hex },
  };
}

export async function createOrder(
  session: Session,
  signer: Signer,
  token: Token,
  payments: Payment[],
  completeBy?: number,
): Promise<Order> {
  const nonce = crypto.randomUUID();
  const typed = privateSendTypedData({ sessionId: session.sessionId, nonce, token, payments, completeBy });
  const signature = await signer.signTypedData(typed);
  const raw = await post<unknown>(
    "/private-send",
    JSON.stringify({
      sessionId: session.sessionId,
      nonce,
      signature,
      chainId: CHAIN_ID,
      tokenAddress: typed.message.tokenAddress,
      recipients: typed.message.recipients.map((r) => ({ address: r.recipient, amount: r.amount.toString() })),
      ...(completeBy ? { txCompletionTime: completeBy } : {}),
    }),
  );
  return checkOrder(raw, payments);
}

export const orderStatus = (session: Session, orderId: string) =>
  get<OrderStatus>(session, "/private-send/:orderId", `/private-send/${encodeURIComponent(orderId)}`);

const isPart = (part: unknown) => typeof part === "object" && part !== null && "status" in part;

/** A hash alone is not proof of payment: a payout can be broadcast and still fail. */
export function progress({ status, scheduledTransactions: parts }: OrderStatus): Progress {
  const scheduledTransactions = Array.isArray(parts) ? parts.filter(isPart) : [];
  const paid = scheduledTransactions.flatMap((p) => (p.status === "completed" && p.txHash ? [p.txHash] : []));
  const total = scheduledTransactions.length;
  const done = scheduledTransactions.filter((p) => p.status === "completed").length;
  const lost = scheduledTransactions.filter((p) => p.status === "failed" || p.status === "deposit_failed").length;
  // One failed part does not end the order: the others can still be paid.
  const failed = status === "failed" || (lost > 0 && done + lost === total);
  return { state: failed ? "failed" : total > 0 && done === total ? "paid" : "waiting", paid, done, total };
}

type StuckBalances = { balances: { tokenAddress: string; sources: { kind: string; amount: string }[] }[] };

/** Funds that entered the pool but were not paid out, in the token's smallest unit. */
export async function stuckAmount(session: Session, token: Token): Promise<bigint> {
  const { balances } = await get<StuckBalances>(session, "/stuck-balances", "/stuck-balances", { chainId: String(CHAIN_ID) });
  return balances
    .filter((b) => b.tokenAddress.toLowerCase() === TOKENS[token].toLowerCase())
    .flatMap((b) => b.sources)
    .filter((source) => source.kind === "utxo")
    .reduce((sum, source) => sum + BigInt(source.amount), 0n);
}

/** Sends stuck funds back to the wallet that signs. */
export async function recoverStuck(session: Session, signer: Signer, token: Token): Promise<string[]> {
  const nonce = crypto.randomUUID();
  const typed = recoverTypedData({ sessionId: session.sessionId, nonce, token, recipient: signer.address });
  const signature = await signer.signTypedData(typed);
  const { tokenAddress, recipient, kind } = typed.message;
  const body = { sessionId: session.sessionId, nonce, signature, chainId: CHAIN_ID, tokenAddress, recipientAddress: recipient, kind };
  const { txHashes } = await post<{ txHashes?: unknown }>("/recover-stuck-balance", JSON.stringify(body)).catch((cause: unknown) => {
    if (cause instanceof Refusal || !(cause instanceof Error)) throw cause;
    throw new Error(`${cause.message} The money may have been sent back already, so look at your balance first.`);
  });
  return Array.isArray(txHashes) ? txHashes.filter((hash) => typeof hash === "string") : [];
}
