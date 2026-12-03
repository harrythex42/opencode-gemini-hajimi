/**
 * opencode-gemini-hajimi · Layer-1 Session State Reactions & Speech Bubble engine
 * Pure JS, zero network calls, zero model invocations.
 * Reads OpenCode 2.4.3 reactive session state via Solid createEffect (with polling fallback).
 */

export const HAJIMI_REACTION_STATES = [
  "idle",
  "thinking",
  "typing",
  "building",
  "notification",
  "compacting",
  "happy",
  "error",
  "subagent",
  "away",
];

const BUBBLE_ID = "oc-gemini-hajimi-bubble";
const AWAY_IDLE_MS = 5 * 60 * 1000;
const AWAY_CHECK_MS = 10 * 1000;
const BUBBLE_DURATION_MS = 3000;
const BUBBLE_SAME_TEXT_COOLDOWN_MS = 60 * 1000;
const BUBBLE_GLOBAL_COOLDOWN_MS = 20 * 1000;
const HAPPY_HOLD_MS = 4000;
const ERROR_HOLD_MS = 4200;
const PREVIEW_HOLD_MS = 5000;

const READ_TOOL_RE = /(read|glob|grep|list|find|search|ls|view|cat|inspect|tree|symbol|fetch|web|doc)/i;
const EDIT_TOOL_RE = /(edit|write|patch|apply|replace|create|delete|remove|rename|insert|notebook|multiedit)/i;
const EXEC_TOOL_RE = /(bash|shell|exec|terminal|run|cmd|command|test|build)/i;

export const HAJIMI_BUBBLE_COPY = {
  zh: {
    thinking: ["嗯……我想想", "让我理一理思路……", "嗯哼，正在思考中"],
    building: {
      read: ["翻翻看～", "先看看文件里写了啥", "我来查一下～"],
      edit: ["动笔了", "这就来改一下～", "认真动笔中"],
      exec: ["跑一下命令", "执行看看结果～", "终端启动！"],
      other: ["忙活一下～", "调用工具中～", "交给我来处理"],
    },
    notification: ["要你点一下批准哦", "这边等你确认呢～", "需要你批准一下哦"],
    compacting: ["整理一下记忆……", "把上下文收收好……", "压缩记忆中……"],
    happy: ["搞定！", "完美收工～", "大功告成！"],
    error: ["呜，出错了", "哎呀，好像出问题了", "唔……这边报错了"],
    subagent: ["派小助手去了", "叫小分身帮忙去啦～", "派出小助手协助！"],
    away: ["……zzz", "……呼呼……zzz", "有点困了……zzz"],
  },
  en: {
    thinking: ["Hmm... let me think", "Piecing it together...", "Thinking this through..."],
    building: {
      read: ["Taking a peek~", "Checking the files~", "Looking this up~"],
      edit: ["Time to write~", "Making some edits~", "Updating the code~"],
      exec: ["Running a command~", "Let's run this~", "Firing up the shell~"],
      other: ["Working on it~", "Using a tool~", "Handling this now~"],
    },
    notification: ["Waiting for your approval~", "Need your okay here~", "Please confirm to continue~"],
    compacting: ["Tidying up memory...", "Compacting context...", "Organizing our notes..."],
    happy: ["All done!", "Nailed it~", "Finished!"],
    error: ["Oops, hit an error", "Uh oh, something failed", "Hmm... ran into an error"],
    subagent: ["Sent a helper out~", "Dispatching a subagent~", "Little helper on the way~"],
    away: ["...zzz", "...so sleepy... zzz", "...dozing off... zzz"],
  },
};

const STATE_LABELS = {
  zh: {
    idle: "待机 (idle)",
    thinking: "思考中 (thinking)",
    typing: "输出文字 (typing)",
    building: "调用工具 (building)",
    notification: "等待批准 (notification)",
    compacting: "压缩记忆 (compacting)",
    happy: "完成 (happy)",
    error: "出错 (error)",
    subagent: "子助手运行 (subagent)",
    away: "离开打盹 (away)",
  },
  en: {
    idle: "Idle",
    thinking: "Thinking",
    typing: "Typing",
    building: "Building / Tool",
    notification: "Needs Approval",
    compacting: "Compacting",
    happy: "Happy / Done",
    error: "Error",
    subagent: "Subagent Active",
    away: "Away / Sleepy",
  },
};

export function classifyHajimiTool(name) {
  const raw = typeof name === "string" ? name : "";
  if (EDIT_TOOL_RE.test(raw)) return "edit";
  if (EXEC_TOOL_RE.test(raw)) return "exec";
  if (READ_TOOL_RE.test(raw)) return "read";
  return "other";
}

function resolveHajimiLang(ctx) {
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

function createReducedMotionWatcher(onChange) {
  const read = () => {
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
  };

  let current = read();
  let mq = null;
  let observer = null;

  const sync = () => {
    const next = read();
    if (next !== current) {
      current = next;
      if (typeof onChange === "function") onChange(current);
    }
  };

  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    try {
      mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      if (typeof mq.addEventListener === "function") mq.addEventListener("change", sync);
    } catch (_) {
      mq = null;
    }
  }

  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined" && document.documentElement) {
    try {
      observer = new MutationObserver(sync);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-motion"],
      });
    } catch (_) {
      observer = null;
    }
  }

  return {
    get() {
      return current;
    },
    destroy() {
      if (mq && typeof mq.removeEventListener === "function") {
        try {
          mq.removeEventListener("change", sync);
        } catch (_) {}
      }
      if (observer) {
        try {
          observer.disconnect();
        } catch (_) {}
      }
    },
  };
}

/**
 * Collects running subagent IDs for the currently routed session using official
 * `MountedSession.background` and `data.session.*` descendant links.
 */
function collectHajimiSubagents(session, syncedChildren, syncedSessions) {
  const runningIds = new Set();
  if (!session) return [];

  // 1. Official MountedSession.background tasks of type "subagent"
  try {
    const bg = session.background;
    if (Array.isArray(bg)) {
      for (const item of bg) {
        if (item && item.type === "subagent" && item.id) {
          runningIds.add(item.id);
        }
      }
    }
  } catch (_) {}

  const data = session.server && session.server.data;
  if (!data || !data.session || !session.id) {
    return Array.from(runningIds);
  }

  // Trigger non-blocking sync of children once per session so parentID links populate
  if (syncedChildren && !syncedChildren.has(session.id) && typeof data.session.sync === "function") {
    syncedChildren.add(session.id);
    try {
      Promise.resolve(data.session.sync(session.id, { children: true })).catch(() => {
        syncedChildren.delete(session.id);
      });
    } catch (_) {}
  }

  try {
    if (typeof data.session.active === "function" && typeof data.session.sync === "function") {
      const activeIds = data.session.active() || [];
      for (const activeId of activeIds) {
        if (!activeId) continue;
        const info = typeof data.session.get === "function" ? data.session.get(activeId) : undefined;
        if (!info && syncedSessions && !syncedSessions.has(activeId)) {
          syncedSessions.add(activeId);
          try {
            Promise.resolve(data.session.sync(activeId)).catch(() => {
              syncedSessions.delete(activeId);
            });
          } catch (_) {}
        }
      }
    }
  } catch (_) {}

  // 2. Build parentID -> children tree (mirrors subagent-tracker.ts)
  const infoById = new Map();
  try {
    const list = typeof data.session.list === "function" ? data.session.list() : [];
    if (Array.isArray(list)) {
      for (const info of list) {
        if (info && info.id) infoById.set(info.id, info);
      }
    }
  } catch (_) {}

  try {
    const family = typeof data.session.family === "function" ? data.session.family(session.id) : [];
    if (Array.isArray(family)) {
      for (const id of family) {
        if (id && !infoById.has(id) && typeof data.session.get === "function") {
          const info = data.session.get(id);
          if (info && info.id) infoById.set(info.id, info);
        }
      }
    }
  } catch (_) {}

  const childrenByParent = new Map();
  for (const info of infoById.values()) {
    if (!info || !info.parentID) continue;
    let kids = childrenByParent.get(info.parentID);
    if (!kids) {
      kids = [];
      childrenByParent.set(info.parentID, kids);
    }
    kids.push(info.id);
  }

  const visited = new Set([session.id]);
  const queue = [session.id];
  while (queue.length > 0) {
    const cur = queue.shift();
    const kids = childrenByParent.get(cur);
    if (!kids) continue;
    for (const childId of kids) {
      if (visited.has(childId)) continue;
      visited.add(childId);
      queue.push(childId);
      try {
        if (typeof data.session.status === "function" && data.session.status(childId) === "running") {
          runningIds.add(childId);
        }
      } catch (_) {}
    }
  }

  return Array.from(runningIds);
}

/**
 * Reads the currently routed session's live activity snapshot.
 * Fields verified against @opencode/plugin/dist/gui/host-apis.d.ts,
 * @opencode/client/dist/solid/data.d.ts, and @opencode/client/dist/promise/generated/types.d.ts.
 */
export function readHajimiSessionSnapshot(ctx, syncedChildren, syncedSessions) {
  const empty = {
    hasSession: false,
    sessionKey: "",
    sessionId: "",
    running: false,
    baseState: "idle",
    toolCategory: "other",
    lastErrorMsgId: "",
    outcome: undefined,
    runningSubagentIds: [],
  };

  if (!ctx || !ctx.sessions || typeof ctx.sessions.current !== "function") {
    return empty;
  }

  let session = undefined;
  try {
    session = ctx.sessions.current();
  } catch (_) {
    return empty;
  }

  if (!session || !session.id || !session.server || !session.server.data) {
    return empty;
  }

  const data = session.server.data;
  const sid = session.id;
  const loc = session.location;

  let status = "idle";
  let info = undefined;
  let permissions = [];
  let forms = [];
  let messages = [];

  try {
    status = typeof data.session.status === "function" ? data.session.status(sid) : "idle";
  } catch (_) {}
  try {
    info = typeof data.session.get === "function" ? data.session.get(sid) : undefined;
  } catch (_) {}
  try {
    permissions =
      data.session.permission && typeof data.session.permission.list === "function"
        ? data.session.permission.list(sid) || []
        : [];
  } catch (_) {}
  try {
    forms =
      data.session.form && typeof data.session.form.list === "function"
        ? data.session.form.list(sid, loc) || []
        : [];
  } catch (_) {}
  try {
    messages =
      data.session.message && typeof data.session.message.list === "function"
        ? data.session.message.list(sid) || []
        : [];
  } catch (_) {}

  const running = status === "running";
  const outcome = info && info.outcome ? info.outcome : undefined;
  const runningSubagentIds = collectHajimiSubagents(session, syncedChildren, syncedSessions);
  const lastMsg = messages.length > 0 ? messages[messages.length - 1] : undefined;

  // Find latest assistant message for error detection
  let lastErrorMsgId = "";
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m && m.type === "assistant") {
      if (m.error || m.finish === "error") {
        lastErrorMsgId = m.id || `err:${i}`;
      }
      break;
    }
  }

  // 1. Permission request or interactive form waiting on user confirmation -> notification
  if (permissions.length > 0 || forms.length > 0) {
    return {
      hasSession: true,
      sessionKey: session.key || sid,
      sessionId: sid,
      running,
      baseState: "notification",
      toolCategory: "other",
      lastErrorMsgId,
      outcome,
      runningSubagentIds,
    };
  }

  // 2. Context compaction running -> compacting
  if (lastMsg && lastMsg.type === "compaction" && lastMsg.status === "running") {
    return {
      hasSession: true,
      sessionKey: session.key || sid,
      sessionId: sid,
      running: true,
      baseState: "compacting",
      toolCategory: "other",
      lastErrorMsgId,
      outcome,
      runningSubagentIds,
    };
  }

  // 3. Running session: distinguish building (tool), typing (text), thinking (reasoning/waiting)
  if (running) {
    if (lastMsg && lastMsg.type === "assistant") {
      if (lastMsg.error || lastMsg.finish === "error") {
        return {
          hasSession: true,
          sessionKey: session.key || sid,
          sessionId: sid,
          running,
          baseState: "error",
          toolCategory: "other",
          lastErrorMsgId: lastMsg.id || lastErrorMsgId,
          outcome,
          runningSubagentIds,
        };
      }
      const parts = Array.isArray(lastMsg.content) ? lastMsg.content : [];
      const lastPart = parts.length > 0 ? parts[parts.length - 1] : undefined;
      if (lastPart && lastPart.type === "tool") {
        return {
          hasSession: true,
          sessionKey: session.key || sid,
          sessionId: sid,
          running: true,
          baseState: "building",
          toolCategory: classifyHajimiTool(lastPart.name),
          lastErrorMsgId,
          outcome,
          runningSubagentIds,
        };
      }
      if (lastPart && lastPart.type === "text") {
        return {
          hasSession: true,
          sessionKey: session.key || sid,
          sessionId: sid,
          running: true,
          baseState: "typing",
          toolCategory: "other",
          lastErrorMsgId,
          outcome,
          runningSubagentIds,
        };
      }
    }
    return {
      hasSession: true,
      sessionKey: session.key || sid,
      sessionId: sid,
      running: true,
      baseState: "thinking",
      toolCategory: "other",
      lastErrorMsgId,
      outcome,
      runningSubagentIds,
    };
  }

  // 4. Not running: subagent or idle
  return {
    hasSession: true,
    sessionKey: session.key || sid,
    sessionId: sid,
    running: false,
    baseState: runningSubagentIds.length > 0 ? "subagent" : "idle",
    toolCategory: "other",
    lastErrorMsgId,
    outcome,
    runningSubagentIds,
  };
}

function rectsOverlap(a, b, pad = 6) {
  return !(
    a.right + pad <= b.left ||
    a.left - pad >= b.right ||
    a.bottom + pad <= b.top ||
    a.top - pad >= b.bottom
  );
}

function createHajimiBubble(options) {
  const getAnchor = options.getAnchor;
  const getReducedMotion = options.getReducedMotion;

  let el = null;
  let textEl = null;
  let hideTimer = 0;
  let visible = false;
  let persistent = false;
  let currentText = "";
  let lastShownAt = 0;
  const lastTextAt = new Map();

  const ensureElement = () => {
    if (typeof document === "undefined" || !document.body) return null;
    if (el && el.isConnected) return el;
    const prev = document.getElementById(BUBBLE_ID);
    if (prev) prev.remove();

    el = document.createElement("div");
    el.id = BUBBLE_ID;
    el.className = "hj-speech-bubble";
    el.setAttribute("aria-hidden", "true");
    textEl = document.createElement("span");
    textEl.className = "hj-speech-text";
    el.appendChild(textEl);
    document.body.appendChild(el);
    return el;
  };

  const hasOpenDialog = () => {
    if (typeof document === "undefined") return false;
    return Boolean(document.querySelector('[data-component="dialog-v2"]'));
  };

  const getProtectedRects = () => {
    if (typeof document === "undefined") return [];
    const selectors = [
      '[data-slot="vertical-tabs-sidebar"]',
      '[data-component="composer"]',
      '[data-component="session-composer-dock"]',
      '[data-component="assistant-message"]',
      '[data-component="user-message"]',
      '[data-slot="session-turn-content"]',
    ];
    const rects = [];
    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (let i = 0; i < nodes.length; i++) {
        const r = nodes[i].getBoundingClientRect();
        if (r && r.width > 10 && r.height > 10) {
          rects.push(r);
        }
      }
    }
    return rects;
  };

  const positionBubble = () => {
    if (!el || !visible || typeof window === "undefined") return;
    if (hasOpenDialog()) {
      el.style.visibility = "hidden";
      return;
    }
    el.style.visibility = "visible";

    const vw = Math.max(320, window.innerWidth || 1280);
    const vh = Math.max(240, window.innerHeight || 720);
    const bw = Math.max(88, Math.min(220, el.offsetWidth || 140));
    const bh = Math.max(32, Math.min(84, el.offsetHeight || 38));

    const fallbackLeft = Math.max(16, vw - bw - 20);
    const fallbackTop = 56;

    const anchor = typeof getAnchor === "function" ? getAnchor() : null;
    if (!anchor || !Number.isFinite(anchor.x) || !Number.isFinite(anchor.y)) {
      el.style.left = `${Math.round(fallbackLeft)}px`;
      el.style.top = `${Math.round(fallbackTop)}px`;
      el.dataset.tail = "none";
      return;
    }

    // Place slightly above-right of her head anchor, clamped inside safe viewport margins
    let left = Math.max(16, Math.min(vw - bw - 18, anchor.x - bw * 0.18));
    let top = Math.max(54, Math.min(vh - bh - 140, anchor.y - bh * 0.55));
    const candidate = { left, top, right: left + bw, bottom: top + bh };
    const protectedRects = getProtectedRects();

    let collides = false;
    for (let i = 0; i < protectedRects.length; i++) {
      if (rectsOverlap(candidate, protectedRects[i], 8)) {
        collides = true;
        break;
      }
    }

    if (collides) {
      el.style.left = `${Math.round(fallbackLeft)}px`;
      el.style.top = `${Math.round(fallbackTop)}px`;
      el.dataset.tail = "none";
    } else {
      el.style.left = `${Math.round(left)}px`;
      el.style.top = `${Math.round(top)}px`;
      el.dataset.tail = "left";
    }
  };

  const hide = () => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = 0;
    }
    visible = false;
    persistent = false;
    currentText = "";
    if (el) {
      el.classList.remove("hj-speech-show");
      el.dataset.state = "";
    }
  };

  const pickPhrase = (pool, now, force) => {
    if (!Array.isArray(pool) || pool.length === 0) return "";
    if (force) {
      return pool[Math.floor(Math.random() * pool.length)];
    }
    const fresh = pool.filter((line) => now - (lastTextAt.get(line) || 0) >= BUBBLE_SAME_TEXT_COOLDOWN_MS);
    if (fresh.length === 0) return "";
    return fresh[Math.floor(Math.random() * fresh.length)];
  };

  const showForState = (state, opts = {}) => {
    if (state === "idle" || state === "typing") {
      if (!persistent) hide();
      return false;
    }

    const lang = opts.lang === "en" ? "en" : "zh";
    const copy = HAJIMI_BUBBLE_COPY[lang] || HAJIMI_BUBBLE_COPY.zh;
    const pool =
      state === "building"
        ? (copy.building && copy.building[opts.toolCategory || "other"]) || copy.building.other
        : copy[state];
    if (!Array.isArray(pool) || pool.length === 0) return false;

    const now = Date.now();
    const force = Boolean(opts.force);
    const isUrgent = state === "notification" || state === "happy" || state === "error";

    if (!force && !isUrgent && lastShownAt > 0 && now - lastShownAt < BUBBLE_GLOBAL_COOLDOWN_MS) {
      return false;
    }

    const line = pickPhrase(pool, now, force);
    if (!line) return false;

    const node = ensureElement();
    if (!node || !textEl) return false;

    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = 0;
    }

    currentText = line;
    visible = true;
    persistent = Boolean(opts.persistent);
    if (!force) {
      lastShownAt = now;
      lastTextAt.set(line, now);
    }

    textEl.textContent = line;
    node.dataset.state = state;
    node.dataset.motion = typeof getReducedMotion === "function" && getReducedMotion() ? "reduce" : "normal";
    positionBubble();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        positionBubble();
        if (visible && el) el.classList.add("hj-speech-show");
      });
    } else {
      node.classList.add("hj-speech-show");
    }

    if (!persistent) {
      const dur = typeof opts.durationMs === "number" ? opts.durationMs : BUBBLE_DURATION_MS;
      hideTimer = setTimeout(() => {
        hideTimer = 0;
        hide();
      }, dur);
    }
    return true;
  };

  const onResize = () => {
    if (visible) positionBubble();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("resize", onResize);
  }

  return {
    showForState,
    reposition: positionBubble,
    hide,
    isPersistent: () => persistent,
    getCurrentText: () => currentText,
    destroy() {
      hide();
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", onResize);
      }
      if (el) {
        el.remove();
        el = null;
        textEl = null;
      }
    },
  };
}

/**
 * Coordinates reactive session listening, priority arbitration, away detection,
 * speech bubbles, reduced-motion degradation, and `/hajimi-preview` overrides.
 */
export function createHajimiReactor(options = {}) {
  const backdrop = options.backdrop;
  const getConfig = typeof options.getConfig === "function" ? options.getConfig : () => ({});
  const onToast = typeof options.onToast === "function" ? options.onToast : () => {};

  let hostCtx = null;
  let hostSolid = null;
  let destroyed = false;
  let listening = false;
  let solidDispose = null;
  let pollTimer = 0;
  let awayCheckTimer = 0;
  let momentTimer = 0;
  let previewTimer = 0;

  let activeMoment = null; // { state: "happy" | "error", until: number, nonce: number }
  let activePreview = null; // { state: string, toolCategory: string, subagentCount: number, until: number, nonce: number }
  let eventNonce = 0;

  let lastSessionKey = "";
  let wasRunning = false;
  let seenErrorMsgId = "";
  let knownSubagentIds = new Set();
  let lastResolvedState = "idle";
  let lastToolCategory = "other";
  let lastPreviewNonce = 0;

  let lastInputAt = Date.now();
  let lastPointerX = -1;
  let lastPointerY = -1;
  let isAway = false;

  const syncedChildren = new Set();
  const syncedSessions = new Set();

  let lastSnapshot = {
    hasSession: false,
    sessionKey: "",
    sessionId: "",
    running: false,
    baseState: "idle",
    toolCategory: "other",
    lastErrorMsgId: "",
    outcome: undefined,
    runningSubagentIds: [],
  };

  const reducedWatcher = createReducedMotionWatcher(() => {
    applyEffectiveState(false);
  });

  const bubble = createHajimiBubble({
    getAnchor: () => (backdrop && typeof backdrop.getHeadAnchor === "function" ? backdrop.getHeadAnchor() : null),
    getReducedMotion: () => reducedWatcher.get(),
  });

  const isWindowForeground = () => {
    if (typeof document === "undefined") return false;
    if (document.visibilityState === "hidden") return false;
    if (typeof document.hasFocus === "function") return document.hasFocus();
    return true;
  };

  const clearMomentTimer = () => {
    if (momentTimer) {
      clearTimeout(momentTimer);
      momentTimer = 0;
    }
  };

  const scheduleMomentExpiry = (until) => {
    clearMomentTimer();
    const wait = Math.max(50, until - Date.now() + 20);
    momentTimer = setTimeout(() => {
      momentTimer = 0;
      if (activeMoment && Date.now() >= activeMoment.until) {
        activeMoment = null;
        applyEffectiveState(false);
      }
    }, wait);
  };

  const triggerMoment = (state) => {
    const holdMs = state === "error" ? ERROR_HOLD_MS : HAPPY_HOLD_MS;
    const now = Date.now();
    // Error has higher priority than happy; don't overwrite active error with happy
    if (activeMoment && activeMoment.state === "error" && now < activeMoment.until && state === "happy") {
      return;
    }
    eventNonce += 1;
    activeMoment = { state, until: now + holdMs, nonce: eventNonce };
    scheduleMomentExpiry(activeMoment.until);
  };

  const resolveState = () => {
    const now = Date.now();
    if (activePreview && now < activePreview.until) {
      return {
        state: activePreview.state,
        toolCategory: activePreview.toolCategory,
        subagentCount: activePreview.subagentCount,
        nonce: activePreview.nonce,
        isPreview: true,
      };
    }
    if (activePreview && now >= activePreview.until) {
      activePreview = null;
    }

    if (activeMoment && now >= activeMoment.until) {
      activeMoment = null;
    }

    const base = lastSnapshot.baseState;
    const subCount = Math.min(5, lastSnapshot.runningSubagentIds.length);

    // Exact priority: notification > error > compacting > building > typing > thinking > happy > subagent > away > idle
    if (base === "notification") {
      return { state: "notification", toolCategory: "other", subagentCount: subCount, nonce: 0, isPreview: false };
    }
    if (base === "error" || (activeMoment && activeMoment.state === "error")) {
      return {
        state: "error",
        toolCategory: "other",
        subagentCount: subCount,
        nonce: activeMoment ? activeMoment.nonce : eventNonce,
        isPreview: false,
      };
    }
    if (base === "compacting") {
      return { state: "compacting", toolCategory: "other", subagentCount: subCount, nonce: 0, isPreview: false };
    }
    if (base === "building") {
      return {
        state: "building",
        toolCategory: lastSnapshot.toolCategory,
        subagentCount: subCount,
        nonce: 0,
        isPreview: false,
      };
    }
    if (base === "typing") {
      return { state: "typing", toolCategory: "other", subagentCount: subCount, nonce: 0, isPreview: false };
    }
    if (base === "thinking") {
      return { state: "thinking", toolCategory: "other", subagentCount: subCount, nonce: 0, isPreview: false };
    }
    if (activeMoment && activeMoment.state === "happy") {
      return {
        state: "happy",
        toolCategory: "other",
        subagentCount: subCount,
        nonce: activeMoment.nonce,
        isPreview: false,
      };
    }
    if (subCount > 0 || base === "subagent") {
      return { state: "subagent", toolCategory: "other", subagentCount: subCount, nonce: 0, isPreview: false };
    }
    if (isAway && !lastSnapshot.running && subCount === 0) {
      return { state: "away", toolCategory: "other", subagentCount: 0, nonce: 0, isPreview: false };
    }
    return { state: "idle", toolCategory: "other", subagentCount: 0, nonce: 0, isPreview: false };
  };

  const applyEffectiveState = (subagentDispatched) => {
    if (destroyed) return;
    const cfg = getConfig();
    const bgOn = Boolean(cfg.backdropEnabled);
    const reactOn = cfg.reactEnabled !== false;
    const talkOn = cfg.talkEnabled !== false;
    const reduced = reducedWatcher.get();

    if (!bgOn) {
      bubble.hide();
      if (backdrop && typeof backdrop.setReaction === "function") {
        backdrop.setReaction({ state: "idle", subagentCount: 0, reducedMotion: reduced, triggerNonce: 0 });
      }
      return;
    }

    const resolved = resolveState();
    const effectiveVisualState = reactOn || resolved.isPreview ? resolved.state : "idle";
    const effectiveSubCount = reactOn || resolved.isPreview ? resolved.subagentCount : 0;

    if (backdrop && typeof backdrop.setReaction === "function") {
      backdrop.setReaction({
        state: effectiveVisualState,
        subagentCount: effectiveSubCount,
        reducedMotion: reduced,
        triggerNonce: resolved.nonce,
      });
    }

    const lang = resolveHajimiLang(hostCtx);
    const stateChanged =
      resolved.state !== lastResolvedState ||
      (resolved.state === "building" && resolved.toolCategory !== lastToolCategory) ||
      resolved.isPreview;

    // Clear persistent notification bubble once notification ends
    if (lastResolvedState === "notification" && resolved.state !== "notification") {
      bubble.hide();
    }

    if (!talkOn && !resolved.isPreview) {
      bubble.hide();
    } else {
      if (resolved.isPreview) {
        if (resolved.nonce !== lastPreviewNonce) {
          lastPreviewNonce = resolved.nonce;
          if (resolved.state === "idle" || resolved.state === "typing") {
            bubble.hide();
          } else {
            bubble.showForState(resolved.state, {
              lang,
              toolCategory: resolved.toolCategory,
              force: true,
              persistent: resolved.state === "notification",
              durationMs: PREVIEW_HOLD_MS,
            });
          }
        }
      } else {
        // If a new subagent was just dispatched, say the subagent line even if main session is busy
        if (subagentDispatched && resolved.state !== "notification" && resolved.state !== "error") {
          bubble.showForState("subagent", { lang });
        } else if (stateChanged) {
          if (resolved.state === "notification") {
            bubble.showForState("notification", { lang, persistent: true });
          } else if (resolved.state === "idle" || resolved.state === "typing") {
            if (bubble.isPersistent()) bubble.hide();
          } else {
            bubble.showForState(resolved.state, {
              lang,
              toolCategory: resolved.toolCategory,
            });
          }
        }
      }
    }

    lastResolvedState = resolved.state;
    lastToolCategory = resolved.toolCategory;
  };

  const processSnapshot = (snap) => {
    const prevKey = lastSessionKey;
    const switched = snap.sessionKey !== prevKey;

    let subagentDispatched = false;

    if (switched) {
      lastSessionKey = snap.sessionKey;
      wasRunning = snap.running;
      seenErrorMsgId = snap.lastErrorMsgId || "";
      knownSubagentIds = new Set(snap.runningSubagentIds);
      activeMoment = null;
      clearMomentTimer();
    } else {
      // Detect newly dispatched subagents
      for (const sid of snap.runningSubagentIds) {
        if (!knownSubagentIds.has(sid)) {
          subagentDispatched = true;
        }
      }
      knownSubagentIds = new Set(snap.runningSubagentIds);

      // Detect new assistant error
      const hasNewErrorMsg = Boolean(snap.lastErrorMsgId && snap.lastErrorMsgId !== seenErrorMsgId);
      const finishedWithFail = wasRunning && !snap.running && snap.outcome === "failed";
      if (hasNewErrorMsg) {
        seenErrorMsgId = snap.lastErrorMsgId;
      }

      if (hasNewErrorMsg || finishedWithFail) {
        triggerMoment("error");
      } else if (wasRunning && !snap.running && snap.outcome !== "interrupted") {
        // Transitioned from running -> idle without error
        triggerMoment("happy");
      }

      // Cancel celebration immediately when new work begins
      if (snap.running && activeMoment && activeMoment.state === "happy") {
        activeMoment = null;
        clearMomentTimer();
      }
      wasRunning = snap.running;
    }

    if (snap.running || snap.runningSubagentIds.length > 0) {
      if (isAway) {
        isAway = false;
        lastInputAt = Date.now();
      }
    }

    lastSnapshot = snap;
    applyEffectiveState(subagentDispatched);
  };

  const onUserActivity = () => {
    lastInputAt = Date.now();
    if (isAway) {
      isAway = false;
      applyEffectiveState(false);
    }
  };

  const onPointerMove = (e) => {
    const x = e && typeof e.clientX === "number" ? e.clientX : -1;
    const y = e && typeof e.clientY === "number" ? e.clientY : -1;
    if (lastPointerX >= 0 && lastPointerY >= 0 && Math.hypot(x - lastPointerX, y - lastPointerY) < 5) {
      return;
    }
    lastPointerX = x;
    lastPointerY = y;
    onUserActivity();
  };

  const onWindowFocus = () => {
    lastInputAt = Date.now();
    if (isAway) {
      isAway = false;
      applyEffectiveState(false);
    }
  };

  const onWindowBlurOrHide = () => {
    if (isAway) {
      isAway = false;
      applyEffectiveState(false);
    }
  };

  const checkAway = () => {
    if (!listening || destroyed) return;
    if (!isWindowForeground()) {
      if (isAway) {
        isAway = false;
        applyEffectiveState(false);
      }
      return;
    }
    const busy = lastSnapshot.running || lastSnapshot.runningSubagentIds.length > 0 || Boolean(activeMoment);
    if (busy) {
      lastInputAt = Date.now();
      if (isAway) {
        isAway = false;
        applyEffectiveState(false);
      }
      return;
    }
    if (!isAway && Date.now() - lastInputAt >= AWAY_IDLE_MS) {
      isAway = true;
      applyEffectiveState(false);
    }
  };

  const startListening = () => {
    if (listening || destroyed) return;
    listening = true;
    lastInputAt = Date.now();
    isAway = false;

    if (typeof window !== "undefined") {
      window.addEventListener("keydown", onUserActivity, true);
      window.addEventListener("pointerdown", onUserActivity, true);
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("wheel", onUserActivity, { passive: true });
      window.addEventListener("focus", onWindowFocus);
      window.addEventListener("blur", onWindowBlurOrHide);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onWindowBlurOrHide);
    }

    awayCheckTimer = setInterval(checkAway, AWAY_CHECK_MS);

    if (hostCtx) {
      if (
        hostSolid &&
        typeof hostSolid.createRoot === "function" &&
        typeof hostSolid.createEffect === "function"
      ) {
        try {
          hostSolid.createRoot((dispose) => {
            solidDispose = dispose;
            hostSolid.createEffect(() => {
              const snap = readHajimiSessionSnapshot(hostCtx, syncedChildren, syncedSessions);
              processSnapshot(snap);
            });
          });
        } catch (_) {
          solidDispose = null;
        }
      }

      if (!solidDispose) {
        // Fallback 500ms polling only when Solid reactive runtime is unavailable
        const tick = () => {
          const snap = readHajimiSessionSnapshot(hostCtx, syncedChildren, syncedSessions);
          processSnapshot(snap);
        };
        tick();
        pollTimer = setInterval(tick, 500);
      }
    }
  };

  const stopListening = () => {
    if (!listening) return;
    listening = false;

    if (solidDispose) {
      try {
        solidDispose();
      } catch (_) {}
      solidDispose = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = 0;
    }
    if (awayCheckTimer) {
      clearInterval(awayCheckTimer);
      awayCheckTimer = 0;
    }
    clearMomentTimer();
    if (previewTimer) {
      clearTimeout(previewTimer);
      previewTimer = 0;
    }
    activeMoment = null;
    activePreview = null;
    isAway = false;
    lastResolvedState = "idle";

    if (typeof window !== "undefined") {
      window.removeEventListener("keydown", onUserActivity, true);
      window.removeEventListener("pointerdown", onUserActivity, true);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("wheel", onUserActivity);
      window.removeEventListener("focus", onWindowFocus);
      window.removeEventListener("blur", onWindowBlurOrHide);
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onWindowBlurOrHide);
    }

    bubble.hide();
    if (backdrop && typeof backdrop.setReaction === "function") {
      backdrop.setReaction({
        state: "idle",
        subagentCount: 0,
        reducedMotion: reducedWatcher.get(),
        triggerNonce: 0,
      });
    }
  };

  const syncEnabled = () => {
    if (destroyed) return;
    const cfg = getConfig();
    const bgOn = Boolean(cfg.backdropEnabled);
    const reactOn = cfg.reactEnabled !== false;
    const talkOn = cfg.talkEnabled !== false;

    if (!bgOn || (!reactOn && !talkOn)) {
      stopListening();
    } else {
      if (!listening) startListening();
      else applyEffectiveState(false);
    }
  };

  const previewState = (rawInput) => {
    const lang = resolveHajimiLang(hostCtx);
    const cfg = getConfig();
    const arg = typeof rawInput === "string" ? rawInput.trim().toLowerCase() : "";

    if (!arg || arg === "help") {
      onToast(
        lang === "en"
          ? "Usage: /hajimi-preview <idle|thinking|typing|building|notification|compacting|happy|error|subagent|away>"
          : "用法：/hajimi-preview <idle|thinking|typing|building|notification|compacting|happy|error|subagent|away>"
      );
      return false;
    }

    if (arg === "reset" || arg === "off" || arg === "clear") {
      if (previewTimer) {
        clearTimeout(previewTimer);
        previewTimer = 0;
      }
      activePreview = null;
      bubble.hide();
      applyEffectiveState(false);
      onToast(lang === "en" ? "Preview cleared" : "已结束状态预览");
      return true;
    }

    if (!cfg.backdropEnabled) {
      onToast(
        lang === "en"
          ? "Enable Hajimi backdrop first (/hajimi-bg)"
          : "请先用 /hajimi-bg 开启哈基米背景再预览"
      );
      return false;
    }

    let state = arg;
    let toolCategory = "read";
    if (arg.startsWith("building:") || arg.startsWith("building-")) {
      state = "building";
      const sub = arg.slice("building:".length);
      toolCategory = ["read", "edit", "exec", "other"].includes(sub) ? sub : "read";
    } else if (arg === "building") {
      const cats = ["read", "edit", "exec"];
      toolCategory = cats[eventNonce % cats.length];
    }

    if (!HAJIMI_REACTION_STATES.includes(state)) {
      onToast(
        lang === "en"
          ? `Unknown state "${arg}". Try: ${HAJIMI_REACTION_STATES.join(", ")}`
          : `未知状态「${arg}」，可选：${HAJIMI_REACTION_STATES.join(" / ")}`
      );
      return false;
    }

    if (previewTimer) {
      clearTimeout(previewTimer);
      previewTimer = 0;
    }

    eventNonce += 1;
    const until = Date.now() + PREVIEW_HOLD_MS;
    activePreview = {
      state,
      toolCategory,
      subagentCount: state === "subagent" ? 3 : 0,
      until,
      nonce: eventNonce,
    };

    applyEffectiveState(false);

    const labels = STATE_LABELS[lang] || STATE_LABELS.zh;
    onToast(
      lang === "en"
        ? `Previewing: ${labels[state] || state} (5s)`
        : `状态预览：${labels[state] || state}（5 秒）`
    );

    previewTimer = setTimeout(() => {
      previewTimer = 0;
      activePreview = null;
      bubble.hide();
      applyEffectiveState(false);
    }, PREVIEW_HOLD_MS);

    return true;
  };

  return {
    attach(ctx, solid) {
      hostCtx = ctx || null;
      hostSolid = solid || null;
      // Re-bind if already listening
      if (listening) {
        stopListening();
      }
      syncEnabled();
    },
    syncEnabled,
    previewState,
    repositionBubble: () => bubble.reposition(),
    getMode: () => (solidDispose ? "solid-effect" : pollTimer ? "poll-500ms" : "idle"),
    destroy() {
      destroyed = true;
      stopListening();
      reducedWatcher.destroy();
      bubble.destroy();
    },
  };
}
