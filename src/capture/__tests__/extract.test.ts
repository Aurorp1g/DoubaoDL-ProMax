import { describe, expect, it } from "vitest";
import {
  TextScanner,
  canonicalImageKey,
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

  it("响应里出现多个会话时不猜测归属", () => {
    const text = `{"conversation_id":"c1","conversation_id":"c2","image_ori_raw":{"url":"${RAW_URL}"}}`;
    const hits = extractHits(text);

    expect(hits).toHaveLength(1);
    expect(hits[0].conversationId).toBeUndefined();
  });

  it("同一会话 ID 重复出现仍可归属", () => {
    const text = `{"conversation_id":"c1","messages":[{"conversation_id":"c1","image_ori_raw":{"url":"${RAW_URL}"}}]}`;
    const hits = extractHits(text);

    expect(hits[0].conversationId).toBe("c1");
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

  it("抓取 cthumb 缩略图链接（非 image_ori_raw 字段）", () => {
    const thumbUrl =
      "https://p11-flow-imagex-sign.byteimg.com/tos-cn-i-a9rns2rl98/rc_gen_image/941c066071cd4969ba2984ac82c92a79.png~tplv-a9rns2rl98-cthumb_lwm3.png?lk3s=8e244e95&rcl=20261206131929532ABE4F95A16E79D4B1&rrcfp=9724f7de&x-expires=2111894431&x-signature=3jqUGNqTbGNLf7XSvMhR0ArPxLc%3D";
    const text = `{"message_id":"m1","image_thumb":{"url":"${thumbUrl}"}}`;
    const hits = extractHits(text);

    expect(hits).toHaveLength(1);
    expect(hits[0].url).toBe(thumbUrl);
    expect(hits[0].key).toBe("941c066071cd4969ba2984ac82c92a79");
    expect(isPreviewUrl(thumbUrl)).toBe(false);
  });

  it("抓取任意字段名下的 rc_gen_image 链接", () => {
    const text = `{"data":{"cover_url":"${RAW_URL}"}}`;
    const hits = extractHits(text);

    expect(hits).toHaveLength(1);
    expect(hits[0].url).toBe(RAW_URL);
  });

  it("canonicalImageKey 把 hash、URL 与解析层 key 归一为同一形态", () => {
    expect(canonicalImageKey("0123456789abcdef0123456789abcdef")).toBe(
      "rc_gen_image/0123456789abcdef0123456789abcdef",
    );
    expect(canonicalImageKey(RAW_URL)).toBe(
      "rc_gen_image/0123456789abcdef0123456789abcdef",
    );
    expect(canonicalImageKey("rc_gen_image/0123456789ABCDEF0123456789abcdef")).toBe(
      "rc_gen_image/0123456789abcdef0123456789abcdef",
    );
    expect(canonicalImageKey("k1")).toBe("k1");
    expect(canonicalImageKey(undefined)).toBeUndefined();
  });

  it("还原被 \\u0026 转义的查询参数", () => {
    const text = `{"url":"https:\\u002F\\u002Fp3.byteimg.com\\u002Frc_gen_image\\u002F0123456789abcdef0123456789abcdef.jpeg?a=1\\u0026b=2"}`;
    const hits = extractHits(text);

    expect(hits[0].url).toBe(
      "https://p3.byteimg.com/rc_gen_image/0123456789abcdef0123456789abcdef.jpeg?a=1&b=2",
    );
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

  it("会话 ID 被尾部窗口裁掉后仍能归属后续分块里的图片", () => {
    const scanner = new TextScanner(64);
    const padding = "x".repeat(200);

    expect(scanner.feed(`{"conversation_id":"c1","pad":"${padding}"}`)).toHaveLength(0);
    const hits = scanner.feed(`{"image_ori_raw":{"url":"${RAW_URL}"}}`);

    expect(hits).toHaveLength(1);
    expect(hits[0].conversationId).toBe("c1");
  });

  it("同一流里出现两个会话时不归属", () => {
    const scanner = new TextScanner(64);
    const padding = "x".repeat(200);

    scanner.feed(`{"conversation_id":"c1","pad":"${padding}"}`);
    const hits = scanner.feed(`{"conversation_id":"c2","image_ori_raw":{"url":"${RAW_URL}"}}`);

    expect(hits).toHaveLength(1);
    expect(hits[0].conversationId).toBeUndefined();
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