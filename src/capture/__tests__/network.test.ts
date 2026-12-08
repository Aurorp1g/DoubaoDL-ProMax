import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installNetworkCapture } from "../network";
import { store } from "../store";

const RAW_URL =
  "https://p3-flow-imagex-sign.byteimg.com/rc_gen_image/0123456789abcdef0123456789abcdef.jpeg";
const API_URL = "https://www.doubao.com/samantha/chat/completion";
const CONVERSATION_ID = "38458669605048834";

let teardown: (() => void) | null = null;

beforeEach(() => {
  store.clear();
  store.setActiveConversation(null);
});

afterEach(() => {
  teardown?.();
  teardown = null;
});

describe("网络层 fetch 捕获", () => {
  it("解析 JSON 响应并写入 store", async () => {
    const originalFetch = window.fetch;
    const payload = `{"conversation_id":"${CONVERSATION_ID}","image_ori_raw":{"url":"${RAW_URL}"}}`;
    const fetchMock = vi.fn(async () => new Response(payload, {
      headers: { "content-type": "application/json" },
    }));

    window.fetch = fetchMock as unknown as typeof window.fetch;
    teardown = installNetworkCapture();

    const response = await fetch(API_URL, {
      method: "POST",
      body: JSON.stringify({ conversation_id: CONVERSATION_ID }),
    });
    await response.text();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const records = store.recordsSnapshot();
    expect(records).toHaveLength(1);
    expect(records[0].url).toBe(RAW_URL);
    expect(records[0].conversationId).toBe(CONVERSATION_ID);
    expect(records[0].sources).toEqual(["network"]);

    window.fetch = originalFetch;
  });

  it("请求体中的 conversation_id 立即成为当前会话", async () => {
    const originalFetch = window.fetch;
    const fetchMock = vi.fn(async () => new Response("{}", {
      headers: { "content-type": "application/json" },
    }));

    window.fetch = fetchMock as unknown as typeof window.fetch;
    teardown = installNetworkCapture();

    void fetch(API_URL, {
      method: "POST",
      body: JSON.stringify({ conversation_id: CONVERSATION_ID }),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(store.activeConversationId).toBe(CONVERSATION_ID);
    window.fetch = originalFetch;
  });

  it("非 API 请求不触发解析", async () => {
    const originalFetch = window.fetch;
    const fetchMock = vi.fn(async () => new Response(`{"url":"${RAW_URL}"}`));

    window.fetch = fetchMock as unknown as typeof window.fetch;
    teardown = installNetworkCapture();

    await fetch("https://p3.byteimg.com/static/a.json");
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(store.stats().total).toBe(0);
    window.fetch = originalFetch;
  });

  it("非 API 路径的豆包 JSON 响应也会扫描", async () => {
    const originalFetch = window.fetch;
    const thumbUrl =
      "https://p11-flow-imagex-sign.byteimg.com/tos-cn-i-a9rns2rl98/rc_gen_image/941c066071cd4969ba2984ac82c92a79.png~tplv-a9rns2rl98-cthumb_lwm3.png?lk3s=8e244e95";
    const payload = `{"conversation_id":"${CONVERSATION_ID}","image_thumb":{"url":"${thumbUrl}"}}`;
    const fetchMock = vi.fn(async () => new Response(payload, {
      headers: { "content-type": "application/json" },
    }));

    window.fetch = fetchMock as unknown as typeof window.fetch;
    teardown = installNetworkCapture();

    await fetch("https://www.doubao.com/alice/some/new/path", { method: "POST" });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const records = store.recordsSnapshot();
    expect(records).toHaveLength(1);
    expect(records[0].url).toBe(thumbUrl);
    expect(records[0].key).toBe("rc_gen_image/941c066071cd4969ba2984ac82c92a79");

    window.fetch = originalFetch;
  });

  it("SSE 流式响应逐块捕获且不重复", async () => {
    const originalFetch = window.fetch;
    const full = `data: {"image_ori_raw":{"url":"${RAW_URL}"}}\n\n`;
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(full.slice(0, 60)));
        controller.enqueue(encoder.encode(full.slice(60)));
        controller.close();
      },
    });

    const fetchMock = vi.fn(async () => new Response(stream, {
      headers: { "content-type": "text/event-stream" },
    }));

    window.fetch = fetchMock as unknown as typeof window.fetch;
    teardown = installNetworkCapture();

    const response = await fetch(API_URL, { method: "POST" });
    const reader = response.body!.getReader();
    while (!(await reader.read()).done) {
      // 消费页面自身的流
    }
    await new Promise((resolve) => setTimeout(resolve, 0));

    const records = store.recordsSnapshot();
    expect(records).toHaveLength(1);
    expect(records[0].url).toBe(RAW_URL);

    window.fetch = originalFetch;
  });
});

describe("网络层 XHR 捕获", () => {
  it("解析 XHR 文本响应并归因会话", async () => {
    const originalXhr = window.XMLHttpRequest;
    const payload = `{"conversation_id":"${CONVERSATION_ID}","image_ori_raw":{"url":"${RAW_URL}"}}`;

    class FakeXhr {
      responseType = "";
      responseText = "";
      private listeners: Record<string, Array<() => void>> = {};

      open(_method: string, _url: string) {}

      send(_body?: unknown) {
        this.responseText = payload;
        queueMicrotask(() => {
          for (const listener of this.listeners.load ?? []) listener();
        });
      }

      addEventListener(type: string, listener: () => void) {
        (this.listeners[type] ??= []).push(listener);
      }
    }

    window.XMLHttpRequest = FakeXhr as unknown as typeof XMLHttpRequest;
    teardown = installNetworkCapture();

    const xhr = new XMLHttpRequest();
    xhr.open("POST", API_URL);
    xhr.send(JSON.stringify({ conversation_id: CONVERSATION_ID }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    const records = store.recordsSnapshot();
    expect(records).toHaveLength(1);
    expect(records[0].url).toBe(RAW_URL);
    expect(records[0].conversationId).toBe(CONVERSATION_ID);
    expect(store.activeConversationId).toBe(CONVERSATION_ID);

    window.XMLHttpRequest = originalXhr;
  });
});

describe("重复安装保护", () => {
  it("installNetworkCapture 重复调用不会重复包装", () => {
    teardown = installNetworkCapture();
    const second = installNetworkCapture();

    expect(typeof second).toBe("function");
    second();
  });
});