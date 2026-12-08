import type { ConvMessage } from "@/types";

const THUMBNAIL_PATTERN = /cthumb|thumbnail|_thumb/i;

/**
 * 同一条资源的身份：优先用图片 key，缺失时退回原图 URL。
 * 捕获层已按 key 合并，这里再做一次展示层去重，
 * 防止 key 形态异常时同一张图被渲染成两条（其中一条是加载失败的缩略图）。
 */
function mediaIdentity(message: ConvMessage): string | undefined {
  const creation = message.creation;
  if (!creation) return undefined;
  const key = creation.image?.key;
  if (key) return `key:${key}`;
  const url = creation.image?.image_ori_raw?.url;
  return url ? `url:${url}` : undefined;
}

/**
 * 同 key 的多条记录里，优先保留信息更完整、地址更接近原图的那条。
 */
function score(message: ConvMessage): number {
  const url = message.creation?.image?.image_ori_raw?.url ?? "";
  let value = 0;
  if (!THUMBNAIL_PATTERN.test(url)) value += 4;
  if (message.create_time) value += 4;
  if (message.creation?.image?.gen_params) value += 2;
  if (message.tts_content) value += 1;
  return value;
}

export function dedupeConvs(messages: ConvMessage[]): ConvMessage[] {
  const entries = new Map<string, { index: number; message: ConvMessage; score: number }>();
  const passthrough: ConvMessage[] = [];
  const passthroughIndexes: number[] = [];

  messages.forEach((message, index) => {
    const identity = mediaIdentity(message);
    if (!identity) {
      passthrough.push(message);
      passthroughIndexes.push(index);
      return;
    }

    const existing = entries.get(identity);
    const currentScore = score(message);
    if (!existing) {
      entries.set(identity, { index, message, score: currentScore });
      return;
    }
    if (currentScore > existing.score) {
      existing.message = message;
      existing.score = currentScore;
    }
  });

  const merged: { index: number; message: ConvMessage }[] = [
    ...passthrough.map((message, i) => ({ index: passthroughIndexes[i], message })),
    ...Array.from(entries.values(), (entry) => ({
      index: entry.index,
      message: entry.message,
    })),
  ];

  return merged.sort((a, b) => a.index - b.index).map((entry) => entry.message);
}