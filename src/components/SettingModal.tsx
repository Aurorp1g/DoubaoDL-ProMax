import { Modal, Switch, Toast, Input, InputNumber, Tabs, TabPane, Button } from "@douyinfe/semi-ui-19";
import { IconDownload, IconFile, IconSetting, IconVideo } from "@douyinfe/semi-icons";
import { useCallback, useContext, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { SettingContext } from "@/context/SettingContext";
import { Setting, SettingKey } from "@/types";
import { db, SETTING_DEFAULTS } from "@/db";
import useSetting from "@/hooks/use-setting";

interface SettingModalProps {
  isOpenSetting: boolean;
  onCloseSetting: () => void;
}

interface SettingRowProps {
  label?: string;
  description?: string;
  control: ReactNode;
}

function SettingRow({ label, description, control }: SettingRowProps) {
  return (
    <div className="dd-setting-row">
      <div className="dd-setting-row-info">
        <div className="dd-setting-row-label">{label}</div>
        {description && <div className="dd-setting-row-desc">{description}</div>}
      </div>
      <div className="dd-setting-row-control">{control}</div>
    </div>
  );
}

function SettingModal({ isOpenSetting, onCloseSetting }: SettingModalProps) {
  const { setting, updateSetting } = useContext(SettingContext);

  const getSetting = (key: SettingKey): Setting => {
    const found = setting.find(item => item.key === key);
    if (found) return found;
    const defaultItem = SETTING_DEFAULTS.find(item => item.key === key);
    if (defaultItem) return defaultItem as Setting;
    return { key, label: key, value: null } as Setting;
  };

  const changeSetting = useCallback((item: Setting, value: any) => {
    if (!item) {
      Toast.error("无法获取到设置项");
      return;
    }
    updateSetting({ ...item, value });
  }, [updateSetting]);


  const showRaw = getSetting("show_raw");
  const skipDownloaded = getSetting("skip_downloaded");
  const downloadConcurrency = getSetting("download_concurrency");
  const customFilenameTemplate = getSetting("custom_filename_template");
  const createFolder = getSetting("create_folder");
  const enable15sVideo = getSetting("enable_15s_video");
  const downloadByDisplayOrder = getSetting("download_by_display_order");
  const showCaptureNotification = getSetting("show_capture_notification");
  const hideIndicator = getSetting("hide_indicator");
  const panelShortcut = getSetting("panel_shortcut");

  const customFilenameTemplateLocal = useSetting(customFilenameTemplate, changeSetting);
  const downloadConcurrencyLocal = useSetting(downloadConcurrency, changeSetting);
  const panelShortcutLocal = useSetting(panelShortcut, changeSetting);

  const removedCount = useLiveQuery(() => db.deleted.count(), []) ?? 0;

  const restoreRemoved = useCallback(async () => {
    if (removedCount === 0) {
      Toast.info("没有被移除的图片");
      return;
    }
    await db.deleted.clear();
    Toast.success(`已恢复 ${removedCount} 个图片`);
  }, [removedCount]);


  const handleClose = () => {
    customFilenameTemplateLocal.flush();
    downloadConcurrencyLocal.flush();
    panelShortcutLocal.flush();
    onCloseSetting();
  };


  return (
    <Modal
      title={
        <div className="dd-setting-title">
          <span className="dd-setting-title-main">设置</span>
          <span className="dd-setting-title-sub">调整下载、命名与捕获行为</span>
        </div>
      }
      visible={isOpenSetting}
      onCancel={handleClose}
      footer={null}
      width={640}
      style={{ maxWidth: "92vw" }}
      bodyStyle={{ paddingTop: 16, paddingBottom: 18 }}
      getPopupContainer={() =>
        document.getElementById("dd-modal-popup-container") || document.body
      }
    >
      <div className="dd-setting-modal">
        <Tabs
          className="dd-setting-tabs"
          defaultActiveKey="download"
          tabPosition="left"
          type="button"
        >
          <TabPane
            className="dd-setting-pane"
            icon={<IconDownload />}
            itemKey="download"
            tab="下载行为"
          >
            <div className="dd-setting-pane-desc">控制图片在列表中的展示方式与下载顺序</div>
            <div className="dd-setting-group">
              <SettingRow
                control={<Switch checked={showRaw.value} onChange={(checked) => changeSetting(showRaw, checked)} />}
                description="优先展示可直接保存的原始图片"
                label={showRaw.label}
              />
              <SettingRow
                control={<Switch checked={skipDownloaded.value} onChange={(checked) => changeSetting(skipDownloaded, checked)} />}
                description="避免重复处理已经保存过的图片"
                label={skipDownloaded.label}
              />
              <SettingRow
                control={<Switch checked={downloadByDisplayOrder.value} onChange={(checked) => changeSetting(downloadByDisplayOrder, checked)} />}
                description="按当前列表从上到下的顺序写入文件"
                label={downloadByDisplayOrder.label}
              />
              <SettingRow
                control={
                  <InputNumber
                    className="dd-setting-number-input"
                    hideButtons
                    max={32}
                    min={1}
                    value={downloadConcurrencyLocal.value as number}
                    onChange={downloadConcurrencyLocal.onChange}
                  />
                }
                description="同时下载的图片数量，范围为 1 到 32"
                label={downloadConcurrency.label}
              />
            </div>
          </TabPane>

          <TabPane
            className="dd-setting-pane"
            icon={<IconFile />}
            itemKey="files"
            tab="文件与目录"
          >
            <div className="dd-setting-pane-desc">自定义文件名规则，并决定下载文件的组织方式</div>
            <div className="dd-setting-group">
              <SettingRow
                control={
                  <Input
                    className="dd-setting-template-input"
                    placeholder="请输入自定义文件名模板，为空则使用默认模板"
                    value={customFilenameTemplateLocal.value}
                    onChange={customFilenameTemplateLocal.onChange}
                  />
                }
                description="支持会话、消息和图片索引等变量"
                label={customFilenameTemplate.label}
              />
              <SettingRow
                control={<Switch checked={createFolder.value} onChange={(checked) => changeSetting(createFolder, checked)} />}
                description="以会话为单位整理下载文件"
                label={createFolder.label}
              />
            </div>
          </TabPane>

          <TabPane
            className="dd-setting-pane"
            icon={<IconVideo />}
            itemKey="video"
            tab="视频"
          >
            <div className="dd-setting-pane-desc">控制视频的识别与下载入口</div>
            <div className="dd-setting-group">
              <SettingRow
                control={<Switch checked={enable15sVideo.value} onChange={(checked) => changeSetting(enable15sVideo, checked)} />}
                description="在列表中识别并提供 15 秒视频下载"
                label={enable15sVideo.label}
              />
            </div>
          </TabPane>

          <TabPane
            className="dd-setting-pane"
            icon={<IconSetting />}
            itemKey="general"
            tab="通用"
          >
            <div className="dd-setting-pane-desc">通知、指示器与快捷键等全局选项</div>
            <div className="dd-setting-group">
              <SettingRow
                control={<Switch aria-label={showCaptureNotification.label} checked={showCaptureNotification.value} onChange={(checked) => changeSetting(showCaptureNotification, checked)} />}
                description="捕获到新图片或视频时显示通知"
                label={showCaptureNotification.label}
              />
              <SettingRow
                control={<Switch aria-label={hideIndicator.label} checked={hideIndicator.value} onChange={(checked) => changeSetting(hideIndicator, checked)} />}
                description="隐藏屏幕右侧的豆包头像指示器"
                label={hideIndicator.label}
              />
              <SettingRow
                control={
                  <Input
                    aria-label={panelShortcut.label}
                    className="dd-setting-shortcut-input"
                    placeholder="例如 Alt + D"
                    value={panelShortcutLocal.value}
                    onChange={panelShortcutLocal.onChange}
                  />
                }
                description="使用 + 分隔修饰键和按键，留空则停用"
                label={panelShortcut.label}
              />
              <SettingRow
                control={
                  <Button
                    aria-label="恢复已移除的图片"
                    disabled={removedCount === 0}
                    onClick={restoreRemoved}
                    theme="light"
                    type="primary"
                  >
                    恢复{removedCount > 0 ? `（${removedCount}）` : ""}
                  </Button>
                }
                description="把面板里点过「删除」而隐藏的图片重新显示出来"
                label="恢复已移除的图片"
              />
            </div>
          </TabPane>

        </Tabs>
        <div className="dd-setting-hint">所有修改会立即保存</div>
      </div>
    </Modal>
  );
}

export default SettingModal;