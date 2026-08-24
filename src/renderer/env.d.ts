import type { PiAPI } from "../preload/index";

declare global {
  interface Window {
    pi: PiAPI;
  }
}
