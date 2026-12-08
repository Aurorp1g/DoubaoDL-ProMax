import { ConvContext } from "@/context/ConvContext";
import { Button, DatePicker, Radio, RadioGroup, Select, Tag } from "@douyinfe/semi-ui-19";
import { IconDownload, IconRefresh } from "@douyinfe/semi-icons";
import { memo, useContext, useMemo } from "react";
import type { MediaCounts } from "@/utils/media-filter";
import type { MediaType } from "@/types";
import {
  SCOPE_AISPACE,
  SCOPE_ALL,
  SCOPE_CURRENT,
  aggregateConvOptions,
} from "@/utils/scope-filter";

interface ActionCardProps {
  convScope: string;
  activeConversationId: string | null;
  changeConv: (convId: string) => void;
  changeTimeRange: (startTime?: number, endTime?: number) => void;
  changeMediaType: (mediaType: MediaType) => void;
  mediaCounts: MediaCounts;
  mediaType: MediaType;
}

function ActionCard({
  convScope,
  activeConversationId,
  changeConv,
  changeTimeRange,
  changeMediaType,
  mediaCounts,
  mediaType,
}: ActionCardProps) {
  const { convMessage, handleDownloadAll, handleDownloadSelected, selectKeys } =
    useContext(ConvContext);
  const convOptions = useMemo(
    () => aggregateConvOptions(convMessage),
    [convMessage],
  );

  return (
    <div className="dd-toolbar">
      <div className="dd-toolbar-main">
        <div className="dd-toolbar-field">
          <span className="dd-toolbar-label">对话范围</span>
          <Select
            className="dd-conv-select"
            dropdownClassName="dd-conv-select-dropdown"
            dropdownStyle={{ maxWidth: 360 }}
            value={convScope}
            style={{ width: 208 }}
            onChange={(value) => changeConv(value as string)}
          >
            <Select.Option
              className="dd:justify-start!"
              key={SCOPE_CURRENT}
              value={SCOPE_CURRENT}
              label={`当前对话${activeConversationId ? `（${activeConversationId}）` : ""}`}
            >
              <span className="dd-conv-option-title">
                当前对话{activeConversationId ? `（${activeConversationId}）` : ""}
              </span>
            </Select.Option>
            <Select.Option
              className="dd:justify-start!"
              key={SCOPE_ALL}
              value={SCOPE_ALL}
              label="所有对话"
            >
              <span className="dd-conv-option-title">所有对话</span>
            </Select.Option>
            <Select.Option
              className="dd:justify-start!"
              key={SCOPE_AISPACE}
              value={SCOPE_AISPACE}
              label="我的创作"
            >
              <span className="dd-conv-option-title">我的创作</span>
            </Select.Option>
            {convOptions.map((option) => (
              <Select.Option
                className="dd:justify-start!"
                key={option.conversationId}
                value={option.conversationId}
                label={option.title}
              >
                <span className="dd-conv-option-title" title={option.title}>
                  {option.title}
                </span>
                <Tag size="small" className="dd:ml-2! dd:shrink-0!">{option.count}</Tag>
              </Select.Option>
            ))}
          </Select>
        </div>
        <div className="dd-toolbar-field">
          <span className="dd-toolbar-label">时间范围</span>
          <DatePicker
            type="dateRange"
            placeholder={["开始日期", "结束日期"]}
            onChange={(date) => {
              if (date && Array.isArray(date) && date.length === 2) {
                const [start, end] = date as [Date, Date];
                changeTimeRange(start.getTime(), end.getTime() + 86400000 - 1);
              } else {
                changeTimeRange(undefined, undefined);
              }
            }}
            style={{ width: 240 }}
          />
        </div>
        <div className="dd-toolbar-field">
          <span className="dd-toolbar-label">媒体类型</span>
          <RadioGroup
            aria-label="媒体类型"
            type="button"
            value={mediaType}
            onChange={(event) => changeMediaType(event.target.value as MediaType)}
          >
            <Radio value="all">全部 {mediaCounts.all}</Radio>
            <Radio value="image">图片 {mediaCounts.image}</Radio>
            <Radio value="video">视频 {mediaCounts.video}</Radio>
          </RadioGroup>
        </div>
      </div>
      <div className="dd-toolbar-actions">
        <Button
          disabled={selectKeys.length === 0}
          icon={<IconDownload />}
          onClick={handleDownloadSelected}
          size="small"
          theme="light"
          type="tertiary"
        >
          下载选中{selectKeys.length > 0 ? `（${selectKeys.length}）` : ""}
        </Button>
        <Button
          icon={<IconRefresh />}
          onClick={handleDownloadAll}
          size="small"
          theme="solid"
          type="primary"
        >
          全部下载
        </Button>
      </div>
    </div>
  );
}

export default memo(ActionCard);