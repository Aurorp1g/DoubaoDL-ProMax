import { afterEach, describe, expect, it, vi } from "vitest";
import { installRouteWatcher, parseConversationIdFromRoute } from "../route";

let teardown: (() => void) | null = null;

afterEach(() => {
  teardown?.();
  teardown = null;
  history.replaceState({}, "", "/");
});

describe("路由解析", () => {
  it("从测试对话 URL 提取会话 ID", () => {
    expect(
      parseConversationIdFromRoute(
        "https://www.doubao.com/chat/38458669605048834?channel=bing_sem",
      ),
    ).toBe("38458669605048834");
  });

  it("兼容 dola 与末尾斜杠", () => {
    expect(parseConversationIdFromRoute("https://www.dola.com/chat/123456/")).toBe("123456");
  });

  it("非会话页面返回 undefined", () => {
    expect(parseConversationIdFromRoute("https://www.doubao.com/chat")).toBeUndefined();
    expect(parseConversationIdFromRoute("https://www.doubao.com/")).toBeUndefined();
    expect(parseConversationIdFromRoute("")).toBeUndefined();
  });
});

describe("路由监听", () => {
  it("安装时立即同步一次当前路由", () => {
    const onChange = vi.fn();
    history.replaceState({}, "", "/chat/38458669605048834");

    teardown = installRouteWatcher(onChange);

    expect(onChange).toHaveBeenCalledWith("38458669605048834");
  });

  it("pushState 切换会话后同步新会话", () => {
    const onChange = vi.fn();
    teardown = installRouteWatcher(onChange);

    history.pushState({}, "", "/chat/999");

    expect(onChange).toHaveBeenLastCalledWith("999");
  });

  it("路由无 ID 时不上报，避免清空当前会话", () => {
    const onChange = vi.fn();
    teardown = installRouteWatcher(onChange);

    history.pushState({}, "", "/chat");

    expect(onChange).not.toHaveBeenCalled();
  });

  it("卸载后恢复 history 原方法", () => {
    const originalPush = history.pushState;
    const onChange = vi.fn();
    teardown = installRouteWatcher(onChange);
    teardown();
    teardown = null;

    expect(history.pushState).toBe(originalPush);
  });
});