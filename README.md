# 豆包下载器 ProMax

<p align="center">
  <img src="./src/assets/logo.png" alt="豆包下载器 ProMax" width="30%" />
</p>

豆包 AI / Dola AI 生图与视频的捕获与批量下载工具。基于 React 19 + Semi UI 构建面板，同时产出浏览器扩展与油猴脚本两种形式，支持图片与视频的去水印原文件下载。

## 功能特性

- 双通道捕获，互为补充
  - 网络层：重写 `fetch` 与 `XMLHttpRequest`，直接读取响应原文，不受前端解析器改动影响，也能从半截 JSON 中提取 URL。
  - 解析层：补丁 `JSON.parse`，从解析后的对象中获取 `key`、`conversation_id`、`gen_params`、`vid`、`node_id` 等元数据。
  - 两个通道共用同一个 store，同一 URL 只保留一条记录，元数据互相补写。
- 会话归属清晰
  - 地址栏路由是「当前会话」的唯一权威来源，请求体中的 `conversation_id` 只用于标记归属，不会改写当前会话。
  - 响应中出现多个会话 ID 时判定为归属不明，不再猜测归属。
  - 归属不明的记录不会出现在任何对话作用域中，避免无关图片混入列表与下载队列。
- 去水印原图
  - 优先使用 `image_ori_raw`，自动排除 `watermark`、`pre_watermark`、`downsize` 等预览图。
  - 缩略图不会覆盖已捕获的原图地址。
- 批量下载
  - 单张直接保存，多张以流式 ZIP 打包（streamsaver），边下边写，不占内存。
  - 支持并发数控制、按会话建文件夹、跳过已下载、按列表展示顺序命名。
- 视频支持
  - 视频可在面板中播放，也可下载。
  - 「我的创作」中的资源通过 `node_id` 换取真实文件地址。
- 面板能力
  - 作用域切换（当前对话 / 所有对话 / 我的创作 / 指定会话）、时间范围、图片视频筛选、分页。
  - 已下载标识、提示词查看与复制、删除（本地隐藏）。
- 交互细节
  - 捕获到新媒体时弹出通知，可直接一键下载。
  - 面板可通过右侧豆包头像指示器打开，也可使用快捷键（默认 `Alt + D`）。

## 安装

### 浏览器扩展（Chrome / Edge）

1. 执行 `pnpm install && pnpm build`，产物位于 `dist/`。
2. 打开 `chrome://extensions`，开启「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择 `dist` 目录。
4. 打开 `https://www.doubao.com/chat/` 或 `https://www.dola.com/chat/` 下的任意对话。

### 油猴脚本

1. 安装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)。
2. 新建脚本，将 `dist/doubao-dl-promax.user.js` 的内容整体粘贴保存。
3. 刷新页面，脚本以 `document-start`、`inject-into: page` 注入到页面主世界。

## 使用

进入对话后，页面右侧会出现豆包头像指示器。点击它或按下快捷键即可打开面板，默认作用域为「当前对话」。

下拉框可切换作用域：

| 作用域 | 说明 |
|---|---|
| 当前对话 | 只显示地址栏对应会话的资源 |
| 所有对话 | 显示全部已识别归属的会话资源，不含「我的创作」与归属不明记录 |
| 我的创作 | 只显示 AI 创作（已删除对话）中的资源 |
| 指定会话 | 只显示所选会话的资源 |

列表中的操作：

- 勾选条目后点击「下载选中」，按当前筛选结果下载全部可见资源则点击「全部下载」。
- 「提示词」打开弹窗展示该图的 `gen_params`，点击「复制」写入剪贴板。
- 「删除」将该资源写入本地隐藏名单，仅影响面板展示，不会删除已捕获数据，也不会影响豆包侧原图。可在设置中恢复。

## 设置项

设置面板分为「下载行为」「文件与目录」「视频」「通用」四个分组。

| 设置 | 默认值 | 说明 |
|---|---|---|
| 对话列表显示无水印原图 | 开 | 优先展示可直接保存的原始图片 |
| 跳过已下载的图片 | 开 | 下载时跳过 IndexedDB 中已记录的资源 |
| 按展示顺序下载 | 关 | 在文件名前追加列表序号 |
| 下载图片并发数 | 5 | 取值 1 到 32 |
| 自定义图片文件名 | 见下 | 支持模板变量 |
| 为会话创建文件夹 | 关 | 以消息文本作为文件夹名 |
| 开启 15 秒视频 | 关 | 识别并提供 15 秒视频下载 |
| 显示捕获通知 | 开 | 捕获到新媒体时弹出通知 |
| 隐藏指示器 | 关 | 隐藏右侧头像入口 |
| 面板快捷键 | `Alt + D` | 使用 `+` 分隔修饰键与按键，留空则停用 |
| 恢复已移除的图片 | - | 清空本地隐藏名单，把点过「删除」的资源重新显示出来 |

### 文件名模板变量

| 变量 | 说明 |
|---|---|
| `${conversation_id}` | 会话 ID |
| `${message_id}` | 消息 ID |
| `${index_in_conv}` | 消息在会话中的序号 |
| `${creation.image.key}` | 资源 key |
| `${tts_content}` | 消息文本 |

模板中缺失的变量会保留原占位符，不会生成包含 `undefined` 的文件名。图片扩展名固定为 `png`，视频为 `mp4`，路径中的 `/` 会被替换为 `_`。

## 架构说明

捕获层不依赖 React，独立于 UI 运行，便于测试与复用。

```
src/capture/
  network.ts   重写 fetch / XHR，读取响应原文
  parse.ts     补丁 JSON.parse，提取结构化元数据
  extract.ts   从文本中提取资源 URL 与会话 ID（含流式扫描器）
  store.ts     内存记录、会话状态与合并规则
  route.ts     监听地址栏变化，维护当前会话
  adapter.ts   把原始命中转换为 ConvMessage
  index.ts     安装入口与调试接口
```

关键约定：

- 同一 URL 只保留一条记录；后到的元数据只补空字段，不覆盖已有值。
- 缩略图不得替换原图：`shouldReplaceUrl` 只允许「缩略图 -> 原图」的升级。
- 当前会话以路由为准，请求体中的会话 ID 仅在路由尚无会话时用于建立初始状态。
- 流式响应中会话 ID 通常只出现一次，扫描器跨分块累积，出现多个不同 ID 时视为归属不明。

持久化使用 Dexie（IndexedDB，库名 `DouBaoDownloader`）：

| 表 | 内容 |
|---|---|
| `downloaded` | 已下载 URL，用于「跳过已下载」与已下载标识 |
| `setting` | 用户设置 |
| `deleted` | 被隐藏的资源 key |

## 调试

页面控制台提供捕获调试接口：

```js
window.__DD_CAPTURE__.stats()                  // 总数、按会话与通道统计
window.__DD_CAPTURE__.records()                // 当前记录快照，含 conversationId
window.__DD_CAPTURE__.debug()                  // 内部状态快照
window.__DD_CAPTURE__.activeConversationId     // 当前会话 ID
window.__DD_CAPTURE__.clear()                  // 清空内存记录
```

排查「图片混入其他对话」时，可用 `records()` 检查每条记录的 `conversationId`：为空表示归属不明，不会进入任何对话作用域。

## 开发

```bash
pnpm install     # 安装依赖
pnpm dev         # 开发模式
pnpm test        # 单元测试（vitest）
pnpm build       # 类型检查 + 构建双产物
```

技术栈：React 19、TypeScript、Vite 7、Semi UI、Tailwind CSS v4、Dexie、vitest + Testing Library。

目录结构：

```
src/
  capture/      捕获层（零 React 依赖）
  components/   面板 UI（MainPanel、ImageCard、SettingModal、Indicator 等）
  hooks/        数据与交互 hooks
  context/      React Context
  db/           Dexie 表结构与设置默认值
  api/          视频与 node 信息接口
  utils/        作用域过滤、媒体筛选、文件名模板、快捷键等纯函数
```

注意：React 19 不再从 `react-dom` 默认导出 `createRoot`，Semi 的命令式 API（`Modal.info`、`Toast`、`Notification`）需要显式注入。项目在入口调用 `injectSemiCreateRoot()` 完成注入，新增命令式调用时无需重复处理。

## 已知限制

- 捕获记录仅存在于页面生命周期内，刷新后需要重新捕获；已下载记录、设置与隐藏名单会持久化。
- 网络层只能拿到 URL 与部分字段，元数据依赖解析层补齐。
- 视频真实地址由接口实时换取，带有时效性，不适合长期保存。
- 仅支持 `doubao.com/chat/*` 与 `dola.com/chat/*` 路由。
