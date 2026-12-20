// USDT and USDC transfers into and out of Hinkal's BNB pool, read from the SQD public archive.
// Counterparty addresses are deliberately dropped.
export type Token = "USDT" | "USDC";
export type Flow = { t: number; dir: "in" | "out"; token: Token; amount: number; tx: string };

export const POOL = "0x7cb60446d7635c68edf1c568cac74a1f98c1cfa4";
export const TOKENS = {
  USDT: "0x55d398326f99059fF775485246999027B3197955",
  USDC: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d",
} as const satisfies Record<Token, `0x${string}`>;

const BASE = "https://portal.sqd.dev/datasets/binance-mainnet";
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const PADDED_POOL = `0x${"0".repeat(24)}${POOL.slice(2)}`;
const BY_ADDRESS = new Map(Object.entries(TOKENS).map(([name, address]) => [address.toLowerCase(), name as Token]));
const BUSY = [429, 503, 529];

type Block = {
  header: { number: number; timestamp: number };
  logs?: { address: string; topics: string[]; data: string; transactionHash: string }[];
};

export type Batch = { flows: Flow[]; lastBlock: number; lastTime: number };

async function call(path: string, body: unknown, attempts: number, signal?: AbortSignal): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(BASE + path, {
      signal,
      ...(body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
    });
    if (res.ok) return res;
    if (attempt >= attempts || !BUSY.includes(res.status)) throw new Error(`Archive answered ${res.status}`);
    await new Promise((resolve) => setTimeout(resolve, Math.min(attempt * 400, 3000)));
  }
}

export async function headBlock(attempts: number, signal?: AbortSignal): Promise<number> {
  const head = (await (await call("/head", null, attempts, signal)).json()) as { number: number };
  return head.number;
}

export async function blockTime(number: number, attempts: number): Promise<number> {
  const query = { type: "evm", fromBlock: number, toBlock: number, includeAllBlocks: true, fields: { block: { timestamp: true } } };
  const line = (await (await call("/stream", query, attempts)).text()).split("\n")[0] ?? "";
  return (JSON.parse(line) as Block).header.timestamp;
}

export function parseBlock(block: Block): Flow[] {
  return (block.logs ?? []).flatMap((log) => {
    const token = BY_ADDRESS.get(log.address.toLowerCase());
    if (!token) return [];
    return {
      t: block.header.timestamp,
      dir: log.topics[2] === PADDED_POOL ? "in" : "out",
      token,
      amount: Number(BigInt(log.data) / 10n ** 12n) / 1e6,
      tx: log.transactionHash,
    } satisfies Flow;
  });
}

export async function* readFlows(from: number, to: number, attempts: number, signal?: AbortSignal): AsyncGenerator<Batch> {
  const address = Object.values(TOKENS).map((value) => value.toLowerCase());
  let next = from;
  while (next <= to) {
    const query = {
      type: "evm",
      fromBlock: next,
      toBlock: to,
      logs: [
        { address, topic0: [TRANSFER], topic2: [PADDED_POOL] },
        { address, topic0: [TRANSFER], topic1: [PADDED_POOL] },
      ],
      fields: { block: { number: true, timestamp: true }, log: { address: true, topics: true, data: true, transactionHash: true } },
    };
    const lines = (await (await call("/stream", query, attempts, signal)).text()).split("\n").filter(Boolean);
    if (lines.length === 0) return;
    const blocks = lines.map((line) => JSON.parse(line) as Block);
    const last = blocks.at(-1);
    if (!last) return;
    const lastBlock = last.header.number;
    yield { flows: blocks.flatMap(parseBlock), lastBlock, lastTime: last.header.timestamp };
    next = lastBlock + 1;
  }
}
