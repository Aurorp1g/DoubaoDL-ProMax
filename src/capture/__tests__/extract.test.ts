import { describe, expect, it } from "vitest";
import {
  TextScanner,
  extractConversationIdFromBody,
  extractConversationIdFromText,
  extractHits,
  extractImageKey,
  isApiUrl,
  isPreviewUrl,
  unescapeUrl,
} from "../extract";

const RAW_URL =
  "https://p3-flow-imagex-sign.byteimg.com/rc_gen_image/0123456789abcdef0123456789abcdef.jpeg?~tplv-a.jpeg";
const PREVIEW_URL =
  "https://p3-flow-imagex-sign.byteimg.com/rc_gen_image/0123456789abcdef0123456789abcdef.jpeg?~tplv-a-downsize_watermark.jpeg";

describe("extractHits", () => {
  it("抓取 image_ori_raw 中的原图并排除预览图", () => {
    const text = `{"image_ori_raw":{"url":"${RAW_URL}"},"image_preview":{"url":"${PREVIEW_URL}"}}`;
    const hits = extractHits(text);

    expect(hits).toHaveLength(1);
    expect(hits[0].url).toBe(RAW_URL);
    expect(hits[0].kind).toBe("image");
    expect(hits[0].key).toBe("0123456789abcdef0123456789abcdef");
  });

  it("识别 downsize / watermark 预览参数为预览图", () => {
    expect(isPreviewUrl(PREVIEW_URL)).toBe(true);
    expect(isPreviewUrl(RAW_URL)).toBe(false);
  });

  it("同时提取会话 ID", () => {
    const text = `{"conversation_id":"38458669605048834","image_ori_raw":{"url":"${RAW_URL}"}}`;
    const hits = extractHits(text);

    expect(hits[0].conversationId).toBe("38458669605048834");
  });

  it("提取视频 vid 与封面", () => {
    const text = `{"vid":"v0abc123","cover":{"key":"ck1","image_thumb":{"url":"https://p3.byteimg.com/cover.jpeg"}}}`;
    const hits = extractHits(text);
    const video = hits.find((hit) => hit.kind === "video");

    expect(video?.vid).toBe("v0abc123");
    expect(video?.url).toBe("https://p3.byteimg.com/cover.jpeg");
  });

  it("还原被转义的斜杠", () => {
    const text = `{"image_ori_raw":{"url":"https:\\/\\/p3.byteimg.com\\/rc_gen_image\\/0123456789abcdef0123456789abcdef.jpeg"}}`;
    const hits = extractHits(text);

    expect(hits[0].url).toBe(
      "https://p3.byteimg.com/rc_gen_image/0123456789abcdef0123456789abcdef.jpeg",
    );
  });

  it("忽略不含 rc_gen_image 的普通 url", () => {
    const text = `{"url":"https://p3.byteimg.com/static/logo.png"}`;
    expect(extractHits(text)).toHaveLength(0);
  });
});

describe("TextScanner", () => {
  it("跨分块拼接被切断的 URL", () => {
    const scanner = new TextScanner();
    const full = `{"image_ori_raw":{"url":"${RAW_URL}"}}`;
    const splitAt = full.indexOf("rc_gen_image") + 5;

    const first = scanner.feed(full.slice(0, splitAt));
    const second = scanner.feed(full.slice(splitAt));

    expect(first).toHaveLength(0);
    expect(second).toHaveLength(1);
    expect(second[0].url).toBe(RAW_URL);
  });

  it("同一 URL 重复到达只返回一次", () => {
    const scanner = new TextScanner();
    const text = `{"image_ori_raw":{"url":"${RAW_URL}"}}`;

    expect(scanner.feed(text)).toHaveLength(1);
    expect(scanner.feed(text)).toHaveLength(0);
  });
});

describe("extractConversationIdFromBody", () => {
  it("从 JSON 字符串请求体提取", () => {
    expect(
      extractConversationIdFromBody('{"conversation_id":"38458669605048834"}'),
    ).toBe("38458669605048834");
  });

  it("从 URLSearchParams 提取", () => {
    const body = new URLSearchParams({ conversation_id: "abc" });
    expect(extractConversationIdFromBody(body)).toBe("abc");
  });

  it("无会话信息时返回 undefined", () => {
    expect(extractConversationIdFromBody("{}")).toBeUndefined();
    expect(extractConversationIdFromBody(null)).toBeUndefined();
  });
});

describe("isApiUrl", () => {
  it("匹配豆包接口地址", () => {
    expect(isApiUrl("https://www.doubao.com/samantha/aispace/homepage")).toBe(true);
    expect(isApiUrl("/samantha/chat/completion")).toBe(true);
  });

  it("排除图片等静态资源", () => {
    expect(isApiUrl("https://p3-flow-imagex-sign.byteimg.com/rc_gen_image/a.jpeg")).toBe(false);
    expect(isApiUrl("https://www.doubao.com/static/logo.png")).toBe(false);
  });
});

describe("工具函数", () => {
  it("unescapeUrl 还原斜杠", () => {
    expect(unescapeUrl("a\\/b\\/c")).toBe("a/b/c");
  });

  it("extractImageKey 提取 32 位十六进制 ID", () => {
    expect(extractImageKey(RAW_URL)).toBe("0123456789abcdef0123456789abcdef");
    expect(extractImageKey("https://x.com/other.jpeg")).toBeUndefined();
  });

  it("extractConversationIdFromText 提取会话 ID", () => {
    expect(extractConversationIdFromText('{"conversation_id":"xyz"}')).toBe("xyz");
    expect(extractConversationIdFromText("{}")).toBeUndefined();
  });
});