import type { CaptureRecord, ConvMessage } from "@/types";

/**
 * 把捕获记录转换为面板使用的 ConvMessage。
 * 保持 ConvMessage 结构不变，面板组件与既有单测零改动接入。
 */
export function toConvMessage(record: CaptureRecord): ConvMessage {
  const isAispace = Boolean(record.nodeId);

  return {
    source: isAispace ? "aispace" : "conversation",
    index_in_conv: record.indexInConv ?? 1,
    bot_reply_message_id: record.messageId ?? record.key,
    tts_content: record.conversationTitle ?? record.prompt ?? "",
    conversation_id: record.conversationId ?? "",
    message_id: record.messageId ?? record.key,
    create_time: record.createTime ?? record.firstSeenAt,
    creation: {
      creation_type: record.kind,
      image: {
        image_ori_raw: { url: record.url },
        key: record.key,
        gen_params: record.prompt ?? "",
      },
      vid: record.vid,
      node_id: record.nodeId,
    },
  };
}

export function toConvMessages(records: CaptureRecord[]): ConvMessage[] {
  return records.map(toConvMessage);
}