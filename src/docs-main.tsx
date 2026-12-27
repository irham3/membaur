import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import OrderCheck from "./components/OrderCheck.tsx";

const place = document.getElementById("try-check");
if (!place) throw new Error("Missing #try-check");
createRoot(place).render(
  <StrictMode>
    <OrderCheck />
  </StrictMode>,
);
