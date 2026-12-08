import { useEffect, useRef } from "react";
import type { ConvMessage } from "@/types";
import {
  configureParse,
  installParseCapture,
  subscribeParsedMessages,
} from "@/capture/parse";

export {
  extractAispaceCreations,
  isAispaceResponse,
} from "@/capture/parse";

interface UseJsonProps {
  showRaw?: boolean;
  enable15sVideo?: boolean;
  onUpdateVideoDurationSuccess?: () => void;
  onUpdateVideoDurationError?: (error: unknown) => void;
  callback?: (messages: ConvMessage[]) => void;
}

export function useJson({
  showRaw = true,
  enable15sVideo = true,
  onUpdateVideoDurationSuccess,
  onUpdateVideoDurationError,
  callback,
}: UseJsonProps) {
  const propsRef = useRef({
    showRaw,
    enable15sVideo,
    onUpdateVideoDurationSuccess,
    onUpdateVideoDurationError,
    callback,
  });
  propsRef.current = {
    showRaw,
    enable15sVideo,
    onUpdateVideoDurationSuccess,
    onUpdateVideoDurationError,
    callback,
  };

  useEffect(() => {
    installParseCapture();
    configureParse({
      getShowRaw: () => propsRef.current.showRaw,
      getEnable15sVideo: () => propsRef.current.enable15sVideo,
      onUpdateVideoDurationSuccess: () =>
        propsRef.current.onUpdateVideoDurationSuccess?.(),
      onUpdateVideoDurationError: (error) =>
        propsRef.current.onUpdateVideoDurationError?.(error),
    });

    return subscribeParsedMessages((messages) =>
      propsRef.current.callback?.(messages),
    );
  }, []);
}