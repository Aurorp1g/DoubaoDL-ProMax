const ROUTE_CONVERSATION_PATTERN = /\/chat\/([^/?#]+)/;

export function parseConversationIdFromRoute(
  url: string = typeof location !== "undefined" ? location.href : "",
): string | undefined {
  if (!url) return undefined;
  const match = ROUTE_CONVERSATION_PATTERN.exec(url);
  return match?.[1];
}

/**
 * 监听路由变化，把当前会话 ID 同步给捕获层。
 * 仅路由带 ID 时才上报，避免首页把已有会话清空。
 */
export function installRouteWatcher(
  onChange: (conversationId: string) => void,
): () => void {
  if (typeof window === "undefined" || typeof history === "undefined") {
    return () => {};
  }

  const apply = () => {
    const conversationId = parseConversationIdFromRoute();
    if (conversationId) onChange(conversationId);
  };

  const originalPushState = history.pushState;
  const originalReplaceState = history.replaceState;

  history.pushState = function (...args: Parameters<History["pushState"]>) {
    const result = originalPushState.apply(this, args);
    apply();
    return result;
  };

  history.replaceState = function (...args: Parameters<History["replaceState"]>) {
    const result = originalReplaceState.apply(this, args);
    apply();
    return result;
  };

  window.addEventListener("popstate", apply);
  apply();

  return () => {
    history.pushState = originalPushState;
    history.replaceState = originalReplaceState;
    window.removeEventListener("popstate", apply);
  };
}