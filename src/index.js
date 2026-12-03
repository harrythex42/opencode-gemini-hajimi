// Server-side entrypoint matching OpenCode 2.4.x Plugin.define contract.
// All desktop boot animation & Live2D animated backdrop logic runs in ./dist/gui-experimental.cjs.
let mod = null;
try {
  mod = await import("@opencode/plugin");
} catch (_) {
  mod = null;
}

const spec = {
  id: "opencode-gemini-hajimi",
  async setup() {},
};

export default mod && mod.Plugin && typeof mod.Plugin.define === "function"
  ? mod.Plugin.define(spec)
  : spec;
