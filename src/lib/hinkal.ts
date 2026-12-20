// Hinkal REST API, EIP-712 mode: the wallet signs the exact recipients and amounts of every send.
// https://hinkal.io/docs/hinkal-api-api-reference-private-send
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { getAddress, parseUnits, type Address, type Hex, type TypedDataDomain } from "viem";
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
export type Session = { sessionId: string; secretKey: Uint8Array };
export type Signer = {
  address: Address;
  signMessage: (message: string) => Promise<Hex>;
  signTypedData: (data: ReturnType<typeof privateSendTypedData>) => Promise<Hex>;
};

export const requestSignature = (payload: string, secretKey: Uint8Array) =>
  bytesToHex(secp256k1.sign(utf8ToBytes(payload), secretKey));

export const sessionMessage = (sessionId: string, publicKey: string) =>
  `Authorize Hinkal session\nSession ID: ${sessionId}\nPublic Key: ${publicKey}`;

export const recipientUnits = (payments: Payment[]) =>
  payments
    .map((p) => ({ recipient: getAddress(p.address), amount: parseUnits(p.amount.toFixed(6), DECIMALS) }))
    .sort((a, b) => (a.recipient.toLowerCase() < b.recipient.toLowerCase() ? -1 : 1));

type SendRequest = { sessionId: string; nonce: string; token: Token; payments: Payment[]; completeBy?: number };

export function privateSendTypedData({ sessionId, nonce, token, payments, completeBy }: SendRequest) {
  const domain: TypedDataDomain = { name: "Hinkal Enclave", chainId: CHAIN_ID };
  return {
    domain,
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

async function read<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => null)) as (T & { success?: boolean; error?: string }) | null;
  if (!res.ok || !body || body.success === false) throw new Error(body?.error ?? `Hinkal answered ${res.status}`);
  return body;
}

const post = <T>(path: string, body: string, headers: Record<string, string> = {}) =>
  fetch(API + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body }).then(read<T>);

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
  fee: string;
  txData: { to: string; data: string; value?: string; chainId?: number };
};

/** Rejects any order that would move more than asked, or through an unknown contract. */
export function checkOrder(raw: RawOrder, payments: Payment[]): Order {
  const known = new Set(CONTRACTS.map((c) => c.toLowerCase()));
  const { to, data, value, chainId } = raw.txData;
  if (!known.has(to.toLowerCase()) || !known.has(raw.approvalAddress.toLowerCase())) {
    throw new Error("The order points at a contract Hinkal does not publish for BNB Chain. Nothing was signed.");
  }
  if (BigInt(value ?? "0") !== 0n || (chainId !== undefined && chainId !== CHAIN_ID)) {
    throw new Error("The order asks for BNB or another chain. Nothing was signed.");
  }
  const asked = recipientUnits(payments).reduce((sum, r) => sum + r.amount, 0n);
  const amountIn = BigInt(raw.amountIn);
  const ceiling = asked + asked / 100n + parseUnits("2", DECIMALS);
  if (amountIn < asked || amountIn > ceiling) {
    throw new Error("The deposit amount is outside what you asked for plus fees. Nothing was signed.");
  }
  return {
    orderId: raw.orderId,
    approvalAddress: getAddress(raw.approvalAddress),
    amountIn,
    fee: BigInt(raw.fee),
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
  const raw = await post<RawOrder>(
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

export async function orderStatus(session: Session, orderId: string): Promise<OrderStatus> {
  const query = new URLSearchParams({ sessionId: session.sessionId, nonce: crypto.randomUUID() }).toString();
  const signature = requestSignature(`GET /private-send/:orderId\n${query}`, session.secretKey);
  const res = await fetch(`${API}/private-send/${encodeURIComponent(orderId)}?${query}`, {
    headers: { "x-hinkal-request-signature": signature },
  });
  return read<OrderStatus>(res);
}
