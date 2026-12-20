import "@fontsource/atkinson-hyperlegible-next/latin-400.css";
import "@fontsource/atkinson-hyperlegible-next/latin-600.css";
import "@fontsource/atkinson-hyperlegible-mono/latin-400.css";
import { SmoothScroll } from "./motion/SmoothScroll.tsx";
import "lenis/dist/lenis.css";
import { MotionConfig, useReducedMotion } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles.css";

function Root() {
  const reduced = useReducedMotion();
  return (
    <MotionConfig reducedMotion="user">
      {!reduced && <SmoothScroll />}
      <App />
    </MotionConfig>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");
createRoot(root).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
