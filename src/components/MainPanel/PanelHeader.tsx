import { Space, Button, Tag } from "@douyinfe/semi-ui-19";
import {
  IconGithubLogo,
  IconClose,
  IconSetting,
  IconAIFilledLevel1,
} from "@douyinfe/semi-icons";
import { useIsMobile } from "@/hooks/use-mobile";
import ActionCard from "./ActionCard";
import { useCheckVersion } from "@/hooks/use-check-version";
import type { MediaCounts } from "@/utils/media-filter";
import type { MediaType } from "@/types";
import logo from "@/assets/logo.png";

const PROJECT_REPO = "https://github.com/Aurorp1g/DoubaoDL-ProMax";

interface PanelHeaderProps {
  onCloseMainPanel: () => void;
  convScope: string;
  activeConversationId: string | null;
  changeConv: (convId: string) => void;
  changeTimeRange: (startTime?: number, endTime?: number) => void;
  changeMediaType: (mediaType: MediaType) => void;
  mediaCounts: MediaCounts;
  mediaType: MediaType;
  openSetting: () => void;
}

function PanelHeader({
  onCloseMainPanel,
  convScope,
  activeConversationId,
  changeConv,
  changeTimeRange,
  changeMediaType,
  mediaCounts,
  mediaType,
  openSetting,
}: PanelHeaderProps) {
  const isMobile = useIsMobile();
  const { isNew } = useCheckVersion();

  return (
    <div className="dd-panel-header">
      <div className="dd-panel-top">
        <div className="dd-panel-brand">
          <img className="dd-panel-logo" src={logo} alt="" />
          <div className="dd-panel-brand-text">
            <div className="dd-panel-title-row">
              <h3 className="dd-panel-title">豆包下载器 ProMax</h3>
              {isNew && (
                <Tag
                  className="dd:cursor-pointer"
                  colorful
                  prefixIcon={<IconAIFilledLevel1 size="small" />}
                  size="small"
                  type="solid"
                  gradient
                  onClick={() =>
                    window.open(`${PROJECT_REPO}/releases/latest`, "_blank")
                  }
                >
                  有新版本
                </Tag>
              )}
            </div>
            <div className="dd-panel-subtitle">捕获并批量下载豆包图片与视频</div>
          </div>
        </div>
        <Space className="dd-panel-header-actions" spacing={6}>
          <Button
            aria-label="打开项目源码"
            theme="borderless"
            type="tertiary"
            size="small"
            icon={<IconGithubLogo />}
            onClick={() => window.open(PROJECT_REPO)}
          >
              {isMobile ? "" : "Source Code"}
          </Button>
          <Button
            aria-label="打开设置"
            theme="borderless"
            type="tertiary"
            size="small"
            icon={<IconSetting />}
            onClick={() => openSetting()}
          />
          <Button
            aria-label="关闭面板"
            theme="borderless"
            type="tertiary"
            size="small"
            icon={<IconClose />}
            onClick={onCloseMainPanel}
          />
        </Space>
      </div>
      <ActionCard
        convScope={convScope}
        activeConversationId={activeConversationId}
        changeConv={changeConv}
        changeMediaType={changeMediaType}
        changeTimeRange={changeTimeRange}
        mediaCounts={mediaCounts}
        mediaType={mediaType}
      />
    </div>
  );
}

export default PanelHeader;