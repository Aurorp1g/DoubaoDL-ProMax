import { useEffect, useState } from "react";

const THEME_ATTRIBUTE = "data-theme";
const DARK_VALUE = "dark";

function readDarkMode(): boolean {
  return document.documentElement.getAttribute(THEME_ATTRIBUTE) === DARK_VALUE;
}

/**
 * 跟随豆包网页的颜色模式。
 *
 * 豆包网页通过根元素 <html> 上的 data-theme 属性标识当前主题
 * （"light" / "dark"），用户切换时该属性会动态变化。此 hook 读取初始值
 * 并通过 MutationObserver 监听变化，返回当前是否为深色模式。
 */
export function useDarkMode(): boolean {
  const [isDark, setIsDark] = useState<boolean>(readDarkMode);

  useEffect(() => {
    const sync = () => setIsDark(readDarkMode());
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [THEME_ATTRIBUTE],
    });

    return () => observer.disconnect();
  }, []);

  return isDark;
}