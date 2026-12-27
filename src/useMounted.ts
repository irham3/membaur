import { useCallback, useEffect, useRef } from "react";

/** Tells work that outlives a component whether it is still on the page. */
export function useMounted() {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  return useCallback(() => mounted.current, []);
}
