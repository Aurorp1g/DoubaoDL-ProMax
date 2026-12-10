import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import monkey from "vite-plugin-monkey";
import tailwindcss from "@tailwindcss/vite";
import { viteStaticCopy } from "vite-plugin-static-copy";
import packageJson from "./package.json";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    monkey({
      entry: "src/main.tsx",
      userscript: {
        name: "豆包下载器 ProMax",
        description: "豆包AI/DolaAI生图与视频双通道捕获、去水印批量下载",
        icon: "https://lf-flow-web-cdn.doubao.com/obj/flow-doubao/doubao/chat/static/image/logo-icon-white-bg.72df0b1a.png",
        namespace: "doubao-dl-promax",
        match: ["https://www.doubao.com/chat/*", "https://www.dola.com/chat/*"],
        "run-at": "document-start",
        "inject-into": "page",
        grant: "none",
      },
    }),
    viteStaticCopy({
      targets: [
        {
          src: "manifest.json",
          dest: "",
          transform: (contents) => {
            const manifest = JSON.parse(contents);
            manifest.version = packageJson.version;
            return JSON.stringify(manifest);
          },
        },
        {
          src: "popup.html",
          dest: "",
          rename: {
            stripBase: true,
          },
        },
        {
          src: "preview/*.png",
          dest: "",
        },
        {
          src: "src/assets/logo.png",
          dest: "",
          rename: {
            stripBase: true,
          },
        },
      ],
      hook: "writeBundle",
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
    __BUILD_TIME__: JSON.stringify(new Date().toLocaleString()),
  },
});