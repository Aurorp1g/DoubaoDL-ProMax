import type { MediaKind } from "@/types";
import {
  TextScanner,
  extractConversationIdFromBody,
  extractImageKey,
  isApiUrl,
  type RawHit,
} from "./extract";
import { store } from "./store";

const INSTALL_FLAG = "__DD_NETWORK_INSTALLED__";

interface RequestMeta {
  url: string;
  conversationId?: string;
}

interface FeedContext {
  conversationId?: string;
  kindHint: MediaKind;
}

function resolveUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (typeof URL !== "undefined" && input instanceof URL) return input.href;
  if (typeof Request !== "undefined" && input instanceof Request) return input.url;
  return "";
}

function readTextDecoder(chunk: Uint8Array, decoder: TextDecoder): string {
  return decoder.decode(chunk, { stream: true });
}

function feedHits(hits: RawHit[], context: FeedContext) {
  for (const hit of hits) {
    store.upsert({
      url: hit.url,
      kind: context.kindHint ?? hit.kind,
      source: "network",
      key: hit.key ?? extractImageKey(hit.url),
      vid: hit.vid,
      conversationId: context.conversationId ?? hit.conversationId,
    });
  }
}

async function inspectResponse(response: Response, context: FeedContext) {
  const scanner = new TextScanner();
  const contentType = response.headers?.get?.("content-type") ?? "";
  const isStream =
    contentType.includes("event-stream") || contentType.includes("ndjson");

  if (isStream && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) feedHits(scanner.feed(readTextDecoder(value, decoder)), context);
    }
    feedHits(scanner.feed(decoder.decode()), context);
    return;
  }

  feedHits(scanner.feed(await response.text()), context);
}

function inspectXhrText(text: string, context: FeedContext) {
  if (!text) return;
  feedHits(new TextScanner().feed(text), context);
}

function patchFetch(): () => void {
  const originalFetch = window.fetch;
  window.fetch = function patchedFetch(
    input: RequestInfo | URL,
    init?: RequestInit,
  ) {
    const meta: RequestMeta = {
      url: resolveUrl(input),
      conversationId: extractConversationIdFromBody(init?.body),
    };
    if (meta.conversationId) store.setActiveConversation(meta.conversationId);

    const promise = originalFetch.call(this, input, init);

    if (isApiUrl(meta.url)) {
      promise
        .then((response) => {
          const context: FeedContext = {
            conversationId: meta.conversationId,
            kindHint: "image",
          };
          try {
            const clone = response.clone();
            void inspectResponse(clone, context).catch(() => {
              // 读取失败不影响页面自身请求
            });
          } catch {
            // clone 失败时放弃本条响应
          }
          return response;
        })
        .catch(() => {
          // 原始请求失败，无需处理
        });
    }

    return promise;
  } as typeof window.fetch;

  return () => {
    window.fetch = originalFetch;
  };
}

function patchXhr(): () => void {
  const Xhr = window.XMLHttpRequest;
  const originalOpen = Xhr.prototype.open;
  const originalSend = Xhr.prototype.send;
  const metas = new WeakMap<XMLHttpRequest, RequestMeta>();

  Xhr.prototype.open = function patchedOpen(
    method: string,
    url: string | URL,
    ...rest: unknown[]
  ) {
    metas.set(this, { url: String(url) });
    return (originalOpen as (...args: unknown[]) => void).apply(this, [
      method,
      url,
      ...rest,
    ]);
  } as typeof Xhr.prototype.open;

  Xhr.prototype.send = function patchedSend(body?: Document | XMLHttpRequestBodyInit | null) {
    const meta = metas.get(this);
    if (meta) {
      const conversationId = extractConversationIdFromBody(body);
      if (conversationId) {
        meta.conversationId = conversationId;
        store.setActiveConversation(conversationId);
      }
      if (isApiUrl(meta.url)) {
        this.addEventListener("load", () => {
          try {
            const responseType = this.responseType;
            if (responseType !== "" && responseType !== "text") return;
            inspectXhrText(this.responseText, {
              conversationId: meta.conversationId,
              kindHint: "image",
            });
          } catch {
            // 读取失败时静默
          }
        });
      }
    }
    return (originalSend as (body?: unknown) => void).apply(this, [body]);
  } as typeof Xhr.prototype.send;

  return () => {
    Xhr.prototype.open = originalOpen;
    Xhr.prototype.send = originalSend;
  };
}

export function installNetworkCapture(): () => void {
  const flagHost = window as unknown as Record<string, unknown>;
  if (flagHost[INSTALL_FLAG]) return () => {};
  flagHost[INSTALL_FLAG] = true;

  const teardowns = [patchFetch(), patchXhr()];

  return () => {
    teardowns.forEach((teardown) => teardown());
    flagHost[INSTALL_FLAG] = false;
  };
}