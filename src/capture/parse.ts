import type { ConvMessage } from "@/types";
import { canonicalImageKey } from "./extract";
import { store, type CaptureHit } from "./store";

export interface ParseOptions {
  getShowRaw?: () => boolean;
  getEnable15sVideo?: () => boolean;
  onUpdateVideoDurationSuccess?: () => void;
  onUpdateVideoDurationError?: (error: unknown) => void;
}

type MessageListener = (messages: ConvMessage[]) => void;

const INSTALL_FLAG = "__DD_PARSE_INSTALLED__";

let options: ParseOptions = {
  getShowRaw: () => true,
};
let teardown: (() => void) | null = null;
let nativeParse: typeof JSON.parse = JSON.parse;
const messageListeners = new Set<MessageListener>();

export function configureParse(next: ParseOptions) {
  options = next;
}

export function subscribeParsedMessages(listener: MessageListener): () => void {
  messageListeners.add(listener);
  return () => {
    messageListeners.delete(listener);
  };
}

function findAllKeysInJson(obj: object, key: string): any[] {
  const results: any[] = [];
  function search(current: any) {
    if (current && typeof current === "object") {
      if (
        !Array.isArray(current) &&
        Object.prototype.hasOwnProperty.call(current, key)
      ) {
        results.push(current[key]);
      }
      const items = Array.isArray(current) ? current : Object.values(current);
      for (const item of items) {
        search(item);
      }
    }
  }
  search(obj);
  return results;
}

function isUsableImageUrl(url: unknown): url is string {
  if (typeof url !== "string" || !url) return false;
  if (!url.includes("rc_gen_image")) return false;
  return !/watermark|downsize|image_pre/i.test(url);
}

function pickRawImageUrl(image: any): string | undefined {
  if (isUsableImageUrl(image?.image_ori_raw?.url)) return image.image_ori_raw.url;
  for (const candidate of [
    image?.image_ori?.url,
    image?.image_preview?.url,
    image?.image_thumb?.url,
  ]) {
    if (isUsableImageUrl(candidate)) return candidate;
  }
  return undefined;
}

function showRawImage(image: any) {
  if (!image) return;
  const rawImage = pickRawImageUrl(image);
  if (!rawImage) return;
  if (image.image_ori) image.image_ori.url = rawImage;
  if (image.image_preview) image.image_preview.url = rawImage;
  if (image.image_thumb) image.image_thumb.url = rawImage;
}

function applyShowRawDeep(node: any, depth = 0) {
  if (!node || typeof node !== "object" || depth > 20) return;
  if (Array.isArray(node)) {
    for (const item of node) applyShowRawDeep(item, depth + 1);
    return;
  }
  if (node.image_ori_raw || node.image_preview || node.image_thumb || node.image_ori) {
    showRawImage(node);
  }
  for (const value of Object.values(node)) {
    if (value && typeof value === "object") applyShowRawDeep(value, depth + 1);
  }
}

function updateVideoDuration(data: any) {
  if (!options.getEnable15sVideo?.()) return;
  const chatAbility = data?.chat_ability;
  if (chatAbility?.ability_type !== 17) return;
  try {
    const abilityParam = nativeParse(chatAbility.ability_param || "{}");
    abilityParam.duration = 15;
    chatAbility.ability_param = JSON.stringify(abilityParam);
    options.onUpdateVideoDurationSuccess?.();
  } catch (error) {
    console.warn("修改视频生成时长失败:", error);
    options.onUpdateVideoDurationError?.(error);
  }
}

function pickFallbackImageUrl(image: any): string | undefined {
  for (const candidate of [
    image?.image_thumb?.url,
    image?.image_ori?.url,
    image?.image_preview?.url,
  ]) {
    if (isUsableImageUrl(candidate)) return candidate;
  }
  return undefined;
}

function extractCreations({
  creationsArray,
  baseInfo,
}: {
  creationsArray: unknown[];
  baseInfo?: Partial<ConvMessage>;
}): ConvMessage[] {
  const result: ConvMessage[] = [];

  creationsArray.forEach((creations: any) => {
    if (!Array.isArray(creations)) return;
    creations.forEach((creation: any) => {
      const isVideoCreation = creation.video && creation.video.vid && true;
      if (isVideoCreation) {
        result.push({
          ...baseInfo,
          creation: {
            creation_type: "video",
            vid: creation.video.vid,
            image: {
              key: creation.video.cover.key,
              image_ori_raw: {
                url: creation.video.cover.image_thumb.url,
              },
              gen_params: creation.video.gen_params?.prompt || "",
            },
          },
        } as ConvMessage);
      }
      const image = creation?.image;
      if (!image) return;

      const rawUrl = image?.image_ori_raw?.url as string | undefined;
      const fallbackUrl = pickFallbackImageUrl(image);
      const url = rawUrl || fallbackUrl;

      if (url && baseInfo) {
        result.push({
          ...baseInfo,
          creation: {
            creation_type: "image",
            image: {
              key: image.key,
              image_ori_raw: { url },
              gen_params: image.gen_params?.prompt || "",
            },
          },
        } as ConvMessage);
      }
    });
  });

  return result;
}

function extractTtsContentText(tts_content: string) {
  try {
    const json = nativeParse(tts_content);
    if (json.text) {
      return json.text;
    }
  } catch {
    return tts_content;
  }
}

function extractRichMediaVideos(message: any): ConvMessage[] {
  return (message?.content_block || []).flatMap((block: any) => {
    if (Number(block?.block_type) !== 10084) return [];

    return (block?.content?.rich_media_layout_block?.media || []).flatMap(
      (media: any) => {
        const video = media?.creation?.video;
        const vid = video?.vid;
        if (!vid) return [];

        return [
          {
            source: "conversation",
            index_in_conv: Number(message.index_in_conv || 0),
            bot_reply_message_id: String(message.bot_reply_message_id || ""),
            tts_content: extractTtsContentText(String(message.tts_content || "")),
            conversation_id: String(message.conversation_id || ""),
            message_id: String(message.message_id || ""),
            create_time: Number(message.create_time || 0) * 1000,
            creation: {
              creation_type: "video",
              vid: String(vid),
              image: {
                key: String(video.cover?.key || vid),
                image_ori_raw: { url: String(video.cover?.image_thumb?.url || "") },
                gen_params: "",
              },
            },
          } as ConvMessage,
        ];
      },
    );
  });
}

export function extractAispaceCreations(children: unknown[]): ConvMessage[] {
  return children.flatMap((child: any) => {
    if (!child || (child.node_type !== 4 && child.node_type !== 6)) return [];

    const coverUrl =
      child.node_cover?.list_view?.cover_url ||
      child.node_cover?.thumbnail_view?.cover_url ||
      "";
    const messageId = String(
      child.content?.message_id_str || child.content?.message_id || child.id,
    );
    const baseInfo: ConvMessage = {
      source: "aispace",
      index_in_conv: 0,
      bot_reply_message_id: String(child.id),
      tts_content: child.name || "",
      conversation_id: String(child.conversation_id || ""),
      message_id: messageId,
      create_time: Number(child.create_time || 0) * 1000,
      creation: {
        creation_type: child.node_type === 6 ? "video" : "image",
        node_id: String(child.id),
        image: {
          key: String(child.key || child.id),
          image_ori_raw: { url: coverUrl },
          gen_params: "",
        },
      },
    };

    if (child.node_type === 6) baseInfo.creation.vid = String(child.key || "");
    return [baseInfo];
  });
}

export function isAispaceResponse(data: any): boolean {
  const responseData = data?.data;
  return Boolean(
    Array.isArray(responseData?.children) &&
    Array.isArray(responseData?.path) &&
    responseData.path.some(
      (node: any) => node?.content?.directory_type === 5 || node?.name === "我的创作",
    ),
  );
}

function buildMessageBaseInfo(
  message: any,
  fallbackConversationId?: string,
): Partial<ConvMessage> {
  return {
    source: "conversation",
    index_in_conv: Number(message?.index_in_conv || 0),
    bot_reply_message_id: message?.bot_reply_message_id,
    tts_content: extractTtsContentText(String(message?.tts_content || "")),
    conversation_id: message?.conversation_id ?? fallbackConversationId,
    message_id: message?.message_id,
    create_time: Number(message?.create_time || 0) * 1000,
  };
}

function collectMessages(
  jsonData: any,
  isAispace: boolean,
): ConvMessage[] {
  const newConv: ConvMessage[] = [];

  if (isAispace) {
    newConv.push(...extractAispaceCreations(jsonData.data.children));
    return newConv;
  }

  const rootConversationId =
    jsonData.conversation_id ?? jsonData.data?.conversation_id;
  const messageList = findAllKeysInJson(jsonData, "messages");
  const hasMessages = messageList.some((messages) => Array.isArray(messages));

  if (!hasMessages) {
    const baseInfo = buildMessageBaseInfo(jsonData, rootConversationId);
    newConv.push(
      ...extractCreations({
        creationsArray: findAllKeysInJson(jsonData, "creations"),
        baseInfo,
      }),
    );
    newConv.push(...extractRichMediaVideos(jsonData));
    return newConv;
  }

  for (const messages of messageList) {
    if (!Array.isArray(messages)) continue;
    for (const message of messages) {
      const creationList = findAllKeysInJson(message, "creations");
      const baseInfo = buildMessageBaseInfo(message, rootConversationId);
      if (creationList.length > 0) {
        newConv.push(
          ...extractCreations({ creationsArray: creationList, baseInfo }),
        );
      }
      newConv.push(...extractRichMediaVideos(message));
    }
  }

  return newConv;
}

function toHit(message: ConvMessage, conversationTitle?: string): CaptureHit | null {
  const creation = message?.creation;
  const url = creation?.image?.image_ori_raw?.url;
  if (!url) return null;

  return {
    url,
    kind: creation.creation_type === "video" ? "video" : "image",
    source: "parsed",
    key: canonicalImageKey(creation.image?.key) || undefined,
    conversationId: message.conversation_id || undefined,
    messageId: message.message_id || undefined,
    indexInConv: message.index_in_conv,
    prompt: creation.image?.gen_params || undefined,
    conversationTitle,
    vid: creation.vid,
    nodeId: creation.node_id,
    createTime: message.create_time || undefined,
  };
}

function emitMessages(messages: ConvMessage[], conversationTitle?: string) {
  const fresh: ConvMessage[] = [];

  for (const message of messages) {
    const hit = toHit(message, conversationTitle);
    if (!hit) continue;
    const result = store.upsert(hit);
    if (result && (result.isNew || result.isNewSource)) {
      fresh.push(message);
    }
  }

  if (fresh.length === 0) return;
  for (const listener of messageListeners) {
    try {
      listener(fresh);
    } catch (error) {
      console.warn("解析层回调异常:", error);
    }
  }
}

function handleParsedJson(text: string, jsonData: any) {
  if (!jsonData || typeof jsonData !== "object") return;

  const aispace = isAispaceResponse(jsonData);
  const shouldScan =
    aispace ||
    text.includes("creations") ||
    text.includes("rich_media_layout_block") ||
    text.includes("image_ori_raw") ||
    text.includes("image_thumb") ||
    text.includes("image_preview");
  store.countParseCall(shouldScan);
  if (!shouldScan) return;

  if (options.getShowRaw?.() ?? true) applyShowRawDeep(jsonData);

  const conversationTitle =
    jsonData.conversation_name ?? jsonData.data?.conversation_name;
  const messages = collectMessages(jsonData, aispace);
  emitMessages(messages, conversationTitle);
}

export function installParseCapture(): () => void {
  if (typeof window === "undefined") return () => {};
  const flagHost = window as unknown as Record<string, unknown>;
  if (flagHost[INSTALL_FLAG]) return teardown ?? (() => {});

  const originalParse = JSON.parse;
  const originalStringify = JSON.stringify;
  nativeParse = originalParse;
  window.origin_parse = originalParse;
  window.origin_stringify = originalStringify;

  JSON.stringify = function (value: any, replacer?: any, space?: any) {
    updateVideoDuration(value);
    return originalStringify(value, replacer, space);
  } as typeof JSON.stringify;

  JSON.parse = function (text: string, reviver?: any) {
    const jsonData = originalParse(text, reviver);
    try {
      handleParsedJson(text, jsonData);
    } catch (error) {
      console.warn("解析层捕获异常:", error);
    }
    return jsonData;
  } as typeof JSON.parse;

  teardown = () => {
    JSON.parse = originalParse;
    JSON.stringify = originalStringify;
    flagHost[INSTALL_FLAG] = false;
    teardown = null;
  };

  flagHost[INSTALL_FLAG] = true;
  return teardown;
}