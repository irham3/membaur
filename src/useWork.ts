import { useCallback, useEffect, useRef } from "react";

/** Tells work that outlives a render whether to go on. It ends when the component leaves the page or `stop` is called. */
export function useWork() {
  const live = useRef(true), wanted = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  return {
    isOpen: useCallback(() => live.current, []),
    goesOn: useCallback(() => live.current && wanted.current, []),
    begin: useCallback(() => { wanted.current = true; }, []),
    stop: useCallback(() => { wanted.current = false; }, []),
  };
}
