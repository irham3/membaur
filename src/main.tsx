import "@fontsource-variable/geologica";
import "@fontsource-variable/red-hat-mono";
import "lenis/dist/lenis.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Landing } from "./Landing.tsx";
import { Rescue } from "./components/Rescue.tsx";
import { movedTo } from "./lib/plan.ts";
import "./styles.css";

/** Links made before the app had its own page point here. */
function forward() {
  const next = movedTo(location.hash);
  if (next) location.replace(next);
  return next !== null;
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");
addEventListener("hashchange", forward);
if (!forward()) {
  createRoot(root).render(
    <StrictMode>
      <Rescue>
        <Landing />
      </Rescue>
    </StrictMode>,
  );
}
