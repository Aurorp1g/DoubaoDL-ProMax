import { describe, expect, it } from "vitest";
import { completeSuffix, replaceTemplate } from "./common";

describe("文件名模板", () => {
  it("替换单层变量", () => {
    expect(replaceTemplate("${conversation_id}_${message_id}", {
      conversation_id: "384",
      message_id: "m1",
    })).toBe("384_m1");
  });

  it("替换多层变量", () => {
    expect(
      replaceTemplate("${creation.image.key}", {
        creation: { image: { key: "abc" } },
      }),
    ).toBe("abc");
  });

  it("未命中的变量保持原样", () => {
    expect(replaceTemplate("${unknown}", {})).toBe("${unknown}");
  });

  it("按媒体类型补齐后缀", () => {
    expect(completeSuffix("abc", "png")).toBe("abc.png");
    expect(completeSuffix("abc.png", "png")).toBe("abc.png");
    expect(completeSuffix("abc", "mp4")).toBe("abc.mp4");
  });
});