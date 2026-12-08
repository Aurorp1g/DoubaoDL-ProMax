import { memo, useCallback, useContext, useMemo } from "react";
import {
  Card,
  Image,
  Checkbox,
  Space,
  Button,
  Modal,
  Toast,
  Empty,
  Tag,
} from "@douyinfe/semi-ui-19";
import { useIsMobile } from "@/hooks/use-mobile";
import { ConvMessage } from "@/types";
import { ConvContext } from "@/context/ConvContext";
import { IconPlayCircle } from "@douyinfe/semi-icons";

function formatCreationTime(timestamp: number) {
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

interface ImageCardProps {
  className?: string;
  conv: ConvMessage;
  downloadedUrls?: Set<string>;
}

function ImageCard({ className, conv, downloadedUrls }: ImageCardProps) {
  const wh = useIsMobile() ? 120 : 133;
  const { handleDownload, handlePlay, handleSelect, handleDelete, selectKeys } = useContext(ConvContext);

  const isSelected = useMemo(
    () => conv.creation && selectKeys.includes(conv.creation?.image.key),
    [conv, selectKeys],
  );

  const isDownloaded = useMemo(
    () => conv.creation && downloadedUrls?.has(conv.creation.image.image_ori_raw.url),
    [conv, downloadedUrls],
  );

  const showPrompt = useCallback(() => {
    const gen_params = conv?.creation?.image.gen_params || "没有提示词";
    Modal.info({
      title: "提示词",
      content: gen_params,
      hasCancel: false,
      okText: "复制",
      onOk: () => {
        navigator.clipboard.writeText(gen_params);
        Toast.success("复制成功");
      },
    });
  }, [conv?.creation?.image.gen_params]);

  if (!conv.creation) {
    return (
      <div
        className={`${className} dd:relative dd:flex dd:items-center dd:justify-center`}
      >
        <Empty description="没有图像数据" />
      </div>
    );
  }

  return (
    <Card
      className={`${className} dd-media-card dd:relative dd:flex dd:min-w-0 dd:flex-col`}
      bodyStyle={{ padding: 0 }}
    >
      <div className="dd-media-thumb">
        <Image
          className="dd-media-image"
          width={wh}
          height={wh}
          src={conv.creation.image.image_ori_raw.url}
          crossOrigin="anonymous"
          referrerPolicy="no-referrer"
          style={{ maxWidth: "100%" }}
          imgStyle={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
        {isDownloaded && (
          <Tag
            color="green"
            className="dd-media-badge dd:absolute! dd:top-2 dd:left-2"
            size="small"
          >
            已下载
          </Tag>
        )}
        <Checkbox
          onChange={(e) =>
            conv.creation?.image.key &&
            handleSelect(conv.creation?.image.key, e.target.checked || false)
          }
          checked={isSelected}
          className="dd-media-checkbox dd:absolute! dd:top-2 dd:right-2"
        />
        {conv.creation.creation_type === "video" && (
          <div className="dd-media-play" onClick={() => handlePlay(conv)}>
            <IconPlayCircle size="extra-large" />
          </div>
        )}
      </div>
      <div className="dd-media-info">
        <span className="dd-media-time">
          创建于 {formatCreationTime(conv.create_time)}
        </span>
        <Space className="dd-media-actions dd:flex-wrap dd:w-full">
          <Button size="small" type="tertiary" onClick={showPrompt}>
            提示词
          </Button>
          <Button size="small" onClick={() => handleDownload([conv])} type="tertiary">
            下载
          </Button>
          <Button size="small" onClick={() => handleDelete(conv)} type="danger" theme="borderless">
            删除
          </Button>
        </Space>
      </div>
    </Card>
  );
}

export default memo(ImageCard);