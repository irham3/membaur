import { useEffect, useState } from "react";
import { headBlock, readFlows, type Flow, type Token } from "./lib/sqd.ts";

export type Pool = { flows: Flow[]; fromTime: number; toTime: number; toBlock: number };
export type Freshness = "loading" | "topping-up" | "current" | "snapshot";

const NONE: Flow[] = [];
export const flowsOf = (pool: Pool | null, token: Token) => pool?.flows.filter((flow) => flow.token === token) ?? NONE;

const TOP_UP_LIMIT_MS = 25_000;

/** The committed snapshot shows at once; newer blocks are appended while the archive answers in time. */
export function useFlows() {
  const [pool, setPool] = useState<Pool | null>(null);
  const [freshness, setFreshness] = useState<Freshness>("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TOP_UP_LIMIT_MS);
    const load = async () => {
      const res = await fetch("flows.json", { signal: abort.signal }).catch(() => {
        throw new Error("Past payouts could not be loaded.");
      });
      if (!res.ok) throw new Error("The pool snapshot is missing. Run npm run snapshot.");
      let current = (await res.json()) as Pool;
      setPool(current);
      setFreshness("topping-up");
      try {
        const head = await headBlock(2, abort.signal);
        for await (const batch of readFlows(current.toBlock + 1, head, 2, abort.signal)) {
          current = { ...current, flows: [...current.flows, ...batch.flows], toBlock: batch.lastBlock, toTime: batch.lastTime };
          setPool(current);
        }
        setFreshness("current");
      } catch {
        setFreshness("snapshot");
      }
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
