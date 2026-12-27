import { useEffect, useState } from "react";
import { headBlock, readFlows, type Flow, type Token } from "./lib/sqd.ts";

export type Pool = { flows: Flow[]; fromTime: number; toTime: number; toBlock: number };
export type Freshness = "loading" | "topping-up" | "current" | "snapshot";

const NONE: Flow[] = [];
export const flowsOf = (pool: Pool | null, token: Token) => pool?.flows.filter((flow) => flow.token === token) ?? NONE;

const TOP_UP_LIMIT_MS = 25_000;
const REFRESH_MS = 5 * 60_000;
const RETRY_MS = 60_000;

/** Adds the blocks since `pool` was read. Blocks that arrived before a failure are kept through `onPool`. */
async function topUp(pool: Pool, onPool: (pool: Pool) => void, stop: AbortSignal) {
  const signal = AbortSignal.any([stop, AbortSignal.timeout(TOP_UP_LIMIT_MS)]);
  let current = pool;
  const head = await headBlock(2, signal);
  for await (const batch of readFlows(current.toBlock + 1, head, 2, signal)) {
    const flows = batch.flows.length ? [...current.flows, ...batch.flows] : current.flows;
    current = { ...current, flows, toBlock: batch.lastBlock, toTime: batch.lastTime };
    onPool(current);
  }
}

/** The committed snapshot shows at once. Newer blocks are added then, and again while the page stays open. */
export function useFlows() {
  const [pool, setPool] = useState<Pool | null>(null);
  const [freshness, setFreshness] = useState<Freshness>("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    let timer = 0;
    const load = async () => {
      const res = await fetch("flows.json", { signal: abort.signal }).catch(() => {
        throw new Error("Past payouts could not be loaded.");
      });
      if (!res.ok) throw new Error("Past payouts could not be loaded.");
      let current = (await res.json()) as Pool;
      setPool(current);
      const refresh = async () => {
        let fresh = true;
        if (!document.hidden) {
          setFreshness("topping-up");
          fresh = await topUp(current, (next) => { current = next; setPool(next); }, abort.signal).then(() => true, () => false);
          if (abort.signal.aborted) return;
          setFreshness(fresh ? "current" : "snapshot");
        }
        timer = window.setTimeout(refresh, fresh && !document.hidden ? REFRESH_MS : RETRY_MS);
      };
      await refresh();
    };
    load().catch((cause: unknown) => {
      if (!abort.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause));
    });
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, []);

  return { pool, freshness, error };
}
