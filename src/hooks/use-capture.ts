import { useEffect, useState } from "react";
import type { ConvMessage } from "@/types";
import { toConvMessages } from "@/capture/adapter";
import { store } from "@/capture/store";

interface CaptureSnapshot {
  version: number;
  messages: ConvMessage[];
}

function readSnapshot(): CaptureSnapshot {
  return { version: store.version, messages: toConvMessages(store.recordsSnapshot()) };
}

/**
 * 订阅捕获层，把合并后的记录转换为面板数据。
 * 以 store.version 判断是否真的变化，避免节流通知造成无意义重渲染。
 */
export function useCaptureMessages(): ConvMessage[] {
  const [snapshot, setSnapshot] = useState<CaptureSnapshot>(readSnapshot);

  useEffect(
    () =>
      store.subscribe(() => {
        setSnapshot((prev) => {
          const next = readSnapshot();
          return next.version === prev.version ? prev : next;
        });
      }),
    [],
  );

  return snapshot.messages;
}