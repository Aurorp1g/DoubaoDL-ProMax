import {
  canonicalImageKey,
  isCanonicalImageKey,
  isThumbnailUrl,
} from "./extract";
import type {
  CaptureDebugCounters,
  CaptureRecord,
  CaptureSource,
  CaptureStats,
  MediaKind,
} from "@/types";

export interface CaptureHit {
  url: string;
  kind: MediaKind;
  source: CaptureSource;
  key?: string;
  conversationId?: string;
  messageId?: string;
  indexInConv?: number;
  prompt?: string;
  conversationTitle?: string;
  vid?: string;
  nodeId?: string;
  createTime?: number;
}

export interface UpsertResult {
  record: CaptureRecord;
  isNew: boolean;
  isNewSource: boolean;
}

const MAX_RECORDS = 2000;
const NOTIFY_THROTTLE_MS = 100;

export class CaptureStore {
  private records: CaptureRecord[] = [];
  private byUrl = new Map<string, CaptureRecord>();
  private byKey = new Map<string, CaptureRecord>();
  private byVid = new Map<string, CaptureRecord>();
  private listeners = new Set<() => void>();
  private notifyTimer: ReturnType<typeof setTimeout> | null = null;
  private _activeConversationId: string | null = null;
  private _routeConversationId: string | null = null;
  private _version = 0;
  private counters: CaptureDebugCounters = {
    apiResponses: 0,
    chunks: 0,
    parseCalls: 0,
    parseScanned: 0,
  };

  get version(): number {
    return this._version;
  }

  get activeConversationId(): string | null {
    return this._activeConversationId;
  }

  countApiResponse() {
    this.counters.apiResponses += 1;
  }

  countChunk(count = 1) {
    this.counters.chunks += count;
  }

  countParseCall(scanned: boolean) {
    this.counters.parseCalls += 1;
    if (scanned) this.counters.parseScanned += 1;
  }

  debugSnapshot(): CaptureDebugCounters {
    return { ...this.counters };
  }

  /**
   * 路由（地址栏）是当前会话的唯一权威来源。
   * 请求体里的 conversation_id 只用于记录归属，不得改写已有路由会话，
   * 否则侧边栏/预取等请求会把「当前对话」切到别的会话。
   */
  setRouteConversation(id: string | null | undefined) {
    const next = id || null;
    if (next === this._routeConversationId) return;
    this._routeConversationId = next;
    if (next) this.applyActiveConversation(next);
  }

  setActiveConversation(id: string | null | undefined, origin: "route" | "request" = "route") {
    const next = id || null;
    if (origin === "request" && next && this._routeConversationId && next !== this._routeConversationId) {
      return;
    }
    this.applyActiveConversation(next);
  }

  private applyActiveConversation(next: string | null) {
    if (next === this._activeConversationId) return;
    this._activeConversationId = next;
    this.scheduleNotify();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  upsert(hit: CaptureHit): UpsertResult | null {
    if (!hit.url) return null;
    const key = canonicalImageKey(hit.key ?? hit.url);
    let target = this.byUrl.get(hit.url);
    if (!target && key) target = this.byKey.get(key);
    if (!target && hit.vid) target = this.byVid.get(hit.vid);
    const isNew = !target;
    let isNewSource = true;

    if (!target) {
      target = {
        url: hit.url,
        key: key ?? hit.url,
        kind: hit.kind,
        sources: [hit.source],
        firstSeenAt: Date.now(),
      };
      this.applyMetadata(target, hit);
      this.records.push(target);
      this.trim();
    } else {
      isNewSource = !target.sources.includes(hit.source);
      this.merge(target, hit, key);
    }

    this.byUrl.set(target.url, target);
    this.byKey.set(target.key, target);
    if (target.vid) this.byVid.set(target.vid, target);
    this._version += 1;
    this.scheduleNotify();
    return { record: target, isNew, isNewSource };
  }

  stats(): CaptureStats {
    const byConversation: Record<string, number> = {};
    const bySource: Record<string, number> = {};
    for (const record of this.records) {
      const conversationId = record.conversationId ?? "unknown";
      byConversation[conversationId] = (byConversation[conversationId] ?? 0) + 1;
      for (const source of record.sources) {
        bySource[source] = (bySource[source] ?? 0) + 1;
      }
    }
    return { total: this.records.length, byConversation, bySource };
  }

  recordsSnapshot(): CaptureRecord[] {
    return this.records.map((record) => ({
      ...record,
      sources: [...record.sources],
    }));
  }

  clear() {
    this.records = [];
    this.byUrl.clear();
    this.byKey.clear();
    this.byVid.clear();
    this._version += 1;
    this.scheduleNotify();
  }

  private merge(target: CaptureRecord, hit: CaptureHit, key?: string) {
    if (!target.sources.includes(hit.source)) {
      target.sources.push(hit.source);
    }

    // 优先保留规范化后的图片 key，URL 兜底 key 与非法形态都要被替换
    if (key && key !== target.key && (target.key === target.url || !isCanonicalImageKey(target.key))) {
      this.byKey.delete(target.key);
      target.key = key;
    }

    if (hit.url !== target.url && shouldReplaceUrl(target.url, hit.url)) {
      this.byUrl.delete(target.url);
      target.url = hit.url;
    }

    if (hit.kind === "video") target.kind = "video";

    this.applyMetadata(target, hit);
  }

  private applyMetadata(target: CaptureRecord, hit: CaptureHit) {
    target.conversationId ??= hit.conversationId;
    target.messageId ??= hit.messageId;
    target.indexInConv ??= hit.indexInConv;
    target.prompt ??= hit.prompt;
    target.conversationTitle ??= hit.conversationTitle;
    target.vid ??= hit.vid;
    target.nodeId ??= hit.nodeId;
    target.createTime ??= hit.createTime;
  }

  private trim() {
    while (this.records.length > MAX_RECORDS) {
      const removed = this.records.shift();
      if (!removed) break;
      if (this.byUrl.get(removed.url) === removed) this.byUrl.delete(removed.url);
      if (this.byKey.get(removed.key) === removed) this.byKey.delete(removed.key);
      if (removed.vid && this.byVid.get(removed.vid) === removed) this.byVid.delete(removed.vid);
    }
  }

  private scheduleNotify() {
    if (this.listeners.size === 0 || this.notifyTimer) return;
    this.notifyTimer = setTimeout(() => {
      this.notifyTimer = null;
      for (const listener of this.listeners) {
        try {
          listener();
        } catch {
          // 忽略单个订阅者异常，避免阻断其余通知
        }
      }
    }, NOTIFY_THROTTLE_MS);
  }
}

export const store = new CaptureStore();

/**
 * 原图优先：已有原图时不要被后到的缩略图覆盖；同为缩略图或同为原图时取最新。
 */
function shouldReplaceUrl(current: string, next: string): boolean {
  return !(isThumbnailUrl(current) === false && isThumbnailUrl(next) === true);
}