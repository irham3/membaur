// Everything the page asks of a browser wallet, apart from the order itself.
import {
  BaseError, createWalletClient, custom, erc20Abi, formatUnits, InsufficientFundsError, parseEther, publicActions, UserRejectedRequestError,
  type Address, type EIP1193Provider,
} from "viem";
import { bsc } from "./chain.ts";
import { CONTRACTS, DECIMALS, type Order, type Signer } from "./hinkal.ts";
import { TOKENS, type Token } from "./sqd.ts";

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

export type Funds = { token: bigint; gas: bigint };

/** Past deposits used up to 1.7M gas at up to 0.15 gwei. */
const GAS_RESERVE = parseEther("0.0004");

export const units = (value: bigint) => formatUnits(value, DECIMALS);
export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export const refused = (cause: unknown) => cause instanceof BaseError && cause.walk((e) => e instanceof UserRejectedRequestError) !== null;

const codeOf = (cause: unknown) => (cause instanceof BaseError ? cause.walk((e) => "code" in (e as object)) : cause) as { code?: unknown } | null;

const READ_MS = 20_000;

/** A read needs no answer from the payer, so it must not wait forever. */
export function inTime<T>(read: Promise<T>): Promise<T> {
  let timer = 0;
  const late = new Promise<never>((_, reject) => { timer = window.setTimeout(() => reject(new Error("Your wallet's network did not answer in time.")), READ_MS); });
  return Promise.race([read, late]).finally(() => clearTimeout(timer));
}

/** Errors this app words itself are plain `Error`s. Anything else is raw. */
const isOurs = (cause: unknown): cause is Error => cause instanceof Error && cause.name === "Error" && !("code" in cause);

/** What went wrong, in one line a payer can act on. The raw error goes to the console. */
export function explain(cause: unknown): string {
  if (refused(cause)) return "You refused this in the wallet.";
  if (codeOf(cause)?.code === -32002) return "Your wallet already has a request open. Open the wallet, answer it, then try again.";
  if (cause instanceof BaseError && cause.walk((e) => e instanceof InsufficientFundsError)) return "This wallet does not have enough BNB for gas. Send some BNB to it, then try again.";
  if (isOurs(cause)) return cause.message;
  console.error(cause);
  return "Your wallet or its network returned an error. Open the wallet, check its connection, then try again.";
}

/** Adds what happened to the money, unless the message already says so. */
export const withMoney = (text: string, money: string) => (/\b(sent|moved)\b/.test(text) ? text : `${text} ${money}`);

const NOWHERE = ["0x0000000000000000000000000000000000000000", "0x000000000000000000000000000000000000dEaD", ...Object.values(TOKENS), ...CONTRACTS].map((address) => address.toLowerCase());

/** Money sent to these is lost: nobody holds a key to them. */
export const isNobody = (address: string) => NOWHERE.includes(address.toLowerCase());

function transport() {
  if (!window.ethereum) throw new Error("No browser wallet found. Install one, then reload.");
  return custom(window.ethereum);
}

/** Opens the wallet and returns the account the user picks. */
export async function askForAccount(): Promise<Address> {
  const [address] = await createWalletClient({ chain: bsc, transport: transport() }).requestAddresses();
  if (!address) throw new Error("The wallet shared no account.");
  return address;
}

/** Does nothing when the wallet is already on BNB Chain. */
export async function switchToBnbChain() {
  const client = createWalletClient({ chain: bsc, transport: transport() });
  await client.switchChain({ id: bsc.id }).catch(async (cause: { code?: number }) => {
    if (refused(cause)) throw new Error("Membaur works on BNB Chain only. Allow the network change in your wallet, then try again.");
    if (cause.code !== 4902) throw cause;
    await client.addChain({ chain: bsc });
    await client.switchChain({ id: bsc.id });
  });
}

export function walletFor(address: Address) {
  const client = createWalletClient({ account: address, chain: bsc, transport: transport() }).extend(publicActions);
  const signer: Signer = {
    address,
    signMessage: (message) => client.signMessage({ message }),
    signTypedData: (data) => client.signTypedData(data),
  };
  return { client, signer };
}

export type Wallet = ReturnType<typeof walletFor>;

export async function readFunds({ client, signer }: Wallet, token: Token): Promise<Funds> {
  const [held, gas] = await inTime(Promise.all([
    client.readContract({ address: TOKENS[token], abi: erc20Abi, functionName: "balanceOf", args: [signer.address] }),
    client.getBalance({ address: signer.address }),
  ])).catch(() => {
    throw new Error("Your wallet could not read its balance on BNB Chain. Nothing was sent. Check its connection, then try again.");
  });
  return { token: held, gas };
}

/** What the pool may already take. Unreadable counts as nothing, which only costs one more approval. */
export const allowed = ({ client, signer }: Wallet, token: Token, spender: Address) =>
  inTime(client.readContract({ address: TOKENS[token], abi: erc20Abi, functionName: "allowance", args: [signer.address, spender] })).catch(() => 0n);

/** The first thing the wallet lacks for this deposit, or null. */
export function shortfall(funds: Funds, token: Token, needed: bigint) {
  if (funds.token < needed) return `This wallet holds ${units(funds.token)} ${token} and needs at least ${units(needed)}. Send ${token} to it on BNB Chain, or lower the amount.`;
  if (funds.gas < GAS_RESERVE) return `This wallet needs about ${units(GAS_RESERVE)} BNB for gas. Send BNB to it on BNB Chain.`;
  return null;
}

/** Runs the deposit without sending it. The wallet's node can lag a block behind the approval, so it retries. */
export async function rehearse({ client, signer }: Wallet, order: Order) {
  for (let attempt = 1; ; attempt++) {
    try {
      await inTime(client.call({ account: signer.address, to: order.tx.to, data: order.tx.data }));
      return;
    } catch {
      if (attempt === 4) throw new Error("A test run of the deposit failed, so it was not sent. Your funds are still in your wallet, and the approval stays until you use or revoke it.");
      await wait(1500);
    }
  }
}
