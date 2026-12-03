import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

// 1. Verify server-side ESM entrypoint loads cleanly (OpenCode 2.4.x Plugin.define spec)
const serverMod = await import(path.join(rootDir, "src", "index.js"));
assert.equal(serverMod.default.id, "opencode-gemini-hajimi");
assert.equal(typeof serverMod.default.setup, "function");
await serverMod.default.setup();

// 2. Verify built artifacts exist, embed Starweaver night+day assets, and exclude removed styles/HUD
const cjsPath = path.join(rootDir, "dist", "gui-experimental.cjs");
const wallpaperPath = path.join(rootDir, "backdrop", "gemini-hajimi-live-wallpaper.html");
const starweaverWallpaperPath = path.join(rootDir, "backdrop", "wallpapers", "01-星穹织梦-Live2D.html");
const previewPath = path.join(rootDir, "preview", "index.html");

const generatedFiles = [cjsPath, wallpaperPath, starweaverWallpaperPath, previewPath];
const removedStyleTokens = ["matureBase", "hajimi-gemini", "元气星环", "异瞳夜空"];
const removedBootTokens = [
  "ACCESS GRANTED",
  "STARLINK SYNC",
  "SIGNAL: VIOLET",
  "runScrambleDecode",
  "hj-scanline",
  "hj-shutter",
  "hj-grid",
  "hj-eq",
];

for (const file of generatedFiles) {
  assert.ok(fs.existsSync(file), `Missing built file: ${file}`);
  const content = fs.readFileSync(file, "utf8");
  assert.ok(content.includes("starweaverBase"), `${file} must embed Starweaver night base`);
  assert.ok(content.includes("starweaverBlink"), `${file} must embed Starweaver night blink strip`);
  assert.ok(content.includes("starweaverDayBase"), `${file} must embed Starweaver day base`);
  assert.ok(content.includes("starweaverDayBlink"), `${file} must embed Starweaver day blink strip`);
  assert.ok(content.includes("drawPalmAstrolabe"), `${file} must include palm 3D astrolabe FX`);
  assert.ok(content.includes("mountLive2DHajimi"), `${file} must include WebGL Live2D engine`);
  assert.ok(content.includes("mountHajimiBoot"), `${file} must include boot animation engine`);
  assert.ok(content.includes("uDayMode"), `${file} must include uDayMode shader uniform`);

  for (const token of removedStyleTokens) {
    assert.equal(content.includes(token), false, `${file} must not contain removed style token: ${token}`);
  }
  for (const token of removedBootTokens) {
    assert.equal(content.includes(token), false, `${file} must not contain removed boot token: ${token}`);
  }
}

// Verify day assets in dist are actual JPEG data URIs
const cjsText = fs.readFileSync(cjsPath, "utf8");
assert.match(cjsText, /"starweaverDayBase":"data:image\/jpeg;base64,[A-Za-z0-9+/=]{1000,}"/);
assert.match(cjsText, /"starweaverDayBlink":"data:image\/jpeg;base64,[A-Za-z0-9+/=]{1000,}"/);

// Verify bundle safety constraints: no network APIs and only allowed require() targets
assert.equal(cjsText.includes("fetch("), false, "Bundle must not contain fetch(");
assert.equal(cjsText.includes("XMLHttpRequest"), false, "Bundle must not contain XMLHttpRequest");
assert.equal(cjsText.includes("WebSocket("), false, "Bundle must not contain WebSocket(");
const requireMatches = [...cjsText.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]);
assert.deepEqual(
  requireMatches.sort(),
  ["@opencode/plugin/gui", "solid-js"],
  `Unexpected require() calls in bundle: ${requireMatches.join(", ")}`
);

// 3. Verify dist/gui-experimental.cjs loads cleanly with mocked @opencode/plugin/gui host
const registeredCommands = [];
let defineCalled = false;
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@opencode/plugin/gui") {
    return {
      Plugin: {
        define(spec) {
          defineCalled = true;
          return { __defined: true, ...spec };
        },
      },
      Command: Symbol("Command"),
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

try {
  const require = Module.createRequire(import.meta.url);
  delete require.cache[cjsPath];
  const pluginBundle = require(cjsPath);
  const plugin = pluginBundle.default;

  assert.equal(defineCalled, true);
  assert.equal(typeof plugin.setup, "function");

  let cleanupFn = null;
  const mockCtx = {
    t: (k) => plugin.i18n.zh[k] || k,
    add(type, factory) {
      registeredCommands.push({ type, value: factory() });
    },
    onCleanup(fn) {
      cleanupFn = fn;
    },
  };

  const ctrl = plugin.setup(mockCtx);
  assert.equal(registeredCommands.length, 7, "Should register 7 Command Palette entries");
  assert.deepEqual(
    registeredCommands.map((c) => c.value.id),
    [
      "replay-boot",
      "wink",
      "toggle-backdrop",
      "cycle-intensity",
      "toggle-react",
      "toggle-talk",
      "preview-state",
    ]
  );
  const previewCmd = registeredCommands.find((c) => c.value.id === "preview-state");
  assert.equal(previewCmd?.value?.slash?.name, "hajimi-preview");
  assert.equal(previewCmd?.value?.slash?.arguments, true);
  assert.equal(typeof cleanupFn, "function");
  assert.equal(ctrl.toggleStyle, undefined, "toggleStyle must be removed");
  assert.equal(typeof ctrl.triggerWink, "function");
  assert.equal(typeof ctrl.toggleReact, "function");
  assert.equal(typeof ctrl.toggleTalk, "function");
  assert.equal(typeof ctrl.previewState, "function");

  // Verify default config & legacy style fallback
  const cfg = ctrl.getConfig();
  assert.equal(cfg.style, "starweaver");
  assert.equal(cfg.reactEnabled, true);
  assert.equal(cfg.talkEnabled, true);
  assert.equal(ctrl.toggleReact(), false);
  assert.equal(ctrl.toggleTalk(), false);

  const legacyMatureCtrl = pluginBundle.createHajimiController({ assets: {}, style: "mature", bootEnabled: false });
  assert.equal(legacyMatureCtrl.getConfig().style, "starweaver");
  legacyMatureCtrl.destroy();
  const legacyCuteCtrl = pluginBundle.createHajimiController({ assets: {}, style: "cute", bootEnabled: false });
  assert.equal(legacyCuteCtrl.getConfig().style, "starweaver");
  legacyCuteCtrl.destroy();

  // Verify readHajimiSessionSnapshot handles all key states
  const mockSession = (status, messages, permissions = [], forms = [], background = []) => ({
    sessions: {
      current: () => ({
        id: "s1",
        key: "sidecar\ns1",
        background,
        server: {
          data: {
            session: {
              status: (id) => (id === "s1" ? status : "idle"),
              get: () => ({ id: "s1" }),
              list: () => [{ id: "s1" }],
              family: () => ["s1"],
              active: () => [],
              permission: { list: () => permissions },
              form: { list: () => forms },
              message: { list: () => messages },
            },
          },
        },
      }),
    },
  });
  assert.equal(pluginBundle.readHajimiSessionSnapshot(mockSession("idle", [])).baseState, "idle");
  assert.equal(pluginBundle.readHajimiSessionSnapshot(mockSession("running", [])).baseState, "thinking");
  assert.equal(
    pluginBundle.readHajimiSessionSnapshot(
      mockSession("running", [{ type: "assistant", content: [{ type: "text", text: "hi" }] }])
    ).baseState,
    "typing"
  );
  const buildSnap = pluginBundle.readHajimiSessionSnapshot(
    mockSession("running", [{ type: "assistant", content: [{ type: "tool", name: "read_file" }] }])
  );
  assert.equal(buildSnap.baseState, "building");
  assert.equal(buildSnap.toolCategory, "read");
  assert.equal(
    pluginBundle.readHajimiSessionSnapshot(mockSession("running", [], [{ id: "p1" }])).baseState,
    "notification"
  );
  assert.equal(
    pluginBundle.readHajimiSessionSnapshot(mockSession("running", [{ type: "compaction", status: "running" }])).baseState,
    "compacting"
  );
  assert.equal(
    pluginBundle.readHajimiSessionSnapshot(
      mockSession("idle", [], [], [], [{ id: "sub1", type: "subagent", label: "helper" }])
    ).baseState,
    "subagent"
  );

  cleanupFn();
} finally {
  Module._load = originalLoad;
}

console.log("ALL STARWEAVER DAY/NIGHT & QUIET-BOOT SMOKE TESTS PASSED (5/5)");
