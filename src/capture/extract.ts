import type { MediaKind } from "@/types";

export interface RawHit {
  url: string;
  kind: MediaKind;
  key?: string;
  vid?: string;
  conversationId?: string;
}

const IMAGE_PATTERNS: RegExp[] = [
  /"[^"]*"\s*:\s*"([^"]*rc_gen_image[^"]+)"/g,
  /"image_ori_raw[^"]*"\s*:\s*"([^"]*rc_gen_image[^"]+)"/g,
  /"image_ori_raw"\s*:\s*\{[^{}]*?"url"\s*:\s*"([^"]+)"/g,
  /"image_ori_raw"\s*:\s*\{\s*"url"\s*:\s*"([^"]+)"/g,
];

const VIDEO_PATTERN =
  /"vid"\s*:\s*"([^"]+)"[\s\S]{0,3000}?"image_thumb"\s*:\s*\{\s*"url"\s*:\s*"([^"]+)"/g;

const CONVERSATION_ID_PATTERN = /"conversation_id"\s*:\s*"([^"]+)"/g;
const CONVERSATION_NAME_PATTERN = /"conversation_name"\s*:\s*"([^"]+)"/g;
const IMAGE_KEY_PATTERN = /rc_gen_image\/([a-f0-9]{32})/i;
const BARE_IMAGE_KEY_PATTERN = /^[a-f0-9]{32}$/i;

const PREVIEW_TOKENS = ["watermark", "downsize", "image_pre"];

const API_HOST_PATTERN = /doubao\.com|dola\.com/;
const API_PATH_HINTS = ["/samantha/", "/alice/", "/api/", "/v1/", "/chat/", "/completion"];
const STATIC_EXTENSION_PATTERN = /\.(png|jpg|jpeg|webp|gif|svg|mp4|m3u8|css|js|woff2?|ttf)$/i;

export function unescapeUrl(url: string): string {
  return url
    .replace(/\\u002F/g, "/")
    .replace(/\\\//g, "/")
    .replace(/\\u0026/g, "&")
    .replace(/\\u003D/g, "=")
    .replace(/\\u003F/g, "?")
    .replace(/\\u0025/g, "%")
    .replace(/\\u0023/g, "#");
}

export function isPreviewUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return PREVIEW_TOKENS.some((token) => lower.includes(token));
}

/**
 * 缩略图（cthumb 等模板）分辨率低于原图，合并时应让位给原图。
 */
export function isThumbnailUrl(url: string): boolean {
  return /cthumb|thumbnail|_thumb/i.test(url);
}

export function extractImageKey(url: string): string | undefined {
  const match = IMAGE_KEY_PATTERN.exec(url);
  return match ? match[1] : undefined;
}

/**
 * 统一图片 key 形态。解析层拿到的 key 形如 `rc_gen_image/<hash>`，
 * 网络层只能从 URL 里取到 `<hash>`，两种形态不归一就永远合并不到一起，
 * 同一张图会被拆成「原图」与「缩略图」两条记录。
 */
export function canonicalImageKey(value: string | undefined | null): string | undefined {
  if (!value) return undefined;
  const match = IMAGE_KEY_PATTERN.exec(value);
  if (match) return `rc_gen_image/${match[1].toLowerCase()}`;
  if (BARE_IMAGE_KEY_PATTERN.test(value)) return `rc_gen_image/${value.toLowerCase()}`;
  return value;
}

export function isCanonicalImageKey(value: string | undefined | null): boolean {
  return Boolean(value && /^rc_gen_image\/[a-f0-9]{32}$/i.test(value));
}

export function isApiUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl, "https://www.doubao.com/");
  } catch {
    return false;
  }
  if (STATIC_EXTENSION_PATTERN.test(parsed.pathname)) return false;
  if (!API_HOST_PATTERN.test(parsed.hostname)) return false;
  return API_PATH_HINTS.some((hint) => parsed.pathname.includes(hint));
}

/**
 * 是否为豆包/Dola 自有域名（API 与页面资源都来自这里）。
 */
export function isDoubaoHost(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    return API_HOST_PATTERN.test(new URL(rawUrl, "https://www.doubao.com/").hostname);
  } catch {
    return false;
  }
}

/**
 * 静态资源请求不参与扫描，避免读取图片/字体等大响应。
 */
export function isStaticAssetUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    return STATIC_EXTENSION_PATTERN.test(new URL(rawUrl, "https://www.doubao.com/").pathname);
  } catch {
    return false;
  }
}

function collectMatches(text: string, patterns: RegExp[]): string[] {
  const out: string[] = [];
  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      if (match[1]) out.push(match[1]);
    }
  }
  return out;
}

function firstMatch(text: string, pattern: RegExp): string | undefined {
  pattern.lastIndex = 0;
  const match = pattern.exec(text);
  return match?.[1];
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

export function extractConversationIdFromText(text: string): string | undefined {
  if (!text) return undefined;
  return firstMatch(text, CONVERSATION_ID_PATTERN);
}

function collectConversationIds(text: string): string[] {
  return collectMatches(text, [CONVERSATION_ID_PATTERN]);
}

/**
 * 响应体里同时出现多个会话（会话列表、我的创作等）时无法确定归属，
 * 此时宁可不归属也不要错挂到别的会话上。
 */
export function extractUniqueConversationIdFromText(text: string): string | undefined {
  if (!text) return undefined;
  const ids = collectConversationIds(text);
  const distinct = new Set(ids);
  return distinct.size === 1 ? ids[0] : undefined;
}

export function extractConversationNameFromText(text: string): string | undefined {
  if (!text) return undefined;
  return firstMatch(text, CONVERSATION_NAME_PATTERN);
}

export function extractHits(text: string): RawHit[] {
  if (!text) return [];
  const conversationId = extractUniqueConversationIdFromText(text);
  const hits: RawHit[] = [];
  const seen = new Set<string>();

  for (const rawUrl of collectMatches(text, IMAGE_PATTERNS)) {
    const url = unescapeUrl(rawUrl);
    if (!url || seen.has(url) || !isHttpUrl(url) || isPreviewUrl(url)) continue;
    seen.add(url);
    hits.push({ url, kind: "image", key: extractImageKey(url), conversationId });
  }

  VIDEO_PATTERN.lastIndex = 0;
  let videoMatch: RegExpExecArray | null;
  while ((videoMatch = VIDEO_PATTERN.exec(text)) !== null) {
    const vid = videoMatch[1];
    const coverUrl = unescapeUrl(videoMatch[2]);
    if (!vid || !coverUrl || seen.has(coverUrl)) continue;
    seen.add(coverUrl);
    hits.push({ url: coverUrl, kind: "video", vid, conversationId });
  }

  return hits;
}

export function extractConversationIdFromBody(body: unknown): string | undefined {
  if (!body) return undefined;
  if (typeof body === "string") {
    const match = body.match(/"conversation_id"\s*:\s*"([^"]+)"/);
    return match?.[1];
  }
  if (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) {
    return body.get("conversation_id") ?? undefined;
  }
  return undefined;
}

/**
 * 流式响应扫描器：保留尾部窗口，避免 URL 被分块切断后漏抓。
 */
export class TextScanner {
  private buffer = "";
  private seen = new Set<string>();
  private conversationIds = new Set<string>();
  private readonly tailSize: number;

  constructor(tailSize = 2048) {
    this.tailSize = tailSize;
  }

  /**
   * 流式响应会被尾部窗口裁掉旧内容，会话 ID 必须跨分块累积，
   * 出现多个不同会话 ID 时视为归属不明。
   */
  private resolveConversationId(hit: RawHit): string | undefined {
    if (this.conversationIds.size > 1) return undefined;
    return hit.conversationId ?? this.conversationIds.values().next().value;
  }

  feed(chunk: string): RawHit[] {
    if (!chunk) return [];
    this.buffer += chunk;
    for (const id of collectConversationIds(this.buffer)) {
      this.conversationIds.add(id);
    }
    const fresh: RawHit[] = [];
    for (const hit of extractHits(this.buffer)) {
      if (this.seen.has(hit.url)) continue;
      this.seen.add(hit.url);
      fresh.push({ ...hit, conversationId: this.resolveConversationId(hit) });
    }
    if (this.buffer.length > this.tailSize * 2) {
      const tail = this.buffer.slice(-this.tailSize);
      const boundary = tail.search(/[\n}]/);
      this.buffer = boundary >= 0 ? tail.slice(boundary) : tail;
    }
    return fresh;
  }

  reset() {
    this.buffer = "";
    this.seen.clear();
    this.conversationIds.clear();
  }
}