import type { ConvMessage } from "@/types";

export const SCOPE_ALL = "-1";
export const SCOPE_CURRENT = "current";
export const SCOPE_AISPACE = "aispace";

/**
 * 将作用域解析为具体会话 ID。
 * current 未解析到会话时退化为全部，避免面板空白。
 */
export function resolveConvScope(
  scope: string,
  activeConversationId?: string | null,
): string {
  if (scope === SCOPE_CURRENT) {
    return activeConversationId ? activeConversationId : SCOPE_ALL;
  }
  return scope;
}

export function matchesConvScope(
  message: ConvMessage,
  scope: string,
  activeConversationId?: string | null,
) {
  const resolved = resolveConvScope(scope, activeConversationId);
  if (resolved === SCOPE_AISPACE) return message.source === "aispace";
  if (message.source === "aispace") return false;
  // 归属不明的记录（侧边栏列表、我的创作首页等响应的封面图）不属于任何对话，
  // 连「所有对话」也不能收，否则会混进与当前对话无关的图片。
  if (!message.conversation_id) return false;
  if (resolved === SCOPE_ALL) return true;
  return message.conversation_id === resolved;
}

export interface ConvOption {
  conversationId: string;
  title: string;
  count: number;
  latestTime: number;
}

/**
 * 按 conversation_id 聚合会话下拉项，标题取首个非空文案。
 */
export function aggregateConvOptions(messages: ConvMessage[]): ConvOption[] {
  const map = new Map<string, ConvOption>();

  for (const message of messages) {
    if (message.source === "aispace") continue;
    const conversationId = message.conversation_id;
    if (!conversationId) continue;

    const existing = map.get(conversationId);
    const title = (message.tts_content || "").trim();
    const time = message.create_time || 0;

    if (!existing) {
      map.set(conversationId, {
        conversationId,
        title: title || conversationId,
        count: 1,
        latestTime: time,
      });
      continue;
    }

    existing.count += 1;
    existing.latestTime = Math.max(existing.latestTime, time);
    if (existing.title === conversationId && title) existing.title = title;
  }

  return Array.from(map.values()).sort((a, b) => b.latestTime - a.latestTime);
}