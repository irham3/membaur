// Usage: npm run snapshot -- [days]. Writes public/flows.json.
import { writeFile } from "node:fs/promises";
import { blockTime, headBlock, readFlows, type Flow } from "../src/lib/sqd.ts";

const ATTEMPTS = 80;
const SLICES = 6;
const OUT = new URL("../public/flows.json", import.meta.url);
const days = Number(process.argv[2] ?? 14);

const head = await headBlock(ATTEMPTS);
const now = await blockTime(head, ATTEMPTS);
const probe = 100_000;
const blockSeconds = (now - (await blockTime(head - probe, ATTEMPTS))) / probe;
const first = Math.round(head - (days * 86400) / blockSeconds);
const fromTime = await blockTime(first, ATTEMPTS);

// The archive serves a few thousand blocks per request, so read several slices at once.
const size = Math.ceil((head - first + 1) / SLICES);
let covered = 0;
const slices = await Promise.all(
  Array.from({ length: SLICES }, async (_, i) => {
    const from = first + i * size;
    const flows: Flow[] = [];
    let done = from;
    for await (const batch of readFlows(from, Math.min(head, from + size - 1), ATTEMPTS)) {
      flows.push(...batch.flows);
      covered += batch.lastBlock - done;
      done = batch.lastBlock;
      process.stdout.write(`\r${((covered / (head - first)) * 100).toFixed(1)}%   `);
    }
    if (done < Math.min(head, from + size - 1)) throw new Error(`Slice ${i} stopped early at block ${done}`);
    return flows;
  }),
);

const flows = slices.flat();
await writeFile(OUT, `${JSON.stringify({ fromTime, toTime: now, toBlock: head, flows })}\n`);
console.log(`\nwrote ${flows.length} flows`);
