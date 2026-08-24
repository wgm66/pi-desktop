import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "@xterm/xterm/css/xterm.css";
import "./styles/globals.css";

const storedTheme = localStorage.getItem("pi-theme") || "aurora";
document.body.classList.add(`pi-theme-${storedTheme}`);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
