import { describe, expect, it } from "vitest";
import type { ConvMessage } from "@/types";
import { dedupeConvs } from "./dedupe-media";

function conv(overrides: {
  key: string;
  url: string;
  createTime?: number;
  genParams?: string;
  text?: string;
}): ConvMessage {
  return {
    source: "conversation",
    index_in_conv: 1,
    bot_reply_message_id: overrides.key,
    tts_content: overrides.text ?? "",
    conversation_id: "c1",
    message_id: overrides.key,
    create_time: overrides.createTime ?? 0,
    creation: {
      creation_type: "image",
      image: {
        key: overrides.key,
        image_ori_raw: { url: overrides.url },
        gen_params: overrides.genParams ?? "",
      },
    },
  } as ConvMessage;
}

const RAW_URL =
  "https://p11-flow-imagex-sign.byteimg.com/rc_gen_image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png?lk3s=1";
const THUMB_URL =
  "https://p11-flow-imagex-sign.byteimg.com/rc_gen_image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png~tplv-cthumb.png?lk3s=1";

describe("dedupeConvs", () => {
  it("同一 key 的缩略图与原图只保留原图那条", () => {
    const thumb = conv({ key: "rc_gen_image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", url: THUMB_URL });
    const raw = conv({
      key: "rc_gen_image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      url: RAW_URL,
      createTime: 1700000000000,
      genParams: "一只猫",
    });

    const result = dedupeConvs([thumb, raw]);
    expect(result).toHaveLength(1);
    expect(result[0].creation.image.image_ori_raw.url).toBe(RAW_URL);
    expect(result[0].create_time).toBe(1700000000000);
  });

  it("无 key 时按 url 去重", () => {
    const first = conv({ key: "", url: RAW_URL, createTime: 1700000000000 });
    const second = conv({ key: "", url: RAW_URL });

    expect(dedupeConvs([first, second])).toHaveLength(1);
  });

  it("不同 key 的图片都保留且顺序不变", () => {
    const a = conv({ key: "rc_gen_image/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", url: RAW_URL });
    const b = conv({
      key: "rc_gen_image/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      url: RAW_URL.replace("aaaa", "bbbb"),
    });

    const result = dedupeConvs([a, b]);
    expect(result).toHaveLength(2);
    expect(result[0].creation.image.key).toBe(a.creation.image.key);
  });
});