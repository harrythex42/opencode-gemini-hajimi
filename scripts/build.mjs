import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function toDataUri(relPath, mime = "image/jpeg") {
  const full = path.join(rootDir, relPath);
  if (!fs.existsSync(full)) throw new Error(`Missing image asset: ${full}`);
  return `data:${mime};base64,${fs.readFileSync(full).toString("base64")}`;
}

const ASSETS = {
  starweaverBase: toDataUri("assets/hajimi-starweaver-base-opt.jpg"),
  starweaverBlink: toDataUri("assets/hajimi-starweaver-blink-eyes.jpg"),
  starweaverDayBase: toDataUri("assets/hajimi-starweaver-day-base-opt.jpg"),
  starweaverDayBlink: toDataUri("assets/hajimi-starweaver-day-blink-eyes.jpg"),
};

const stripExports = (src) => src.replace(/^export\s+(const|function)\s+/gm, "$1 ");
const live2dSource = stripExports(fs.readFileSync(path.join(rootDir, "src", "live2d.js"), "utf8"));
const reactSource = stripExports(fs.readFileSync(path.join(rootDir, "src", "react.js"), "utf8"));
const coreSource = stripExports(fs.readFileSync(path.join(rootDir, "src", "core.js"), "utf8"));
const combinedEngine = `${live2dSource}\n\n${reactSource}\n\n${coreSource}`;

const schemeInitInlineScript = `(function () {
      var q = new URLSearchParams(window.location.search).get("scheme");
      var explicit = q === "light" || q === "dark";
      if (explicit) {
        document.documentElement.dataset.colorScheme = q;
      } else if (window.matchMedia) {
        var mq = window.matchMedia("(prefers-color-scheme: light)");
        document.documentElement.dataset.colorScheme = mq.matches ? "light" : "dark";
        if (typeof mq.addEventListener === "function") {
          mq.addEventListener("change", function (e) {
            if (!document.documentElement.dataset.schemeManual) {
              document.documentElement.dataset.colorScheme = e.matches ? "light" : "dark";
            }
          });
        }
      } else {
        document.documentElement.dataset.colorScheme = "dark";
      }
    })();`;

// ---------------------------------------------------------------------------
// 1. Build dist/gui-experimental.cjs (OpenCode Desktop 2.2+ GUI Plugin)
// ---------------------------------------------------------------------------
const cjsBundle = `"use strict";
Object.defineProperties(exports, {
  __esModule: { value: true },
  [Symbol.toStringTag]: { value: "Module" },
});

let gui = null;
let solid = null;
try {
  gui = require("@opencode/plugin/gui");
} catch (_) {
  gui = null;
}
try {
  solid = require("solid-js");
} catch (_) {
  solid = null;
}

const HAJIMI_ASSETS = ${JSON.stringify(ASSETS)};

${combinedEngine}

const pluginSpec = {
  i18n: {
    en: {
      "command.replayBoot": "Gemini Hajimi: Replay Boot Animation",
      "command.wink": "Gemini Hajimi: Trigger Wink & Astrolabe Flare",
      "command.toggleBackdrop": "Gemini Hajimi: Toggle Animated Backdrop",
      "command.cycleIntensity": "Gemini Hajimi: Cycle Backdrop Intensity",
      "command.toggleReact": "Gemini Hajimi: Toggle Session State Reactions",
      "command.toggleTalk": "Gemini Hajimi: Toggle Speech Bubble Lines",
      "command.previewState": "Gemini Hajimi: Preview Reaction State (Dev)",
    },
    zh: {
      "command.replayBoot": "Gemini 哈吉米：重播开场动画",
      "command.wink": "Gemini 哈吉米：触发 Wink + 掌心法阵爆发",
      "command.toggleBackdrop": "Gemini 哈吉米：开关动图背景",
      "command.cycleIntensity": "Gemini 哈吉米：切换背景强度",
      "command.toggleReact": "Gemini 哈吉米：开关状态反应",
      "command.toggleTalk": "Gemini 哈吉米：开关气泡台词",
      "command.previewState": "Gemini 哈吉米：预览状态反应（开发）",
    },
  },
  setup(ctx) {
    const start = () => {
      const savedCfg = safeReadStorage();
      const controller = createHajimiController({
        assets: HAJIMI_ASSETS,
        style: "starweaver",
        backdropEnabled: typeof savedCfg.backdropEnabled === "boolean" ? savedCfg.backdropEnabled : false,
        hostMode: "opencode",
      });
      controller.attachHost(ctx, solid);

      if (ctx && typeof ctx.add === "function" && gui && gui.Command) {
        const t = (key, fallback) =>
          typeof ctx.t === "function" ? ctx.t(key) || fallback : fallback;
        try {
          ctx.add(gui.Command, () => ({
            id: "replay-boot",
            title: t("command.replayBoot", "Gemini Hajimi: Replay Boot Animation"),
            section: "general",
            slash: { name: "hajimi-boot" },
            run: () => controller.replayBoot(),
          }));
          ctx.add(gui.Command, () => ({
            id: "wink",
            title: t("command.wink", "Gemini Hajimi: Trigger Wink"),
            section: "general",
            slash: { name: "hajimi-wink" },
            run: () => controller.triggerWink(),
          }));
          ctx.add(gui.Command, () => ({
            id: "toggle-backdrop",
            title: t("command.toggleBackdrop", "Gemini Hajimi: Toggle Animated Backdrop"),
            section: "general",
            slash: { name: "hajimi-bg" },
            run: () => controller.toggleBackdrop(),
          }));
          ctx.add(gui.Command, () => ({
            id: "cycle-intensity",
            title: t("command.cycleIntensity", "Gemini Hajimi: Cycle Backdrop Intensity"),
            section: "general",
            run: () => controller.cycleIntensity(),
          }));
          ctx.add(gui.Command, () => ({
            id: "toggle-react",
            title: t("command.toggleReact", "Gemini Hajimi: Toggle Session State Reactions"),
            section: "general",
            slash: { name: "hajimi-react" },
            run: () => controller.toggleReact(),
          }));
          ctx.add(gui.Command, () => ({
            id: "toggle-talk",
            title: t("command.toggleTalk", "Gemini Hajimi: Toggle Speech Bubble Lines"),
            section: "general",
            slash: { name: "hajimi-talk" },
            run: () => controller.toggleTalk(),
          }));
          ctx.add(gui.Command, () => ({
            id: "preview-state",
            title: t("command.previewState", "Gemini Hajimi: Preview Reaction State (Dev)"),
            section: "general",
            slash: { name: "hajimi-preview", arguments: true },
            run: (input) => controller.previewState(input),
          }));
        } catch (_) {}
      }

      const cleanup = () => controller.destroy();
      if (solid && typeof solid.onCleanup === "function") {
        try {
          solid.onCleanup(cleanup);
        } catch (_) {}
      }
      if (ctx && typeof ctx.onCleanup === "function") {
        ctx.onCleanup(cleanup);
      }
      return controller;
    };

    if (typeof document !== "undefined" && document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", start, { once: true });
    } else {
      return start();
    }
  },
};

exports.default =
  gui && gui.Plugin && typeof gui.Plugin.define === "function"
    ? gui.Plugin.define(pluginSpec)
    : pluginSpec;
exports.createHajimiController = createHajimiController;
exports.createHajimiReactor = createHajimiReactor;
exports.readHajimiSessionSnapshot = readHajimiSessionSnapshot;
exports.mountHajimiBoot = mountHajimiBoot;
exports.mountHajimiBackdrop = mountHajimiBackdrop;
exports.mountLive2DHajimi = mountLive2DHajimi;
`;

fs.mkdirSync(path.join(rootDir, "dist"), { recursive: true });
fs.writeFileSync(path.join(rootDir, "dist", "gui-experimental.cjs"), cjsBundle, "utf8");

// ---------------------------------------------------------------------------
// 2. Build standalone Starweaver Live Wallpapers (day & night adaptive)
// ---------------------------------------------------------------------------
function makeStarweaverWallpaperHtml(title) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <script>
    ${schemeInitInlineScript}
  </script>
  <style>
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #05030e;
    }
    html[data-color-scheme="light"],
    html[data-color-scheme="light"] body {
      background: #f3f0fb;
    }
  </style>
</head>
<body>
  <script>
    (function () {
      const HAJIMI_ASSETS = ${JSON.stringify(ASSETS)};
      ${combinedEngine}
      const bg = mountHajimiBackdrop({
        assets: HAJIMI_ASSETS,
        style: "starweaver",
        enabled: true,
        intensity: "vivid",
        hostMode: "wallpaper",
      });
      // Click anywhere on standalone live wallpaper to trigger a playful wink, ear twitch & palm astrolabe flare
      window.addEventListener("pointerdown", () => bg.triggerWink(Math.random() < 0.72 ? "winkL" : "winkR"));
    })();
  </script>
</body>
</html>
`;
}

fs.mkdirSync(path.join(rootDir, "backdrop", "wallpapers"), { recursive: true });
fs.writeFileSync(
  path.join(rootDir, "backdrop", "gemini-hajimi-live-wallpaper.html"),
  makeStarweaverWallpaperHtml("Gemini Hajimi · Starweaver Live2D Wallpaper"),
  "utf8"
);
fs.writeFileSync(
  path.join(rootDir, "backdrop", "wallpapers", "01-星穹织梦-Live2D.html"),
  makeStarweaverWallpaperHtml("星穹织梦 · Gemini Hajimi Live2D"),
  "utf8"
);

// ---------------------------------------------------------------------------
// 3. Build preview/index.html (Interactive Starweaver OpenCode Desktop Simulator)
// ---------------------------------------------------------------------------
const previewHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>OpenCode Desktop · Starweaver Gemini Hajimi Live2D Preview</title>
  <script>
    ${schemeInitInlineScript}
  </script>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #060411;
      color: #ede9fe;
      font-family: "SF Pro Display", "Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
    }
    html[data-color-scheme="light"],
    html[data-color-scheme="light"] body {
      background: #f3f0fb;
      color: #2e1e4c;
    }

    .oc-shell {
      position: relative;
      z-index: 2;
      display: grid;
      grid-template-columns: 242px 1fr;
      grid-template-rows: 46px 1fr;
      width: 100%;
      height: 100%;
    }

    .oc-titlebar {
      grid-column: 1 / -1;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 18px;
      background: rgba(8, 5, 22, 0.72);
      border-bottom: 1px solid rgba(196, 181, 253, 0.16);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
    }
    html[data-color-scheme="light"] .oc-titlebar {
      background: rgba(248, 246, 255, 0.76);
      border-bottom-color: rgba(124, 92, 200, 0.16);
    }

    .oc-traffic { display: flex; align-items: center; gap: 8px; }
    .oc-dot { width: 11px; height: 11px; border-radius: 50%; }
    .oc-dot.r { background: #fb7185; }
    .oc-dot.y { background: #fcd34d; }
    .oc-dot.g { background: #34d399; }

    .oc-brand {
      font-family: "SF Mono", ui-monospace, Menlo, monospace;
      font-size: 12px;
      letter-spacing: 0.12em;
      color: #f0abfc;
    }
    html[data-color-scheme="light"] .oc-brand {
      color: #6d28d9;
    }

    .oc-toolbar { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }

    .oc-pill {
      appearance: none;
      border: 1px solid rgba(196, 181, 253, 0.28);
      background: rgba(139, 92, 246, 0.16);
      color: #f3e8ff;
      font-family: "SF Mono", ui-monospace, Menlo, monospace;
      font-size: 11px;
      padding: 5px 10px;
      border-radius: 999px;
      cursor: pointer;
      transition: background 180ms ease, border-color 180ms ease, transform 160ms ease;
    }
    .oc-pill:hover {
      background: rgba(139, 92, 246, 0.36);
      border-color: rgba(253, 230, 138, 0.72);
      transform: translateY(-1px);
    }
    .oc-pill.primary {
      background: linear-gradient(120deg, rgba(168, 85, 247, 0.72), rgba(236, 72, 153, 0.56));
      border-color: rgba(245, 208, 254, 0.65);
      font-weight: 600;
    }
    html[data-color-scheme="light"] .oc-pill {
      border-color: rgba(124, 92, 200, 0.28);
      background: rgba(255, 255, 255, 0.68);
      color: #3b2366;
    }
    html[data-color-scheme="light"] .oc-pill:hover {
      background: rgba(237, 233, 254, 0.92);
      border-color: rgba(202, 148, 36, 0.65);
    }
    html[data-color-scheme="light"] .oc-pill.primary {
      background: rgba(124, 92, 200, 0.86);
      border-color: rgba(109, 40, 217, 0.55);
      color: #ffffff;
    }

    .oc-sidebar {
      padding: 16px 14px;
      background: rgba(9, 6, 24, 0.56);
      border-right: 1px solid rgba(196, 181, 253, 0.12);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    html[data-color-scheme="light"] .oc-sidebar {
      background: rgba(248, 245, 255, 0.62);
      border-right-color: rgba(124, 92, 200, 0.14);
    }

    .oc-side-title {
      font-family: "SF Mono", ui-monospace, Menlo, monospace;
      font-size: 10px;
      letter-spacing: 0.16em;
      color: rgba(196, 181, 253, 0.55);
      margin-bottom: 4px;
    }
    html[data-color-scheme="light"] .oc-side-title {
      color: rgba(76, 52, 122, 0.56);
    }

    .oc-session {
      padding: 9px 11px;
      border-radius: 8px;
      font-size: 13px;
      color: rgba(237, 233, 254, 0.78);
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid transparent;
    }
    .oc-session.active {
      background: rgba(168, 85, 247, 0.22);
      border-color: rgba(216, 180, 254, 0.38);
      color: #ffffff;
    }
    html[data-color-scheme="light"] .oc-session {
      color: rgba(46, 30, 76, 0.78);
      background: rgba(255, 255, 255, 0.42);
    }
    html[data-color-scheme="light"] .oc-session.active {
      background: rgba(139, 92, 246, 0.16);
      border-color: rgba(124, 92, 200, 0.32);
      color: #2e1065;
    }

    .oc-shortcuts {
      margin-top: auto;
      font-family: "SF Mono", ui-monospace, Menlo, monospace;
      font-size: 10px;
      color: rgba(196, 181, 253, 0.58);
      line-height: 1.75;
    }
    html[data-color-scheme="light"] .oc-shortcuts {
      color: rgba(76, 52, 122, 0.62);
    }

    .oc-main {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 26px 30px;
      background: linear-gradient(95deg, rgba(6, 4, 18, 0.55) 0%, rgba(6, 4, 18, 0.24) 48%, rgba(6, 4, 18, 0.04) 100%);
    }
    html[data-color-scheme="light"] .oc-main {
      background: linear-gradient(95deg, rgba(243, 240, 251, 0.52) 0%, rgba(243, 240, 251, 0.16) 46%, rgba(243, 240, 251, 0) 100%);
    }

    .oc-chat {
      max-width: 520px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .oc-msg {
      padding: 14px 17px;
      border-radius: 14px;
      background: rgba(12, 8, 30, 0.62);
      border: 1px solid rgba(196, 181, 253, 0.18);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      line-height: 1.62;
      font-size: 13.5px;
    }
    .oc-msg .oc-role {
      font-family: "SF Mono", ui-monospace, Menlo, monospace;
      font-size: 11px;
      letter-spacing: 0.12em;
      color: #f0abfc;
      margin-bottom: 6px;
    }
    html[data-color-scheme="light"] .oc-msg {
      background: rgba(255, 255, 255, 0.66);
      border-color: rgba(124, 92, 200, 0.18);
      color: #2e1e4c;
    }
    html[data-color-scheme="light"] .oc-msg .oc-role {
      color: #6d28d9;
    }

    .oc-composer {
      max-width: 520px;
      padding: 13px 16px;
      border-radius: 14px;
      background: rgba(12, 8, 30, 0.68);
      border: 1px solid rgba(196, 181, 253, 0.24);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      display: flex;
      align-items: center;
      justify-content: space-between;
      color: rgba(221, 214, 254, 0.68);
      font-size: 13px;
    }
    html[data-color-scheme="light"] .oc-composer {
      background: rgba(255, 255, 255, 0.72);
      border-color: rgba(124, 92, 200, 0.22);
      color: rgba(59, 35, 102, 0.68);
    }
    .oc-composer-tag {
      color: #fde68a;
      font-family: "SF Mono", ui-monospace, Menlo, monospace;
      font-size: 11px;
    }
    html[data-color-scheme="light"] .oc-composer-tag {
      color: #b4821c;
    }

    @media (max-width: 760px) {
      .oc-shell { grid-template-columns: 1fr; }
      .oc-sidebar { display: none; }
    }
  </style>
</head>
<body>
  <div class="oc-shell">
    <header class="oc-titlebar">
      <div class="oc-traffic">
        <span class="oc-dot r"></span>
        <span class="oc-dot y"></span>
        <span class="oc-dot g"></span>
        <span class="oc-brand" style="margin-left:10px;">OPENCODE DESKTOP · STARWEAVER LIVE2D</span>
      </div>
      <div class="oc-toolbar">
        <button id="btn-replay" class="oc-pill primary">✦ 重播开场动画</button>
        <button id="btn-scheme" class="oc-pill">明 / 暗: 深色</button>
        <button id="btn-wink" class="oc-pill">✦ Wink + 法阵爆发</button>
        <button id="btn-bg" class="oc-pill">动图背景: 开</button>
        <button id="btn-intensity" class="oc-pill">强度: 炫酷</button>
      </div>
    </header>

    <aside class="oc-sidebar">
      <div class="oc-side-title">SESSIONS</div>
      <div class="oc-session active">✦ 星穹织梦 · 日夜自适应</div>
      <div class="oc-shortcuts">
        <div>ALT+SHIFT+H · 重播开场动画</div>
        <div>ALT+SHIFT+B · 开关动图背景</div>
        <div>ALT+SHIFT+I · 切换背景强度</div>
      </div>
    </aside>

    <main class="oc-main">
      <div class="oc-chat">
        <div class="oc-msg">
          <div class="oc-role">✦ 星穹织梦 · 单图着色器动态背景</div>
          <div>
            晃动鼠标看她的<strong>红金异瞳眼神跟随 + 光标星尘拖尾</strong>；抬手掌心悬浮<strong>实时 3D 旋转金紫星轨法阵</strong>，定时自动眨眼、单眼 Wink、猫耳轻抖、长发轻拂。
          </div>
        </div>
        <div class="oc-msg">
          <div class="oc-role">✦ 浅色 / 深色自动切换</div>
          <div>
            点顶部「明 / 暗」即可原地切换白天晴空立绘与夜晚星空立绘（网址支持 <code>?scheme=light</code> / <code>?scheme=dark</code>），浅色下自动关掉夜空极光并调柔粒子与法阵配色。
          </div>
        </div>
      </div>

      <div class="oc-composer">
        <span>Ask OpenCode anything...</span>
        <span class="oc-composer-tag">STARWEAVER · LIVE2D ✦</span>
      </div>
    </main>
  </div>

  <script>
    (function () {
      const HAJIMI_ASSETS = ${JSON.stringify(ASSETS)};
      ${combinedEngine}

      const params = new URLSearchParams(window.location.search);
      const skipInitialBoot = params.get("noboot") === "1";

      const controller = createHajimiController({
        assets: HAJIMI_ASSETS,
        style: "starweaver",
        bootEnabled: !skipInitialBoot,
        bootMode: "always",
        backdropEnabled: true,
        backdropIntensity: "vivid",
        hostMode: "preview",
      });

      const intensityNames = { soft: "柔和", balanced: "标准", vivid: "炫酷" };
      const btnReplay = document.getElementById("btn-replay");
      const btnScheme = document.getElementById("btn-scheme");
      const btnWink = document.getElementById("btn-wink");
      const btnBg = document.getElementById("btn-bg");
      const btnIntensity = document.getElementById("btn-intensity");

      const syncLabels = () => {
        const st = controller.backdrop.getState();
        const curScheme = document.documentElement.dataset.colorScheme === "light" ? "light" : "dark";
        btnScheme.textContent = "明 / 暗: " + (curScheme === "light" ? "浅色" : "深色");
        btnBg.textContent = "动图背景: " + (st.enabled ? "开" : "关");
        btnIntensity.textContent = "强度: " + (intensityNames[st.intensity] || st.intensity);
      };
      syncLabels();

      btnReplay.addEventListener("click", () => controller.replayBoot());
      btnScheme.addEventListener("click", () => {
        const cur = document.documentElement.dataset.colorScheme === "light" ? "light" : "dark";
        document.documentElement.dataset.schemeManual = "1";
        document.documentElement.dataset.colorScheme = cur === "light" ? "dark" : "light";
        syncLabels();
      });
      btnWink.addEventListener("click", () => controller.triggerWink());
      btnBg.addEventListener("click", () => {
        controller.toggleBackdrop();
        syncLabels();
      });
      btnIntensity.addEventListener("click", () => {
        controller.cycleIntensity();
        syncLabels();
      });
    })();
  </script>
</body>
</html>
`;

fs.mkdirSync(path.join(rootDir, "preview"), { recursive: true });
fs.writeFileSync(path.join(rootDir, "preview", "index.html"), previewHtml, "utf8");

console.log("Built Starweaver day/night suite successfully:");
console.log(" - dist/gui-experimental.cjs");
console.log(" - backdrop/gemini-hajimi-live-wallpaper.html");
console.log(" - backdrop/wallpapers/01-星穹织梦-Live2D.html");
console.log(" - preview/index.html");
