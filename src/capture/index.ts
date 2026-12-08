import type { CaptureDebugApi } from "@/types";
import { installNetworkCapture } from "./network";
import { installParseCapture } from "./parse";
import { installRouteWatcher } from "./route";
import { store } from "./store";

let installed = false;

function exposeDebugApi() {
  if (typeof window === "undefined") return;
  if (window.__DD_CAPTURE__) return;

  const api = {
    stats: () => store.stats(),
    records: () => store.recordsSnapshot(),
    debug: () => store.debugSnapshot(),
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
  const teardownRoute = installRouteWatcher((conversationId) =>
    store.setActiveConversation(conversationId),
  );
  exposeDebugApi();

  return () => {
    teardownNetwork();
    teardownParse();
    teardownRoute();
    installed = false;
  };
}