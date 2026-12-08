import { describe, expect, it } from "vitest";
import type { ConvMessage } from "@/types";
import {
  SCOPE_AISPACE,
  SCOPE_ALL,
  SCOPE_CURRENT,
  aggregateConvOptions,
  matchesConvScope,
  resolveConvScope,
} from "./scope-filter";

const CONVERSATION_A = "38458669605048834";
const CONVERSATION_B = "11111111111111111";

function message(
  conversationId: string,
  options?: {
    source?: ConvMessage["source"];
    title?: string;
    createTime?: number;
    key?: string;
  },
): ConvMessage {
  return {
    source: options?.source ?? "conversation",
    index_in_conv: 1,
    bot_reply_message_id: "reply",
    tts_content: options?.title ?? "",
    conversation_id: conversationId,
    message_id: `m-${conversationId}`,
    create_time: options?.createTime ?? 1,
    creation: {
      creation_type: "image",
      image: {
        image_ori_raw: { url: `https://example.test/${conversationId}.jpeg` },
        key: options?.key ?? `key-${conversationId}`,
        gen_params: "",
      },
    },
  };
}

describe("四种作用域", () => {
  const current = message(CONVERSATION_A);
  const other = message(CONVERSATION_B);
  const aispace = message("", { source: "aispace" });

  it("all：包含全部对话，但排除我的创作", () => {
    expect(matchesConvScope(current, SCOPE_ALL, CONVERSATION_A)).toBe(true);
    expect(matchesConvScope(other, SCOPE_ALL, CONVERSATION_A)).toBe(true);
    expect(matchesConvScope(aispace, SCOPE_ALL, CONVERSATION_A)).toBe(false);
  });

  it("current：只包含当前会话", () => {
    expect(matchesConvScope(current, SCOPE_CURRENT, CONVERSATION_A)).toBe(true);
    expect(matchesConvScope(other, SCOPE_CURRENT, CONVERSATION_A)).toBe(false);
    expect(matchesConvScope(aispace, SCOPE_CURRENT, CONVERSATION_A)).toBe(false);
  });

  it("具体会话 ID：只包含该会话", () => {
    expect(matchesConvScope(current, CONVERSATION_A, CONVERSATION_B)).toBe(true);
    expect(matchesConvScope(other, CONVERSATION_A, CONVERSATION_B)).toBe(false);
    expect(matchesConvScope(aispace, CONVERSATION_A, CONVERSATION_B)).toBe(false);
  });

  it("aispace：只包含我的创作", () => {
    expect(matchesConvScope(aispace, SCOPE_AISPACE, CONVERSATION_A)).toBe(true);
    expect(matchesConvScope(current, SCOPE_AISPACE, CONVERSATION_A)).toBe(false);
  });

  it("current 在未识别到会话时退化为全部", () => {
    expect(resolveConvScope(SCOPE_CURRENT, null)).toBe(SCOPE_ALL);
    expect(resolveConvScope(SCOPE_CURRENT, undefined)).toBe(SCOPE_ALL);
    expect(matchesConvScope(other, SCOPE_CURRENT, null)).toBe(true);
  });

  it("会话切换后 current 跟随新会话", () => {
    expect(matchesConvScope(other, SCOPE_CURRENT, CONVERSATION_B)).toBe(true);
    expect(matchesConvScope(current, SCOPE_CURRENT, CONVERSATION_B)).toBe(false);
  });

  it("归属不明的记录不进入任何对话作用域", () => {
    const unknown = message("");

    expect(matchesConvScope(unknown, SCOPE_ALL, CONVERSATION_A)).toBe(false);
    expect(matchesConvScope(unknown, SCOPE_CURRENT, CONVERSATION_A)).toBe(false);
    expect(matchesConvScope(unknown, CONVERSATION_A, CONVERSATION_A)).toBe(false);
    expect(matchesConvScope(unknown, SCOPE_CURRENT, null)).toBe(false);
  });
});

describe("会话下拉聚合", () => {
  it("按 conversationId 聚合并统计数量", () => {
    const options = aggregateConvOptions([
      message(CONVERSATION_A, { title: "会话A", createTime: 100 }),
      message(CONVERSATION_A, { title: "", createTime: 200 }),
      message(CONVERSATION_B, { title: "会话B", createTime: 300 }),
    ]);

    expect(options).toHaveLength(2);
    expect(options[0]).toMatchObject({
      conversationId: CONVERSATION_B,
      title: "会话B",
      count: 1,
    });
    expect(options[1]).toMatchObject({
      conversationId: CONVERSATION_A,
      title: "会话A",
      count: 2,
      latestTime: 200,
    });
  });

  it("缺少标题时退化显示会话 ID，并排除我的创作", () => {
    const options = aggregateConvOptions([
      message(CONVERSATION_A),
      message("", { source: "aispace" }),
    ]);

    expect(options).toHaveLength(1);
    expect(options[0].title).toBe(CONVERSATION_A);
  });
});