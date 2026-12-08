import { beforeEach, describe, expect, it } from "vitest";
import { CaptureStore } from "../store";

const URL_A = "https://p3.byteimg.com/rc_gen_image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpeg";
const URL_B = "https://p3.byteimg.com/rc_gen_image/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpeg";
const THUMB_A =
  "https://p11-flow-imagex-sign.byteimg.com/tos-cn-i-a9rns2rl98/rc_gen_image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png~tplv-a9rns2rl98-cthumb_lwm3.png?x=1";

let store: CaptureStore;

beforeEach(() => {
  store = new CaptureStore();
});

describe("CaptureStore 合并规则", () => {
  it("仅网络通道：key 归一为 rc_gen_image/<hash>", () => {
    store.upsert({ url: URL_A, kind: "image", source: "network" });
    const records = store.recordsSnapshot();

    expect(records).toHaveLength(1);
    expect(records[0].sources).toEqual(["network"]);
    expect(records[0].key).toBe("rc_gen_image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  });

  it("解析层 key 为 rc_gen_image/<hash>、网络层只有 hash 时仍合并", () => {
    store.upsert({ url: THUMB_A, kind: "image", source: "network" });
    store.upsert({
      url: URL_A,
      kind: "image",
      source: "parsed",
      key: "rc_gen_image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      messageId: "m1",
      prompt: "一只猫",
      createTime: 1700000000000,
    });

    const records = store.recordsSnapshot();
    expect(records).toHaveLength(1);
    expect(records[0].url).toBe(URL_A);
    expect(records[0].createTime).toBe(1700000000000);
    expect(records[0].prompt).toBe("一只猫");
  });

  it("A 先到、B 后到：合并 sources 并补写元数据", () => {
    store.upsert({ url: URL_A, kind: "image", source: "network", conversationId: "c1" });
    store.upsert({
      url: URL_A,
      kind: "image",
      source: "parsed",
      key: "rc_gen_image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      messageId: "m1",
      indexInConv: 3,
      prompt: "一只猫",
    });

    const records = store.recordsSnapshot();
    expect(records).toHaveLength(1);
    expect(records[0].sources).toEqual(["network", "parsed"]);
    expect(records[0].key).toBe("rc_gen_image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    expect(records[0].conversationId).toBe("c1");
    expect(records[0].messageId).toBe("m1");
    expect(records[0].indexInConv).toBe(3);
    expect(records[0].prompt).toBe("一只猫");
  });

  it("同 key 不同 url：以 key 为主并更新为最新 url", () => {
    store.upsert({ url: URL_A, kind: "image", source: "parsed", key: "k1" });
    store.upsert({ url: URL_B, kind: "image", source: "network", key: "k1" });

    const records = store.recordsSnapshot();
    expect(records).toHaveLength(1);
    expect(records[0].url).toBe(URL_B);
    expect(records[0].key).toBe("k1");
    expect(records[0].sources).toEqual(["parsed", "network"]);
  });

  it("缩略图先到、原图后到时升级为原图", () => {
    store.upsert({ url: THUMB_A, kind: "image", source: "network", key: "k1" });
    store.upsert({ url: URL_A, kind: "image", source: "parsed", key: "k1" });

    const records = store.recordsSnapshot();
    expect(records).toHaveLength(1);
    expect(records[0].url).toBe(URL_A);
  });

  it("原图先到、缩略图后到时不回退", () => {
    store.upsert({ url: URL_A, kind: "image", source: "parsed", key: "k1" });
    store.upsert({ url: THUMB_A, kind: "image", source: "network", key: "k1" });

    const records = store.recordsSnapshot();
    expect(records).toHaveLength(1);
    expect(records[0].url).toBe(URL_A);
  });

  it("同一 url 重复上报只保留一条", () => {
    store.upsert({ url: URL_A, kind: "image", source: "network" });
    store.upsert({ url: URL_A, kind: "image", source: "network" });

    expect(store.recordsSnapshot()).toHaveLength(1);
    expect(store.recordsSnapshot()[0].sources).toEqual(["network"]);
  });

  it("视频命中时把记录类型提升为 video 并保留 vid", () => {
    store.upsert({ url: URL_A, kind: "image", source: "network" });
    store.upsert({ url: URL_A, kind: "video", source: "network", vid: "v0abc" });

    const record = store.recordsSnapshot()[0];
    expect(record.kind).toBe("video");
    expect(record.vid).toBe("v0abc");
  });

  it("封面 url 不同但 vid 相同时合并为一条视频", () => {
    store.upsert({ url: URL_A, kind: "video", source: "network", vid: "v0abc" });
    store.upsert({ url: URL_B, kind: "video", source: "parsed", vid: "v0abc", prompt: "一只猫" });

    const records = store.recordsSnapshot();
    expect(records).toHaveLength(1);
    expect(records[0].prompt).toBe("一只猫");
  });
});

describe("CaptureStore 当前会话来源", () => {
  it("无路由会话时请求体可以建立当前会话", () => {
    store.setActiveConversation("c1", "request");
    expect(store.activeConversationId).toBe("c1");
  });

  it("路由会话不被请求体改写", () => {
    store.setRouteConversation("c1");
    store.setActiveConversation("c2", "request");

    expect(store.activeConversationId).toBe("c1");
  });

  it("路由切换后当前会话跟随路由", () => {
    store.setRouteConversation("c1");
    store.setActiveConversation("c2", "request");
    store.setRouteConversation("c3");

    expect(store.activeConversationId).toBe("c3");
  });

  it("路由会话与请求体一致时保持稳定", () => {
    store.setRouteConversation("c1");
    store.setActiveConversation("c1", "request");

    expect(store.activeConversationId).toBe("c1");
  });
});

describe("CaptureStore 统计与清理", () => {
  it("stats 按会话与通道计数", () => {
    store.upsert({ url: URL_A, kind: "image", source: "network", conversationId: "c1" });
    store.upsert({ url: URL_B, kind: "image", source: "parsed", conversationId: "c2" });
    store.upsert({ url: URL_B, kind: "image", source: "network" });

    const stats = store.stats();
    expect(stats.total).toBe(2);
    expect(stats.byConversation.c1).toBe(1);
    expect(stats.byConversation.c2).toBe(1);
    expect(stats.bySource.network).toBe(2);
    expect(stats.bySource.parsed).toBe(1);
  });

  it("缺少会话 ID 的记录归入 unknown", () => {
    store.upsert({ url: URL_A, kind: "image", source: "network" });
    expect(store.stats().byConversation.unknown).toBe(1);
  });

  it("clear 清空全部记录", () => {
    store.upsert({ url: URL_A, kind: "image", source: "network" });
    store.clear();

    expect(store.stats().total).toBe(0);
    expect(store.recordsSnapshot()).toHaveLength(0);
  });

  it("setActiveConversation 只在变化时更新", () => {
    store.setActiveConversation("c1");
    expect(store.activeConversationId).toBe("c1");
    store.setActiveConversation("");
    expect(store.activeConversationId).toBeNull();
  });

  it("空 url 不产生记录", () => {
    expect(store.upsert({ url: "", kind: "image", source: "network" })).toBeNull();
    expect(store.stats().total).toBe(0);
  });
});