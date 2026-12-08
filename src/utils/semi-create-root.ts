import { createRoot } from "react-dom/client";
import { semiGlobal } from "@douyinfe/semi-ui-19";

/**
 * Semi 的命令式 API（Modal.info / Toast / Notification）依赖注入的 createRoot，
 * React 19 不再从 react-dom 默认导出 createRoot，必须显式注入，
 * 否则调用时只会打印警告且不渲染任何内容。
 */
export function injectSemiCreateRoot() {
  semiGlobal.config.createRoot = createRoot;
}