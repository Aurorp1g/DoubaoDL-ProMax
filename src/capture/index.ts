import type { CaptureDebugApi } from "@/types";
import { installNetworkCapture } from "./network";
import { installParseCapture } from "./parse";
import { store } from "./store";

let installed = false;

function exposeDebugApi() {
  if (typeof window === "undefined") return;
  if (window.__DD_CAPTURE__) return;

  const api = {
    stats: () => store.stats(),
    records: () => store.recordsSnapshot(),
    clear: () => store.clear(),
  } as CaptureDebugApi;

  Object.defineProperty(api, "activeConversationId", {
    enumerable: true,
    get: () => store.activeConversationId,
  });

  window.__DD_CAPTURE__ = api;
}

export function installCapture(): () => void {
  if (installed) return () => {};
  installed = true;

  const teardownNetwork = installNetworkCapture();
  const teardownParse = installParseCapture();
  exposeDebugApi();

  return () => {
    teardownNetwork();
    teardownParse();
    installed = false;
  };
}