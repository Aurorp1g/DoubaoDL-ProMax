import { describe, expect, it } from "vitest";
import type { CaptureRecord } from "@/types";
import { toConvMessage, toConvMessages } from "../adapter";

function record(overrides: Partial<CaptureRecord> = {}): CaptureRecord {
  return {
    url: "https://example.test/image.jpeg",
    key: "image-key",
    kind: "image",
    conversationId: "38458669605048834",
    messageId: "message-1",
    indexInConv: 2,
    prompt: "一只猫",
    conversationTitle: "会话标题",
    sources: ["network", "parsed"],
    firstSeenAt: 1791616320000,
    ...overrides,
  };
}

describe("adapter", () => {
  it("把图片记录转换为 ConvMessage", () => {
    const message = toConvMessage(record());

    expect(message).toMatchObject({
      source: "conversation",
      index_in_conv: 2,
      bot_reply_message_id: "message-1",
      tts_content: "会话标题",
      conversation_id: "38458669605048834",
      message_id: "message-1",
      create_time: 1791616320000,
      creation: {
        creation_type: "image",
        image: {
          image_ori_raw: { url: "https://example.test/image.jpeg" },
          key: "image-key",
          gen_params: "一只猫",
        },
      },
    });
  });

  it("视频记录保留 vid", () => {
    const message = toConvMessage(record({ kind: "video", vid: "vid-1" }));

    expect(message.creation.creation_type).toBe("video");
    expect(message.creation.vid).toBe("vid-1");
  });

  it("优先使用真实创建时间，缺失时回落到首次捕获时间", () => {
    expect(toConvMessage(record({ createTime: 1791000000000 })).create_time).toBe(
      1791000000000,
    );
    expect(toConvMessage(record()).create_time).toBe(1791616320000);
  });

  it("aispace 记录标记为 aispace 来源", () => {
    const message = toConvMessage(record({ nodeId: "node-1" }));

    expect(message.source).toBe("aispace");
    expect(message.creation.node_id).toBe("node-1");
  });

  it("缺失元数据时使用安全兜底", () => {
    const message = toConvMessage(
      record({
        conversationId: undefined,
        messageId: undefined,
        indexInConv: undefined,
        prompt: undefined,
        conversationTitle: undefined,
      }),
    );

    expect(message.conversation_id).toBe("");
    expect(message.message_id).toBe("image-key");
    expect(message.index_in_conv).toBe(1);
    expect(message.tts_content).toBe("");
    expect(message.creation.image.gen_params).toBe("");
  });

  it("批量转换保持顺序", () => {
    const messages = toConvMessages([
      record({ key: "a", url: "https://example.test/a.jpeg" }),
      record({ key: "b", url: "https://example.test/b.jpeg" }),
    ]);

    expect(messages.map((message) => message.creation.image.key)).toEqual(["a", "b"]);
  });
});