import type { MediaKind } from "@/types";

export interface RawHit {
  url: string;
  kind: MediaKind;
  key?: string;
  vid?: string;
  conversationId?: string;
}

const IMAGE_PATTERNS: RegExp[] = [
  /"image_ori_raw"\s*:\s*\{\s*"url"\s*:\s*"([^"]+)"/g,
  /"image_ori_raw"\s*:\s*\{[^{}]*?"url"\s*:\s*"([^"]+)"/g,
  /"url"\s*:\s*"([^"]*rc_gen_image[^"]*)"/g,
];

const VIDEO_PATTERN =
  /"vid"\s*:\s*"([^"]+)"[\s\S]{0,3000}?"image_thumb"\s*:\s*\{\s*"url"\s*:\s*"([^"]+)"/g;

const CONVERSATION_ID_PATTERN = /"conversation_id"\s*:\s*"([^"]+)"/g;
const CONVERSATION_NAME_PATTERN = /"conversation_name"\s*:\s*"([^"]+)"/g;
const IMAGE_KEY_PATTERN = /rc_gen_image\/([a-f0-9]{32})/i;

const PREVIEW_TOKENS = ["watermark", "downsize", "image_pre"];

const API_HOST_PATTERN = /doubao\.com|dola\.com/;
const API_PATH_HINTS = ["/samantha/", "/alice/", "/api/", "/v1/", "/chat/", "/completion"];
const STATIC_EXTENSION_PATTERN = /\.(png|jpg|jpeg|webp|gif|svg|mp4|m3u8|css|js|woff2?|ttf)$/i;

export function unescapeUrl(url: string): string {
  return url.replace(/\\u002F/g, "/").replace(/\\\//g, "/");
}

export function isPreviewUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return PREVIEW_TOKENS.some((token) => lower.includes(token));
}

export function extractImageKey(url: string): string | undefined {
  const match = IMAGE_KEY_PATTERN.exec(url);
  return match ? match[1] : undefined;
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

export function extractConversationIdFromText(text: string): string | undefined {
  if (!text) return undefined;
  return firstMatch(text, CONVERSATION_ID_PATTERN);
}

export function extractConversationNameFromText(text: string): string | undefined {
  if (!text) return undefined;
  return firstMatch(text, CONVERSATION_NAME_PATTERN);
}

export function extractHits(text: string): RawHit[] {
  if (!text) return [];
  const conversationId = extractConversationIdFromText(text);
  const hits: RawHit[] = [];
  const seen = new Set<string>();

  for (const rawUrl of collectMatches(text, IMAGE_PATTERNS)) {
    const url = unescapeUrl(rawUrl);
    if (!url || seen.has(url) || isPreviewUrl(url)) continue;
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
  private readonly tailSize: number;

  constructor(tailSize = 2048) {
    this.tailSize = tailSize;
  }

  feed(chunk: string): RawHit[] {
    if (!chunk) return [];
    this.buffer += chunk;
    const fresh: RawHit[] = [];
    for (const hit of extractHits(this.buffer)) {
      if (this.seen.has(hit.url)) continue;
      this.seen.add(hit.url);
      fresh.push(hit);
    }
    if (this.buffer.length > this.tailSize * 2) {
      this.buffer = this.buffer.slice(-this.tailSize);
    }
    return fresh;
  }

  reset() {
    this.buffer = "";
    this.seen.clear();
  }
}