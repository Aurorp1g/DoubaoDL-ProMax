import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  configureParse,
  installParseCapture,
  subscribeParsedMessages,
} from "../parse";
import { store } from "../store";

const URL_A = "https://p3.byteimg.com/rc_gen_image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpeg";
const URL_B = "https://p3.byteimg.com/rc_gen_image/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpeg";
const CONVERSATION_ID = "38458669605048834";

let teardown: (() => void) | null = null;
let unsubscribe: (() => void) | null = null;

function setup(parseOptions?: Parameters<typeof configureParse>[0]) {
  teardown = installParseCapture();
  configureParse(parseOptions ?? {});
}

beforeEach(() => {
  store.clear();
  store.setActiveConversation(null);
});

afterEach(() => {
  unsubscribe?.();
  unsubscribe = null;
  teardown?.();
  teardown = null;
});

function imageCreation(key: string, url: string, prompt = "") {
  return {
    image: {
      key,
      image_ori_raw: { url },
      gen_params: { prompt },
    },
  };
}

describe("实时对话解析", () => {
  it("同一 message_id 的流式增量能捕获新增图片", () => {
    setup();
    const messages: any[] = [];
    unsubscribe = subscribeParsedMessages((list) => messages.push(...list));

    const first = {
      message_id: "m1",
      creations: [imageCreation("k1", URL_A, "一只猫")],
    };
    JSON.parse(JSON.stringify(first));

    const second = {
      message_id: "m1",
      creations: [
        imageCreation("k1", URL_A, "一只猫"),
        imageCreation("k2", URL_B, "一只狗"),
      ],
    };
    JSON.parse(JSON.stringify(second));

    expect(messages).toHaveLength(2);
    expect(store.recordsSnapshot()).toHaveLength(2);

    const recordA = store.recordsSnapshot().find((item) => item.url === URL_A);
    expect(recordA?.key).toBe("k1");
    expect(recordA?.prompt).toBe("一只猫");
    expect(recordA?.sources).toEqual(["parsed"]);
  });

  it("重复解析同一份数据不会重复上报", () => {
    setup();
    const callback = vi.fn();
    unsubscribe = subscribeParsedMessages(callback);

    const payload = {
      message_id: "m1",
      creations: [imageCreation("k1", URL_A)],
    };
    JSON.parse(JSON.stringify(payload));
    JSON.parse(JSON.stringify(payload));

    expect(callback).toHaveBeenCalledTimes(1);
    expect(store.stats().total).toBe(1);
  });

  it("creation 只有缩略图时回退到缩略图链接", () => {
    setup();
    unsubscribe = subscribeParsedMessages(() => {});
    const thumbUrl =
      "https://p11-flow-imagex-sign.byteimg.com/tos-cn-i-a9rns2rl98/rc_gen_image/941c066071cd4969ba2984ac82c92a79.png~tplv-a9rns2rl98-cthumb_lwm3.png?lk3s=8e244e95";

    JSON.parse(
      JSON.stringify({
        message_id: "m1",
        creations: [
          {
            image: {
              key: "k1",
              image_thumb: { url: thumbUrl },
              gen_params: { prompt: "一只猫" },
            },
          },
        ],
      }),
    );

    const record = store.recordsSnapshot()[0];
    expect(record.url).toBe(thumbUrl);
    expect(record.key).toBe("k1");
    expect(record.prompt).toBe("一只猫");
  });

  it("A 先到 B 后到时补全 parsed 来源与元数据", () => {
    store.upsert({ url: URL_A, kind: "image", source: "network" });
    setup();
    const callback = vi.fn();
    unsubscribe = subscribeParsedMessages(callback);

    JSON.parse(
      JSON.stringify({
        message_id: "m1",
        conversation_id: CONVERSATION_ID,
        creations: [
          imageCreation("rc_gen_image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", URL_A, "提示词"),
        ],
      }),
    );

    const record = store.recordsSnapshot()[0];
    expect(record.sources).toEqual(["network", "parsed"]);
    expect(record.key).toBe("rc_gen_image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    expect(record.prompt).toBe("提示词");
    expect(record.messageId).toBe("m1");
    expect(callback).toHaveBeenCalledTimes(1);
  });
});

describe("历史消息解析", () => {
  it("流式响应只带根级 conversation_id 时仍归属当前会话", () => {
    setup();
    unsubscribe = subscribeParsedMessages(() => {});

    JSON.parse(
      JSON.stringify({
        conversation_id: CONVERSATION_ID,
        message_id: "m1",
        creations: [imageCreation("k1", URL_A)],
      }),
    );

    const record = store.recordsSnapshot()[0];
    expect(record.conversationId).toBe(CONVERSATION_ID);
    expect(record.messageId).toBe("m1");
  });

  it("messages 元素缺少 conversation_id 时回退到根级会话", () => {
    setup();
    unsubscribe = subscribeParsedMessages(() => {});

    JSON.parse(
      JSON.stringify({
        data: {
          conversation_id: CONVERSATION_ID,
          messages: [
            {
              message_id: "m1",
              creations: [imageCreation("k1", URL_A, "一只猫")],
            },
          ],
        },
      }),
    );

    const record = store.recordsSnapshot()[0];
    expect(record.conversationId).toBe(CONVERSATION_ID);
    expect(record.prompt).toBe("一只猫");
  });

  it("从 messages 数组提取会话、序号与创建时间", () => {
    setup();
    const history = {
      data: {
        messages: [
          {
            conversation_id: CONVERSATION_ID,
            message_id: "m1",
            index_in_conv: "8",
            create_time: "1791616320",
            bot_reply_message_id: "reply-1",
            tts_content: "生成了一张图",
            creations: [imageCreation("k1", URL_A, "一只猫")],
          },
        ],
      },
    };
    const callback = vi.fn();
    unsubscribe = subscribeParsedMessages(callback);

    JSON.parse(JSON.stringify(history));

    const record = store.recordsSnapshot()[0];
    expect(record.url).toBe(URL_A);
    expect(record.conversationId).toBe(CONVERSATION_ID);
    expect(record.messageId).toBe("m1");
    expect(record.indexInConv).toBe(8);
    expect(record.sources).toEqual(["parsed"]);
    expect(callback.mock.calls[0][0][0].create_time).toBe(1791616320000);
  });

  it("rich_media_layout_block 中的视频按 vid 捕获", () => {
    setup();
    const response = {
      downlink_body: {
        pull_singe_chain_downlink_body: {
          messages: [
            {
              conversation_id: "conversation-1",
              message_id: "message-1",
              index_in_conv: "3",
              create_time: "1791616320",
              content_block: [
                {
                  block_type: 10084,
                  content: {
                    rich_media_layout_block: {
                      media: [
                        {
                          creation: {
                            video: {
                              vid: "video-vid",
                              download_url: "https://example.test/direct.mp4",
                              cover: {
                                key: "cover-key",
                                image_thumb: { url: "https://example.test/cover.jpg" },
                              },
                            },
                          },
                        },
                      ],
                    },
                  },
                },
              ],
            },
          ],
        },
      },
    };
    unsubscribe = subscribeParsedMessages(() => {});

    JSON.parse(JSON.stringify(response));

    const record = store.recordsSnapshot()[0];
    expect(record.kind).toBe("video");
    expect(record.vid).toBe("video-vid");
    expect(record.url).toBe("https://example.test/cover.jpg");
    expect(record.conversationId).toBe("conversation-1");
  });

  it("aispace 响应按节点类型区分图片与视频", () => {
    setup();
    const response = {
      data: {
        path: [{ name: "我的创作", content: { directory_type: 5 } }],
        children: [
          {
            id: "image-node",
            node_type: 4,
            key: "image-key",
            conversation_id: CONVERSATION_ID,
            create_time: 100,
            node_cover: { thumbnail_view: { cover_url: "https://example.test/i.jpg" } },
          },
          {
            id: "video-node",
            node_type: 6,
            key: "video-vid",
            conversation_id: CONVERSATION_ID,
            create_time: 200,
            node_cover: { list_view: { cover_url: "https://example.test/v.jpg" } },
          },
        ],
      },
    };
    unsubscribe = subscribeParsedMessages(() => {});

    JSON.parse(JSON.stringify(response));

    const records = store.recordsSnapshot();
    expect(records).toHaveLength(2);
    expect(records[0].kind).toBe("image");
    expect(records[0].nodeId).toBe("image-node");
    expect(records[1].kind).toBe("video");
    expect(records[1].vid).toBe("video-vid");
    expect(records.every((item) => item.sources[0] === "parsed")).toBe(true);
  });
});

describe("show_raw 与 15 秒视频", () => {
  it("开启 show_raw 时原地改写预览图地址", () => {
    setup({ getShowRaw: () => true });
    const payload = {
      message_id: "m1",
      creations: [
        {
          image: {
            key: "k1",
            image_ori_raw: { url: URL_A },
            image_preview: { url: "https://example.test/preview-watermark.jpeg" },
            gen_params: { prompt: "" },
          },
        },
      ],
    };

    const parsed = JSON.parse(JSON.stringify(payload));

    expect(parsed.creations[0].image.image_preview.url).toBe(URL_A);
  });

  it("未配置开关时默认按开启处理", () => {
    setup();
    const payload = {
      message_id: "m1",
      creations: [
        {
          image: {
            key: "k1",
            image_ori_raw: { url: URL_A },
            image_preview: { url: "https://example.test/preview-watermark.jpeg" },
            gen_params: { prompt: "" },
          },
        },
      ],
    };

    const parsed = JSON.parse(JSON.stringify(payload));

    expect(parsed.creations[0].image.image_preview.url).toBe(URL_A);
  });

  it("嵌套在 content_block 里的图片也会被改写", () => {
    setup({ getShowRaw: () => true });
    const payload = {
      message_id: "m1",
      content_block: [
        {
          block_type: 1000,
          content: {
            rich_media_layout_block: {
              image: {
                key: "k2",
                image_ori_raw: { url: URL_A },
                image_thumb: { url: "https://example.test/thumb-watermark.jpeg" },
              },
            },
          },
        },
      ],
    };

    const parsed = JSON.parse(JSON.stringify(payload));

    expect(parsed.content_block[0].content.rich_media_layout_block.image.image_thumb.url).toBe(
      URL_A,
    );
  });

  it("关闭 show_raw 时保持原样", () => {
    setup({ getShowRaw: () => false });
    const payload = {
      message_id: "m1",
      creations: [
        {
          image: {
            key: "k1",
            image_ori_raw: { url: URL_A },
            image_preview: { url: "https://example.test/preview-watermark.jpeg" },
          },
        },
      ],
    };

    const parsed = JSON.parse(JSON.stringify(payload));

    expect(parsed.creations[0].image.image_preview.url).toBe(
      "https://example.test/preview-watermark.jpeg",
    );
  });

  it("开启 15 秒视频时改写 ability_param", () => {
    const onSuccess = vi.fn();
    setup({ getEnable15sVideo: () => true, onUpdateVideoDurationSuccess: onSuccess });

    const payload = {
      chat_ability: {
        ability_type: 17,
        ability_param: JSON.stringify({ duration: 5 }),
      },
    };

    JSON.stringify(payload);

    expect(JSON.parse(payload.chat_ability.ability_param)).toEqual({ duration: 15 });
    expect(onSuccess).toHaveBeenCalled();
  });

  it("未开启 15 秒视频时保持原样", () => {
    setup({ getEnable15sVideo: () => false });
    const payload = {
      chat_ability: {
        ability_type: 17,
        ability_param: JSON.stringify({ duration: 5 }),
      },
    };

    JSON.stringify(payload);

    expect(JSON.parse(payload.chat_ability.ability_param)).toEqual({ duration: 5 });
  });
});

describe("安装保护", () => {
  it("重复安装不会重复包装 JSON.parse", () => {
    setup();
    const second = installParseCapture();
    expect(typeof second).toBe("function");
  });
});