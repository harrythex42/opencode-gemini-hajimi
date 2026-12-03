/**
 * opencode-gemini-hajimi · Starweaver Boot Animation & Live2D Animated Backdrop engine
 * Supports automatic Light/Dark mode switching (day/night portraits & shader adaptation)
 * and a quiet, short boot sequence.
 */

export const STORAGE_KEY = "opencode.geminiHajimi.v3";

export const DEFAULT_CONFIG = {
  style: "starweaver",
  bootEnabled: true,
  bootMode: "always", // "always" | "session" | "daily"
  backdropEnabled: true,
  backdropIntensity: "balanced", // "soft" | "balanced" | "vivid"
  reactEnabled: true,
  talkEnabled: true,
  soundEnabled: true,
  shortcutsEnabled: true,
};

const INTENSITY_PRESETS = {
  soft: { opacity: 0.48, label: "柔和" },
  balanced: { opacity: 0.80, label: "标准" },
  vivid: { opacity: 1.0, label: "炫酷" },
};

const STYLE_ORDER = ["starweaver"];
const STYLE_LABELS = {
  starweaver: "星穹织梦",
};

const STYLE_ID = "oc-gemini-hajimi-styles";
const BOOT_ID = "oc-gemini-hajimi-boot";
const BACKDROP_ID = "oc-gemini-hajimi-backdrop";

function normalizeStyle(raw) {
  return STYLE_ORDER.includes(raw) ? raw : "starweaver";
}

function safeReadStorage() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    if (typeof parsed.style === "string") {
      parsed.style = normalizeStyle(parsed.style);
    }
    return parsed;
  } catch (_) {
    return {};
  }
}

function safeWriteStorage(patch) {
  try {
    const prev = safeReadStorage();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...prev, ...patch }));
  } catch (_) {}
}

function resolveColorScheme() {
  try {
    if (typeof document !== "undefined" && document.documentElement) {
      const attr =
        document.documentElement.dataset.colorScheme ||
        document.documentElement.getAttribute("data-color-scheme");
      if (attr === "light") return "light";
      if (attr === "dark") return "dark";
    }
  } catch (_) {}
  try {
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    }
  } catch (_) {}
  return "dark";
}

function createColorSchemeWatcher(onChange) {
  let current = resolveColorScheme();
  let observer = null;
  let mq = null;

  const sync = () => {
    const next = resolveColorScheme();
    if (next !== current) {
      current = next;
      if (typeof onChange === "function") onChange(current);
    }
  };

  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined" && document.documentElement) {
    try {
      observer = new MutationObserver(sync);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-color-scheme"],
      });
    } catch (_) {
      observer = null;
    }
  }

  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    try {
      mq = window.matchMedia("(prefers-color-scheme: light)");
      if (typeof mq.addEventListener === "function") mq.addEventListener("change", sync);
    } catch (_) {
      mq = null;
    }
  }

  return {
    get() {
      return current;
    },
    destroy() {
      if (observer) {
        try {
          observer.disconnect();
        } catch (_) {}
        observer = null;
      }
      if (mq && typeof mq.removeEventListener === "function") {
        try {
          mq.removeEventListener("change", sync);
        } catch (_) {}
        mq = null;
      }
    },
  };
}

function isReducedMotionPreferred() {
  let media = false;
  let attr = false;
  try {
    media =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (_) {}
  try {
    attr =
      typeof document !== "undefined" &&
      document.documentElement &&
      document.documentElement.getAttribute("data-motion") === "reduce";
  } catch (_) {}
  return media || attr;
}

function resolveBootLang(explicitLang, ctx) {
  if (explicitLang === "en" || explicitLang === "zh") return explicitLang;
  try {
    const loc = ctx && ctx.locale && typeof ctx.locale.locale === "function" ? ctx.locale.locale() : "";
    if (typeof loc === "string" && loc) {
      return loc.toLowerCase().startsWith("zh") ? "zh" : "en";
    }
  } catch (_) {}
  try {
    if (typeof document !== "undefined" && document.documentElement && document.documentElement.lang) {
      return document.documentElement.lang.toLowerCase().startsWith("zh") ? "zh" : "en";
    }
  } catch (_) {}
  try {
    if (typeof navigator !== "undefined" && navigator.language) {
      return navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en";
    }
  } catch (_) {}
  return "zh";
}

function getBootGreeting(lang, now = new Date()) {
  const h = now.getHours();
  if (lang === "en") {
    const greeting =
      h >= 5 && h < 12 ? "Good morning" : h >= 12 && h < 18 ? "Good afternoon" : "Good evening";
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const dateText = `${days[now.getDay()]}, ${months[now.getMonth()]} ${now.getDate()}`;
    return { greeting, dateText, skipLabel: "Skip" };
  }
  const greeting =
    h >= 5 && h < 11
      ? "早上好"
      : h >= 11 && h < 14
      ? "中午好"
      : h >= 14 && h < 18
      ? "下午好"
      : "晚上好";
  const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
  const dateText = `${now.getMonth() + 1} 月 ${now.getDate()} 日 周${weekdays[now.getDay()]}`;
  return { greeting, dateText, skipLabel: "跳过" };
}

function pickStarweaverAssets(assets, scheme) {
  const isLight = scheme === "light";
  if (isLight && assets.starweaverDayBase && assets.starweaverDayBlink) {
    return {
      baseSrc: assets.starweaverDayBase,
      blinkSrc: assets.starweaverDayBlink,
      dayMode: true,
    };
  }
  return {
    baseSrc: assets.starweaverBase || "",
    blinkSrc: assets.starweaverBlink || "",
    dayMode: isLight,
  };
}

function shouldPlayBoot(config) {
  if (!config.bootEnabled) return false;
  if (config.bootMode === "always") return true;
  if (config.bootMode === "session") {
    try {
      if (window.sessionStorage.getItem("oc.hajimi.booted")) return false;
      window.sessionStorage.setItem("oc.hajimi.booted", "1");
    } catch (_) {}
    return true;
  }
  if (config.bootMode === "daily") {
    const today = new Date().toISOString().slice(0, 10);
    const saved = safeReadStorage();
    if (saved.lastBootDate === today) return false;
    safeWriteStorage({ lastBootDate: today });
    return true;
  }
  return true;
}

function ensureStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
:root {
  --hj-void: #05030e;
  --hj-day-bg: #f3f0fb;
  --hj-font-ui: "SF Pro Display", "Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif;
  --hj-font-mono: "SF Mono", "JetBrains Mono", "Fira Code", ui-monospace, Menlo, monospace;
}

/* ---------- QUIET BOOT OVERLAY ---------- */
#${BOOT_ID} {
  position: fixed;
  inset: 0;
  z-index: 2147483640;
  overflow: hidden;
  background: #09051a;
  color: rgba(235, 229, 252, 0.78);
  font-family: var(--hj-font-ui);
  user-select: none;
  -webkit-user-select: none;
  opacity: 1;
  transition: opacity 400ms ease;
}

:root[data-color-scheme="light"] #${BOOT_ID},
#${BOOT_ID}[data-scheme="light"] {
  background: #f3f0fb;
  color: rgba(45, 34, 74, 0.72);
}

#${BOOT_ID}[data-motion="reduce"] {
  transition: opacity 300ms ease;
}

#${BOOT_ID}.hj-exiting {
  opacity: 0;
  pointer-events: none;
}

#${BOOT_ID} .hj-live2d-layer {
  position: absolute;
  inset: 0;
  z-index: 1;
  opacity: 0;
  transform: scale(1.03);
  transition: opacity 700ms cubic-bezier(0.22, 1, 0.36, 1),
              transform 700ms cubic-bezier(0.22, 1, 0.36, 1);
}

#${BOOT_ID}.hj-phase-reveal .hj-live2d-layer {
  opacity: 1;
  transform: scale(1);
}

#${BOOT_ID}[data-motion="reduce"] .hj-live2d-layer {
  transform: none;
  transition: opacity 280ms ease;
}

#${BOOT_ID} .hj-boot-star {
  position: absolute;
  left: 41%;
  top: 43%;
  z-index: 3;
  color: #efe4ff;
  pointer-events: none;
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.82);
  transition: opacity 420ms ease, transform 480ms cubic-bezier(0.22, 1, 0.36, 1);
}

:root[data-color-scheme="light"] #${BOOT_ID} .hj-boot-star,
#${BOOT_ID}[data-scheme="light"] .hj-boot-star {
  color: #b794e6;
}

#${BOOT_ID}.hj-phase-star .hj-boot-star {
  opacity: 0.92;
  transform: translate(-50%, -50%) scale(1);
}

#${BOOT_ID}.hj-phase-reveal .hj-boot-star {
  opacity: 0;
  transform: translate(-50%, -50%) scale(1.04);
  transition: opacity 320ms ease, transform 320ms ease;
}

#${BOOT_ID}[data-motion="reduce"] .hj-boot-star {
  display: none;
}

#${BOOT_ID} .hj-boot-greeting {
  position: absolute;
  left: clamp(36px, 7.5vw, 108px);
  top: 50%;
  transform: translateY(-50%);
  z-index: 2;
  pointer-events: none;
  opacity: 0;
  transition: opacity 640ms ease;
}

#${BOOT_ID}.hj-phase-reveal .hj-boot-greeting {
  opacity: 1;
}

#${BOOT_ID}[data-motion="reduce"] .hj-boot-greeting {
  transition: opacity 280ms ease;
}

#${BOOT_ID} .hj-greeting-text {
  margin: 0;
  font-family: var(--hj-font-ui);
  font-size: 15px;
  font-weight: 400;
  letter-spacing: normal;
  line-height: 1.5;
  color: rgba(235, 229, 252, 0.78);
}

#${BOOT_ID} .hj-greeting-date {
  margin: 4px 0 0;
  font-family: var(--hj-font-ui);
  font-size: 13px;
  font-weight: 400;
  letter-spacing: normal;
  line-height: 1.4;
  color: rgba(212, 202, 242, 0.52);
}

:root[data-color-scheme="light"] #${BOOT_ID} .hj-greeting-text,
#${BOOT_ID}[data-scheme="light"] .hj-greeting-text {
  color: rgba(45, 34, 74, 0.72);
}

:root[data-color-scheme="light"] #${BOOT_ID} .hj-greeting-date,
#${BOOT_ID}[data-scheme="light"] .hj-greeting-date {
  color: rgba(68, 56, 102, 0.50);
}

#${BOOT_ID} .hj-boot-skip {
  position: absolute;
  right: 24px;
  bottom: 20px;
  z-index: 5;
  appearance: none;
  border: none;
  background: transparent;
  padding: 4px 6px;
  font-family: var(--hj-font-ui);
  font-size: 12px;
  font-weight: 400;
  letter-spacing: normal;
  color: rgba(226, 218, 248, 0.45);
  cursor: pointer;
  transition: color 180ms ease;
}

#${BOOT_ID} .hj-boot-skip:hover {
  color: rgba(238, 232, 255, 0.78);
}

:root[data-color-scheme="light"] #${BOOT_ID} .hj-boot-skip,
#${BOOT_ID}[data-scheme="light"] .hj-boot-skip {
  color: rgba(58, 46, 92, 0.42);
}

:root[data-color-scheme="light"] #${BOOT_ID} .hj-boot-skip:hover,
#${BOOT_ID}[data-scheme="light"] .hj-boot-skip:hover {
  color: rgba(45, 34, 74, 0.76);
}

/* ==========================================================================
   PERSISTENT ANIMATED LIVE BACKDROP (STARWEAVER)
   ========================================================================== */
#${BACKDROP_ID} {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;
  background: #05030e;
  transition: opacity 420ms ease, background-color 320ms ease;
}

:root[data-color-scheme="light"] #${BACKDROP_ID},
#${BACKDROP_ID}[data-scheme="light"] {
  background: #f3f0fb;
}

#${BACKDROP_ID} .hj-bg-live2d-host {
  position: absolute;
  inset: 0;
  transition: opacity 420ms ease;
}

html[data-hajimi-host="opencode"][data-hajimi-backdrop="on"] body { background: transparent !important; }
html[data-hajimi-host="opencode"][data-hajimi-backdrop="on"] #root,
html[data-hajimi-host="opencode"][data-hajimi-backdrop="on"] #app { position: relative; z-index: 1; }

.hj-toast {
  position: fixed;
  top: 66px;
  left: 50%;
  transform: translate(-50%, -12px);
  z-index: 2147483645;
  padding: 8px 16px;
  border-radius: 999px;
  background: rgba(15, 8, 36, 0.88);
  border: 1px solid rgba(196, 181, 253, 0.45);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  color: #f3e8ff;
  font-family: var(--hj-font-mono);
  font-size: 12px;
  letter-spacing: 0.08em;
  box-shadow: 0 12px 34px rgba(88, 28, 135, 0.45);
  opacity: 0;
  pointer-events: none;
  transition: opacity 220ms ease, transform 240ms cubic-bezier(0.16, 1, 0.3, 1);
}
.hj-toast.hj-toast-show { opacity: 1; transform: translate(-50%, 0); }
:root[data-color-scheme="light"] .hj-toast {
  background: rgba(248, 245, 255, 0.92);
  border-color: rgba(139, 92, 246, 0.32);
  color: #2e1065;
  box-shadow: 0 10px 26px rgba(46, 16, 101, 0.14);
}

.hj-speech-bubble {
  position: fixed;
  top: 56px;
  left: 0;
  z-index: 25;
  max-width: 210px;
  padding: 7px 13px;
  border-radius: 14px;
  background: rgba(24, 13, 52, 0.74);
  border: 1px solid rgba(196, 181, 253, 0.36);
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
  color: #f5f3ff;
  font-family: var(--hj-font-ui);
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.4;
  letter-spacing: 0.02em;
  box-shadow:
    0 10px 28px rgba(14, 6, 36, 0.44),
    inset 0 1px 0 rgba(255, 255, 255, 0.10);
  pointer-events: none;
  user-select: none;
  -webkit-user-select: none;
  opacity: 0;
  transform: translate3d(0, 6px, 0) scale(0.96);
  transition: opacity 240ms ease, transform 260ms cubic-bezier(0.16, 1, 0.3, 1);
}
.hj-speech-bubble.hj-speech-show {
  opacity: 1;
  transform: translate3d(0, 0, 0) scale(1);
}
.hj-speech-bubble[data-tail="left"]::before {
  content: "";
  position: absolute;
  left: -5px;
  top: 50%;
  width: 9px;
  height: 9px;
  margin-top: -5px;
  transform: rotate(45deg);
  background: rgba(24, 13, 52, 0.78);
  border-left: 1px solid rgba(196, 181, 253, 0.34);
  border-bottom: 1px solid rgba(196, 181, 253, 0.34);
}
.hj-speech-bubble[data-state="notification"] {
  border-color: rgba(253, 230, 138, 0.56);
  box-shadow:
    0 10px 28px rgba(14, 6, 36, 0.48),
    0 0 16px rgba(253, 230, 138, 0.22),
    inset 0 1px 0 rgba(255, 255, 255, 0.14);
}
.hj-speech-bubble[data-state="error"] {
  border-color: rgba(125, 211, 252, 0.44);
  background: rgba(15, 20, 44, 0.78);
}
.hj-speech-bubble[data-state="happy"] {
  border-color: rgba(244, 114, 182, 0.54);
}
:root[data-color-scheme="light"] .hj-speech-bubble {
  background: rgba(248, 245, 255, 0.84);
  border-color: rgba(139, 92, 246, 0.34);
  color: #2e1065;
  box-shadow:
    0 10px 26px rgba(46, 16, 101, 0.14),
    inset 0 1px 0 rgba(255, 255, 255, 0.78);
}
:root[data-color-scheme="light"] .hj-speech-bubble[data-tail="left"]::before {
  background: rgba(248, 245, 255, 0.88);
  border-left-color: rgba(139, 92, 246, 0.34);
  border-bottom-color: rgba(139, 92, 246, 0.34);
}
:root[data-color-scheme="light"] .hj-speech-bubble[data-state="notification"] {
  border-color: rgba(202, 148, 36, 0.58);
  box-shadow:
    0 10px 24px rgba(46, 16, 101, 0.14),
    0 0 12px rgba(212, 167, 58, 0.18),
    inset 0 1px 0 rgba(255, 255, 255, 0.8);
}
:root[data-color-scheme="light"] .hj-speech-bubble[data-state="error"] {
  background: rgba(238, 242, 252, 0.88);
  border-color: rgba(96, 142, 204, 0.46);
}
.hj-speech-bubble[data-motion="reduce"] {
  transition: none !important;
  transform: none !important;
}
@media (prefers-reduced-motion: reduce) {
  .hj-speech-bubble {
    transition: none !important;
    transform: none !important;
  }
}
`;
  (document.head || document.documentElement).appendChild(style);
}

function showToast(message) {
  if (typeof document === "undefined" || !document.body) return;
  document.querySelectorAll(".hj-toast").forEach((n) => n.remove());
  const el = document.createElement("div");
  el.className = "hj-toast";
  el.textContent = `✦ ${message}`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add("hj-toast-show"));
  setTimeout(() => {
    el.classList.remove("hj-toast-show");
    setTimeout(() => el.remove(), 260);
  }, 1900);
}

function createBootSynth(enabled) {
  let audioCtx = null;
  if (!enabled || typeof window === "undefined") {
    return { playStarChime() {}, close() {} };
  }
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return { playStarChime() {}, close() {} };
    audioCtx = new Ctor();
  } catch (_) {
    return { playStarChime() {}, close() {} };
  }
  return {
    playStarChime() {
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      try {
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, now);
        gain.gain.setValueAtTime(0.0005, now);
        gain.gain.linearRampToValueAtTime(0.032, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0004, now + 0.36);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.38);
      } catch (_) {}
    },
    close() {
      if (audioCtx) {
        try {
          audioCtx.close().catch(() => {});
        } catch (_) {}
        audioCtx = null;
      }
    },
  };
}

/**
 * Mount the quiet, short Starweaver boot animation (~1.8s normal, ~1.0s under reduced motion).
 */
export function mountHajimiBoot(options = {}) {
  if (typeof document === "undefined" || !document.body) {
    return { dismiss() {} };
  }
  ensureStyles();

  const existing = document.getElementById(BOOT_ID);
  if (existing) existing.remove();

  const assets = options.assets || {};
  const soundEnabled = options.soundEnabled !== false;
  const reducedMotion = isReducedMotionPreferred();
  const durationMs = typeof options.durationMs === "number" ? options.durationMs : 1800;
  const onComplete = typeof options.onComplete === "function" ? options.onComplete : () => {};
  const lang = resolveBootLang(options.lang, options.hostCtx);
  const { greeting, dateText, skipLabel } = getBootGreeting(lang);

  let scheme = resolveColorScheme();
  const root = document.createElement("div");
  root.id = BOOT_ID;
  root.dataset.style = "starweaver";
  root.dataset.scheme = scheme;
  root.dataset.motion = reducedMotion ? "reduce" : "normal";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Gemini Hajimi Boot Animation");

  root.innerHTML = `
    <div class="hj-live2d-layer"></div>
    <div class="hj-boot-star" aria-hidden="true">
      <svg width="26" height="26" viewBox="0 0 32 32" fill="none">
        <path d="M16 2 C17.2 12.2 19.8 14.8 30 16 C19.8 17.2 17.2 19.8 16 30 C14.8 19.8 12.2 17.2 2 16 C12.2 14.8 14.8 12.2 16 2 Z" fill="currentColor"/>
      </svg>
    </div>
    <div class="hj-boot-greeting">
      <p class="hj-greeting-text"></p>
      <p class="hj-greeting-date"></p>
    </div>
    <button type="button" class="hj-boot-skip"></button>
  `;

  const greetingEl = root.querySelector(".hj-greeting-text");
  const dateEl = root.querySelector(".hj-greeting-date");
  const skipBtn = root.querySelector(".hj-boot-skip");
  if (greetingEl) greetingEl.textContent = greeting;
  if (dateEl) dateEl.textContent = dateText;
  if (skipBtn) skipBtn.textContent = skipLabel;

  document.body.appendChild(root);

  let bootLive2D = null;
  if (typeof mountLive2DHajimi === "function") {
    const host = root.querySelector(".hj-live2d-layer");
    if (host) {
      const imgs = pickStarweaverAssets(assets, scheme);
      bootLive2D = mountLive2DHajimi(host, {
        rig: "starweaver",
        baseSrc: imgs.baseSrc,
        blinkSrc: imgs.blinkSrc,
        dayMode: imgs.dayMode,
        interactive: false,
        showParticles: !reducedMotion,
        initialBlinkDelayMs: 5000,
      });
    }
  }

  const schemeWatcher = createColorSchemeWatcher((nextScheme) => {
    scheme = nextScheme;
    root.dataset.scheme = nextScheme;
    if (bootLive2D && typeof bootLive2D.setImages === "function") {
      bootLive2D.setImages(pickStarweaverAssets(assets, nextScheme));
    }
  });

  const synth = createBootSynth(soundEnabled && !reducedMotion);
  let closed = false;
  const timers = [];
  const fadeMs = reducedMotion ? 300 : 400;

  const dismiss = () => {
    if (closed) return;
    closed = true;
    timers.forEach((t) => clearTimeout(t));
    window.removeEventListener("keydown", onKeyDown, true);
    root.removeEventListener("click", onRootClick);
    schemeWatcher.destroy();
    root.classList.add("hj-exiting");
    setTimeout(() => {
      if (bootLive2D) bootLive2D.destroy();
      synth.close();
      root.remove();
      onComplete();
    }, fadeMs);
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape" || e.key === " " || e.key === "Enter") {
      e.preventDefault();
      dismiss();
    }
  };

  const onRootClick = () => {
    dismiss();
  };

  if (skipBtn) {
    skipBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      dismiss();
    });
  }
  root.addEventListener("click", onRootClick);
  window.addEventListener("keydown", onKeyDown, true);

  if (reducedMotion) {
    requestAnimationFrame(() => {
      if (!closed) root.classList.add("hj-phase-reveal");
    });
    if (durationMs > 0) {
      timers.push(setTimeout(dismiss, Math.min(durationMs, 700)));
    }
  } else {
    requestAnimationFrame(() => {
      if (closed) return;
      root.classList.add("hj-phase-star");
      if (soundEnabled) synth.playStarChime();
    });

    timers.push(
      setTimeout(() => {
        if (closed) return;
        root.classList.add("hj-phase-reveal");
      }, 500)
    );

    timers.push(
      setTimeout(() => {
        if (closed) return;
        if (bootLive2D && typeof bootLive2D.triggerBlink === "function") {
          bootLive2D.triggerBlink();
        }
      }, 1200)
    );

    if (durationMs > 0) {
      timers.push(setTimeout(dismiss, durationMs));
    }
  }

  return { dismiss };
}

/**
 * Mount the Starweaver animated live backdrop with automatic light/dark mode switching.
 */
export function mountHajimiBackdrop(options = {}) {
  if (typeof document === "undefined" || !document.body) {
    return {
      setEnabled() {},
      setIntensity() {},
      setReaction() {},
      getHeadAnchor() {
        return null;
      },
      triggerWink() {},
      getState() {
        return {};
      },
      destroy() {},
    };
  }
  ensureStyles();

  const existing = document.getElementById(BACKDROP_ID);
  if (existing) existing.remove();

  const assets = options.assets || {};
  const styleMode = "starweaver";
  let enabled = options.enabled !== false;
  let intensityKey = INTENSITY_PRESETS[options.intensity] ? options.intensity : "balanced";
  const hostMode = options.hostMode || "opencode";
  let scheme = resolveColorScheme();

  const root = document.createElement("div");
  root.id = BACKDROP_ID;
  root.dataset.style = styleMode;
  root.dataset.scheme = scheme;
  root.setAttribute("aria-hidden", "true");
  root.innerHTML = `<div class="hj-bg-live2d-host"></div>`;

  document.body.prepend(root);

  const live2dHost = root.querySelector(".hj-bg-live2d-host");
  let live2d = null;
  let currentReaction = { state: "idle", subagentCount: 0, reducedMotion: false, triggerNonce: 0 };

  const ensureLive2D = () => {
    if (live2d) return;
    if (typeof mountLive2DHajimi === "function") {
      const imgs = pickStarweaverAssets(assets, scheme);
      live2d = mountLive2DHajimi(live2dHost, {
        rig: "starweaver",
        baseSrc: imgs.baseSrc,
        blinkSrc: imgs.blinkSrc,
        dayMode: imgs.dayMode,
        interactive: true,
        showParticles: true,
      });
      if (live2d && typeof live2d.setReaction === "function") {
        live2d.setReaction(currentReaction);
      }
    }
  };

  const applyVisualState = () => {
    const preset = INTENSITY_PRESETS[intensityKey] || INTENSITY_PRESETS.balanced;
    root.style.display = enabled ? "block" : "none";
    root.style.opacity = enabled ? "1" : "0";
    root.dataset.style = styleMode;
    root.dataset.scheme = scheme;

    live2dHost.style.opacity = String(preset.opacity);
    ensureLive2D();
    if (live2d) live2d.setPaused(!enabled);

    if (hostMode === "opencode") {
      document.documentElement.dataset.hajimiHost = "opencode";
      document.documentElement.dataset.hajimiBackdrop = enabled ? "on" : "off";
    }
  };
  applyVisualState();

  const schemeWatcher = createColorSchemeWatcher((nextScheme) => {
    scheme = nextScheme;
    root.dataset.scheme = nextScheme;
    if (live2d && typeof live2d.setImages === "function") {
      live2d.setImages(pickStarweaverAssets(assets, nextScheme));
    }
  });

  return {
    setEnabled(val) {
      enabled = Boolean(val);
      applyVisualState();
    },
    setIntensity(key) {
      if (INTENSITY_PRESETS[key]) {
        intensityKey = key;
        applyVisualState();
      }
    },
    setReaction(next) {
      currentReaction = {
        state: next && typeof next.state === "string" ? next.state : "idle",
        subagentCount: next && Number(next.subagentCount) ? Number(next.subagentCount) : 0,
        reducedMotion: Boolean(next && next.reducedMotion),
        triggerNonce: next && Number(next.triggerNonce) ? Number(next.triggerNonce) : 0,
      };
      if (live2d && typeof live2d.setReaction === "function") {
        live2d.setReaction(currentReaction);
      }
    },
    getHeadAnchor() {
      if (live2d && typeof live2d.getHeadAnchorScreen === "function") {
        return live2d.getHeadAnchorScreen();
      }
      return null;
    },
    triggerWink(side) {
      if (live2d) live2d.triggerWink(side);
    },
    getState() {
      return { enabled, intensity: intensityKey, style: styleMode, scheme };
    },
    destroy() {
      schemeWatcher.destroy();
      if (live2d) live2d.destroy();
      root.remove();
      delete document.documentElement.dataset.hajimiHost;
      delete document.documentElement.dataset.hajimiBackdrop;
    },
  };
}

/**
 * Unified controller managing Starweaver boot animation + live backdrop + shortcuts.
 */
export function createHajimiController(options = {}) {
  const saved = safeReadStorage();
  const config = { ...DEFAULT_CONFIG, ...saved, ...options };
  config.style = normalizeStyle(config.style);
  const assets = config.assets || {};

  let activeBoot = null;
  let hostCtx = null;

  const backdrop = mountHajimiBackdrop({
    assets,
    style: config.style,
    enabled: config.backdropEnabled,
    intensity: config.backdropIntensity,
    hostMode: config.hostMode || "opencode",
  });

  const reactor =
    typeof createHajimiReactor === "function"
      ? createHajimiReactor({
          backdrop,
          getConfig: () => config,
          onToast: showToast,
        })
      : null;

  const replayBoot = (opts = {}) => {
    if (activeBoot) activeBoot.dismiss();
    activeBoot = mountHajimiBoot({
      assets,
      hostCtx,
      lang: opts.lang,
      soundEnabled: opts.soundEnabled ?? config.soundEnabled,
      durationMs: opts.durationMs ?? 1800,
      onComplete: () => {
        activeBoot = null;
        if (typeof opts.onComplete === "function") opts.onComplete();
      },
    });
  };

  const toggleBackdrop = () => {
    config.backdropEnabled = !config.backdropEnabled;
    backdrop.setEnabled(config.backdropEnabled);
    safeWriteStorage({ backdropEnabled: config.backdropEnabled });
    if (reactor) reactor.syncEnabled();
    showToast(config.backdropEnabled ? "Gemini 哈吉米动图背景：已开启" : "Gemini 哈吉米动图背景：已关闭");
    return config.backdropEnabled;
  };

  const toggleReact = () => {
    config.reactEnabled = !config.reactEnabled;
    safeWriteStorage({ reactEnabled: config.reactEnabled });
    if (reactor) reactor.syncEnabled();
    showToast(config.reactEnabled ? "哈基米状态反应：已开启" : "哈基米状态反应：已关闭");
    return config.reactEnabled;
  };

  const toggleTalk = () => {
    config.talkEnabled = !config.talkEnabled;
    safeWriteStorage({ talkEnabled: config.talkEnabled });
    if (reactor) reactor.syncEnabled();
    showToast(config.talkEnabled ? "哈基米气泡台词：已开启" : "哈基米气泡台词：已关闭");
    return config.talkEnabled;
  };

  const previewState = (name) => {
    if (!reactor) return false;
    return reactor.previewState(name);
  };

  const attachHost = (ctx, solid) => {
    hostCtx = ctx || null;
    if (reactor) reactor.attach(ctx, solid);
  };

  const cycleIntensity = () => {
    const order = ["soft", "balanced", "vivid"];
    const next = order[(order.indexOf(config.backdropIntensity) + 1) % order.length];
    config.backdropIntensity = next;
    backdrop.setIntensity(next);
    safeWriteStorage({ backdropIntensity: next });
    showToast(`背景强度：${INTENSITY_PRESETS[next].label}`);
    return next;
  };

  const triggerWink = () => {
    backdrop.triggerWink(Math.random() < 0.72 ? "winkL" : "winkR");
  };

  const onShortcut = (e) => {
    if (!config.shortcutsEnabled) return;
    if (e.altKey && e.shiftKey && !e.metaKey && !e.ctrlKey) {
      const code = (e.code || "").toUpperCase();
      if (code === "KEYH") {
        e.preventDefault();
        replayBoot();
      } else if (code === "KEYB") {
        e.preventDefault();
        toggleBackdrop();
      } else if (code === "KEYI") {
        e.preventDefault();
        cycleIntensity();
      }
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("keydown", onShortcut);
    if (shouldPlayBoot(config)) {
      replayBoot();
    }
  }

  const api = {
    replayBoot,
    toggleBackdrop,
    toggleReact,
    toggleTalk,
    previewState,
    attachHost,
    cycleIntensity,
    triggerWink,
    getConfig: () => ({ ...config }),
    backdrop,
    reactor,
    destroy() {
      if (typeof window !== "undefined") window.removeEventListener("keydown", onShortcut);
      if (reactor) reactor.destroy();
      if (activeBoot) activeBoot.dismiss();
      backdrop.destroy();
    },
  };

  if (typeof window !== "undefined") {
    window.__opencodeGeminiHajimi = api;
  }

  return api;
}
