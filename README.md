# 豆包下载器 ProMax

豆包 AI / Dola AI 生图与视频的**双通道捕获 + 当前会话约束**下载工具，同时提供浏览器扩展与油猴脚本两种产物。

## 特性

- **双通道捕获**
  - 网络层：重写 `fetch` / `XMLHttpRequest`，直接读取响应原始文本，抗解析器变动、抗半截 JSON。
  - 解析层：补丁 `JSON.parse`，从解析后对象中拿到 `key`、`conversation_id`、提示词、`vid` 等元数据。
  - 两通道在同一 world、同一 store 合并：同 URL 只留一条记录，元数据互相补写，`sources` 标记命中通道。
- **当前会话约束**：默认只展示当前对话（`/chat/<id>`）的资源，不再把历史会话的图片串进来。
- **去水印原图**：优先使用 `image_ori_raw`，自动过滤 `watermark / pre_watermark / downsize` 预览图。
- **批量下载**：流式 ZIP 打包（streamsaver），支持并发数、文件夹、跳过已下载、按展示顺序命名。
- **视频支持**：视频可播放、可下载；AI 创作（已删除对话）资源可通过 `node_id` 解析真实地址。
- **面板能力**：会话切换、时间范围、图片/视频筛选、分页、已下载标识、删除、提示词复制、快捷键。

## 安装

### 浏览器扩展（Chrome / Edge）

1. 执行 `pnpm install && pnpm build`，产物位于 `dist/`。
2. 打开 `chrome://extensions`，开启「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择 `dist` 目录。
4. 打开 `https://www.doubao.com/chat/` 下的任意对话即可使用。

### 油猴脚本

1. 先安装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)。
2. 新建脚本，把 `dist/doubao-dl-promax.user.js` 的内容整体粘贴进去并保存。
3. 刷新豆包页面，脚本以 `document-start`、`inject-into: page` 方式注入。

## 使用

- 进入会话后，页面右侧会出现豆包头像指示器，点击或按 `Alt + D` 打开面板。
- 面板默认作用域是**当前对话**；下拉框可切换到「所有对话」「我的创作」或指定会话。
- 捕获到新图片/视频时会弹出提示，可直接点击「一键下载」。
- 「下载选中」下载勾选项，「全部下载」按当前筛选条件下载全部可见资源。

### 文件名模板变量

| 变量 | 说明 |
|---|---|
| `${conversation_id}` | 会话 ID |
| `${message_id}` | 消息 ID |
| `${index_in_conv}` | 消息在会话中的序号 |
| `${creation.image.key}` | 资源 key |
| `${tts_content}` | 消息文本（用作文件夹名） |

模板中缺失的变量会保留原占位符，不会产生 `undefined` 文件名。

## 已知限制

- 捕获记录只存在于页面生命周期内：切换会话保留，**刷新页面后重新捕获**；下载记录、设置、删除记录持久化在 IndexedDB。
- 网络层只能看到 URL 与部分字段，缺失元数据的记录会显示为「未知会话」，需要解析层补齐。
- 视频真实地址由接口实时换取，链接带时效性，不适合长期保存。
- 仅支持 `doubao.com/chat/*` 与 `dola.com/chat/*` 路由。

## 调试

页面控制台提供捕获调试接口：

```js
window.__DD_CAPTURE__.stats()          // 总数、按会话/按通道统计
window.__DD_CAPTURE__.records()        // 当前记录快照
window.__DD_CAPTURE__.activeConversationId
window.__DD_CAPTURE__.clear()
```

## 开发

```bash
pnpm install     # 安装依赖
pnpm dev         # 开发模式
pnpm test        # 单元测试（vitest）
pnpm build       # 类型检查 + 构建双产物
```

目录结构：

```
src/
├─ capture/     捕获层（network / parse / store / extract / route / adapter，零 React 依赖）
├─ components/  面板 UI（MainPanel、ImageCard、SettingModal、Indicator…）
├─ hooks/       数据与交互 hooks
├─ db/          Dexie（下载记录 / 设置 / 已删除 key）
├─ api/         视频与 node 信息接口
└─ utils/       作用域、媒体筛选、文件名模板等纯函数
```

更详细的架构与里程碑见 [PLAN.md](./PLAN.md)。