import { useEffect, useState } from "react";
import { store } from "@/capture/store";

/**
 * 订阅捕获层的当前会话 ID，供面板作用域过滤使用。
 */
export function useActiveConversation(): string | null {
  const [conversationId, setConversationId] = useState<string | null>(
    () => store.activeConversationId,
  );

  useEffect(
    () =>
      store.subscribe(() => {
        setConversationId(store.activeConversationId);
      }),
    [],
  );

  return conversationId;
}