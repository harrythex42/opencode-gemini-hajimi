/**
 * WebGL 1.0 Single-Image Shader Live2D + Holographic Astrolabe engine (Starweaver)
 * - Pixel-aligned drawn anime blinking & playful single-eye winks
 * - Mouse-following ruby-magenta / molten-gold heterochromia eye gaze
 * - Graceful raised hand, wrist, finger, and earring sway
 * - Independent damped cat-ear flicks
 * - Zero-gravity travelling sine-wave hair & ribbon physics
 * - Real-time tilted 3D Holographic Gemini Astrolabe orbiting her fingertip star
 * - Day/night lighting adaptation, bokeh depth parallax & subtle cursor stardust trail
 */

export const LIVE2D_RIGS = {
  starweaver: {
    blinkMin: [768 / 1376, 224 / 768],
    blinkMax: [1044 / 1376, 336 / 768],
    eyeL: [0.6127, 0.3766],
    eyeR: [0.6996, 0.3485],
    patchL: [0.608, 0.362],
    patchR: [0.703, 0.354],
    wrist: [0.415, 0.678],
    handCenter: [0.378, 0.545],
    fingerCenter: [0.368, 0.485],
    starCenter: [0.3676, 0.3673],
    earLBase: [0.552, 0.162],
    earLCenter: [0.525, 0.092],
    earRBase: [0.728, 0.115],
    earRCenter: [0.748, 0.055],
    pinCenter: [0.742, 0.212],
    focusX: 0.60,
    focusY: 0.42,
    overscan: 1.022,
    astrolabe: true,
  },
};

const LIVE2D_VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const LIVE2D_FRAG = `
precision highp float;

varying vec2 vUv;

uniform sampler2D uBaseTex;
uniform sampler2D uBlinkTex;
uniform vec2 uResolution;
uniform vec2 uImageSize;
uniform float uTime;
uniform vec2 uMouse;
uniform float uBlinkL;
uniform float uBlinkR;
uniform float uEarL;
uniform float uEarR;
uniform float uHandBoost;
uniform vec2 uFocus;
uniform float uOverscan;
uniform float uHairTime;
uniform vec2 uGazeOverride;
uniform float uGazeOverrideMix;
uniform float uHandLift;
uniform vec3 uTint;
uniform float uBrightness;
uniform float uStarPower;
uniform float uDayMode;
uniform float uSaturation;

// Parameterized rig uniforms
uniform vec2 uBlinkMin;
uniform vec2 uBlinkMax;
uniform vec2 uEyeL;
uniform vec2 uEyeR;
uniform vec2 uPatchL;
uniform vec2 uPatchR;
uniform vec2 uWrist;
uniform vec2 uHandCenter;
uniform vec2 uFingerCenter;
uniform vec2 uStarCenter;
uniform vec2 uEarLBase;
uniform vec2 uEarLCenter;
uniform vec2 uEarRBase;
uniform vec2 uEarRCenter;
uniform vec2 uPinCenter;

vec2 rotateAround(vec2 p, vec2 pivot, float angle, float aspect) {
  vec2 d = p - pivot;
  d.x *= aspect;
  float c = cos(angle);
  float s = sin(angle);
  vec2 r = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
  r.x /= aspect;
  return pivot + r;
}

float ellipseMask(vec2 p, vec2 center, vec2 radius, float softness) {
  vec2 q = (p - center) / radius;
  return 1.0 - smoothstep(1.0 - softness, 1.0, length(q));
}

void main() {
  vec2 screenUv = vec2(vUv.x, 1.0 - vUv.y);

  float viewAspect = uResolution.x / max(1.0, uResolution.y);
  float imgAspect = uImageSize.x / max(1.0, uImageSize.y);
  vec2 scale = vec2(1.0);
  if (viewAspect > imgAspect) scale.y = imgAspect / viewAspect;
  else scale.x = viewAspect / imgAspect;
  scale /= uOverscan;

  vec2 uv = (screenUv - uFocus) * scale + uFocus;

  // Camera breathing drift + smooth 3D parallax
  float breath = sin(uTime * 1.68);
  float slowWave = sin(uTime * 0.72);
  uv += vec2(
    -uMouse.x * 0.009 + slowWave * 0.0020,
    -uMouse.y * 0.0065 + breath * 0.0018
  );

  // 1) Upper-body & starlight coat breathing
  float bodyMask = smoothstep(0.44, 0.68, uv.y) * smoothstep(0.30, 0.54, uv.x);
  uv.y += breath * 0.0052 * bodyMask;
  uv.x += (uv.x - 0.64) * breath * 0.0034 * bodyMask;

  // 2) Raised hand, wrist & finger graceful conjuring motion
  float handMask = ellipseMask(uv, uHandCenter, vec2(0.088, 0.185), 0.56);
  float fingerMask = ellipseMask(uv, uFingerCenter, vec2(0.068, 0.118), 0.64);
  handMask *= 1.0 - smoothstep(uHandCenter.x + 0.095, uHandCenter.x + 0.145, uv.x);
  fingerMask *= 1.0 - smoothstep(uHandCenter.x + 0.085, uHandCenter.x + 0.130, uv.x);

  float handAngle = sin(uTime * 1.42) * 0.064 + uMouse.x * 0.028 + uHandBoost * sin(uTime * 6.0) * 0.042 + uHandLift * 0.075;
  if (handMask > 0.001) {
    vec2 rotUv = rotateAround(uv, uWrist, handAngle * handMask, imgAspect);
    uv = mix(uv, rotUv, handMask);
    uv.y += uHandLift * 0.015 * handMask;
    uv.y += sin(uTime * 2.25 + (uWrist.x - uv.x) * 19.0) * 0.0076 * fingerMask;
    uv.x += cos(uTime * 1.9 + uv.y * 12.0) * 0.0038 * fingerMask;
  }

  // Floating Gemini star above fingertips bobs in sync with hand
  float floatStarMask = ellipseMask(uv, uStarCenter, vec2(0.045, 0.072), 0.65);
  if (floatStarMask > 0.001) {
    uv.y += (sin(uTime * 2.25 - 0.6) * 0.011 + uHandLift * 0.014) * floatStarMask;
    uv.x += cos(uTime * 1.55) * 0.004 * floatStarMask;
  }

  // 3) Independent cat-ear twitching
  float earLMask = ellipseMask(uv, uEarLCenter, vec2(0.064, 0.116), 0.54);
  if (earLMask > 0.001 && abs(uEarL) > 0.0001) {
    vec2 rotEarL = rotateAround(uv, uEarLBase, uEarL * earLMask, imgAspect);
    uv = mix(uv, rotEarL, earLMask);
  }
  float earRMask = ellipseMask(uv, uEarRCenter, vec2(0.068, 0.105), 0.54);
  if (earRMask > 0.001 && abs(uEarR) > 0.0001) {
    vec2 rotEarR = rotateAround(uv, uEarRBase, uEarR * earRMask, imgAspect);
    uv = mix(uv, rotEarR, earRMask);
  }

  // 4) Lush flowing hair & ribbon zero-gravity breeze physics
  float hairLeftMask =
    smoothstep(0.45, 0.60, uv.y) *
    (1.0 - smoothstep(uHandCenter.x - 0.05, uHandCenter.x + 0.09, uv.x)) *
    (1.0 - handMask);
  float leftTipGain = smoothstep(0.45, 0.10, uv.x);
  if (hairLeftMask > 0.001) {
    float waveL = sin(uv.x * 13.5 - uHairTime * 2.35) * 0.0092 + cos(uv.y * 9.5 - uHairTime * 1.75) * 0.0048;
    uv.y += waveL * hairLeftMask * (0.45 + 0.9 * leftTipGain);
    uv.x += sin(uv.y * 12.0 - uHairTime * 1.95) * 0.0052 * hairLeftMask * (0.35 + 0.8 * leftTipGain);
  }

  float hairRightMask = smoothstep(0.26, 0.44, uv.y) * smoothstep(0.74, 0.85, uv.x);
  float rightTipGain = smoothstep(0.75, 0.98, uv.x) * smoothstep(0.32, 0.90, uv.y);
  if (hairRightMask > 0.001) {
    float waveR = sin(uv.y * 11.5 - uHairTime * 2.15) * 0.0085 + cos(uv.x * 13.0 - uHairTime * 1.65) * 0.0045;
    uv.x += waveR * hairRightMask * (0.45 + 0.9 * rightTipGain);
    uv.y += cos(uv.x * 10.5 - uHairTime * 1.9) * 0.0048 * hairRightMask * (0.4 + 0.75 * rightTipGain);
  }

  // 5) Mouse-following heterochromia eye gaze tracking (with smooth state gaze override)
  float irisL = ellipseMask(uv, uEyeL, vec2(0.0175, 0.023), 0.55) * (1.0 - uBlinkL);
  float irisR = ellipseMask(uv, uEyeR, vec2(0.0175, 0.021), 0.55) * (1.0 - uBlinkR);

  vec2 mouseGaze = vec2(
    clamp(uMouse.x * 0.88 + sin(uTime * 0.95) * 0.14, -1.0, 1.0),
    clamp(uMouse.y * 0.78 + cos(uTime * 0.75) * 0.12, -1.0, 1.0)
  );
  vec2 blendedGaze = mix(mouseGaze, clamp(uGazeOverride, vec2(-1.0), vec2(1.0)), clamp(uGazeOverrideMix, 0.0, 1.0));
  vec2 gaze = vec2(blendedGaze.x * 0.0054, blendedGaze.y * 0.0040);
  vec2 baseUv = uv - gaze * (irisL + irisR);

  // Subtle vertical eyelid closing squash during mid-blink
  float eyePatchL = ellipseMask(uv, uPatchL, vec2(0.046, 0.066), 0.36);
  float eyePatchR = ellipseMask(uv, uPatchR, vec2(0.048, 0.066), 0.36);
  baseUv.y += (uv.y - uEyeL.y) * 0.16 * sin(uBlinkL * 3.14159265) * eyePatchL;
  baseUv.y += (uv.y - uEyeR.y) * 0.16 * sin(uBlinkR * 3.14159265) * eyePatchR;

  vec4 color = texture2D(uBaseTex, clamp(baseUv, vec2(0.001), vec2(0.999)));

  // 6) Pixel-aligned real drawn closed-eyelid blink & wink blend
  float blinkBlend = max(eyePatchL * smoothstep(0.08, 0.88, uBlinkL), eyePatchR * smoothstep(0.08, 0.88, uBlinkR));
  if (blinkBlend > 0.001) {
    vec2 stripUv = (uv - uBlinkMin) / (uBlinkMax - uBlinkMin);
    if (stripUv.x >= 0.0 && stripUv.x <= 1.0 && stripUv.y >= 0.0 && stripUv.y <= 1.0) {
      vec4 blinkCol = texture2D(uBlinkTex, clamp(stripUv, vec2(0.002), vec2(0.998)));
      color = mix(color, blinkCol, blinkBlend);
    }
  }

  // 7) Luminous ruby/gold eye gleam, fingertip star bloom & hairpin star glint
  color.rgb += vec3(0.98, 0.58, 0.92) * irisL * (0.075 + 0.045 * sin(uTime * 3.2));
  color.rgb += vec3(1.0, 0.86, 0.42) * irisR * (0.075 + 0.045 * cos(uTime * 3.2));

  float starPulse = (0.28 + 0.22 * sin(uTime * 3.6) + uHandBoost * 0.55) * uStarPower;
  float starCore = ellipseMask(uv, uStarCenter + vec2(0.0, sin(uTime * 2.25 - 0.6) * 0.01 + uHandLift * 0.014), vec2(0.052, 0.082), 0.88);
  vec3 starTint = mix(vec3(0.75, 0.52, 1.0), vec3(0.92, 0.76, 0.42), uDayMode);
  color.rgb += starTint * starCore * starPulse * mix(0.44, 0.18, uDayMode);

  float pinGlint = ellipseMask(uv, uPinCenter, vec2(0.046, 0.078), 0.85);
  color.rgb += vec3(0.68, 0.86, 1.0) * pinGlint * (0.11 + 0.11 * sin(uTime * 2.6 + 1.1)) * mix(1.0, 0.65, uDayMode);

  // Subtle aurora shimmer along left sky (disabled in day mode)
  float auroraGlow = smoothstep(0.45, 0.0, screenUv.x) * smoothstep(0.72, 0.05, screenUv.y);
  float ray = 0.5 + 0.5 * sin(screenUv.x * 11.0 + screenUv.y * 3.0 - uTime * 0.65);
  color.rgb += mix(vec3(0.28, 0.14, 0.55), vec3(0.14, 0.36, 0.58), ray) * auroraGlow * 0.075 * (0.65 + 0.35 * sin(uTime * 0.9)) * (1.0 - uDayMode);

  float luma = dot(color.rgb, vec3(0.299, 0.587, 0.114));
  color.rgb = mix(vec3(luma), color.rgb, uSaturation);
  color.rgb = clamp(color.rgb * uTint * uBrightness, 0.0, 1.0);
  gl_FragColor = vec4(color.rgb, 1.0);
}
`;

function compileShader(gl, type, source) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const err = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error("Live2D shader compile failed: " + err);
  }
  return sh;
}

function createTexture(gl, img) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  return tex;
}

function uploadTexture(gl, tex, img) {
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
}

function loadImg(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

export function mountLive2DHajimi(container, options = {}) {
  const rigKey = LIVE2D_RIGS[options.rig] ? options.rig : "starweaver";
  const rig = LIVE2D_RIGS[rigKey];
  let currentBaseSrc = options.baseSrc || "";
  let currentBlinkSrc = options.blinkSrc || "";
  let dayMode = Boolean(options.dayMode);
  const interactive = options.interactive !== false;
  const showParticles = options.showParticles !== false;
  const showAstrolabe = options.showAstrolabe !== undefined ? options.showAstrolabe : rig.astrolabe;

  const glCanvas = document.createElement("canvas");
  glCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;";
  container.appendChild(glCanvas);

  let fxCanvas = null;
  let fxCtx = null;
  if (showParticles) {
    fxCanvas = document.createElement("canvas");
    fxCanvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;";
    container.appendChild(fxCanvas);
    fxCtx = fxCanvas.getContext("2d");
  }

  let gl = null;
  try {
    gl = glCanvas.getContext("webgl", { alpha: false, antialias: true, powerPreference: "high-performance" });
  } catch (_) {
    gl = null;
  }

  let destroyed = false;
  let paused = false;
  let rafId = 0;

  let targetMouseX = 0;
  let targetMouseY = 0;
  let mouseX = 0;
  let mouseY = 0;
  let lastPointerAt = 0;
  let handBoost = 0;

  let blinkL = 0;
  let blinkR = 0;
  let blinkTimer = 0;
  let blinkMode = "idle";
  let nextBlinkAt =
    performance.now() + (typeof options.initialBlinkDelayMs === "number" ? options.initialBlinkDelayMs : 1300);
  let nextAutoFlareAt = performance.now() + 5500;

  let earL = 0;
  let earR = 0;
  let earTimer = 0;
  let earSide = 0;
  let nextEarAt = performance.now() + 2400;

  const nightPalette = ["#ffffff", "#f5d0fe", "#c4b5fd", "#7dd3fc", "#fde68a", "#f472b6"];
  const dayPalette = ["#d4a73a", "#9f7aea", "#c084fc", "#cfa244", "#b794f4", "#c95496"];
  const nightBokehColors = ["168, 85, 247", "253, 230, 138", "125, 211, 252"];
  const dayBokehColors = ["212, 167, 58", "167, 139, 250", "216, 180, 254"];

  // Rising magic sparks from fingertip star
  const handSparks = Array.from({ length: 30 }, () => ({
    x: 0, y: 0, vx: 0, vy: 0, size: 0, life: 0, maxLife: 1, colorIndex: 0, rot: 0,
  }));

  // Multi-depth bokeh & twinkling Gemini stars
  const cosmosStars = Array.from({ length: 40 }, (_, idx) => ({
    x: Math.random() * 0.52,
    y: Math.random(),
    size: idx < 12 ? 3.5 + Math.random() * 4.8 : 0.9 + Math.random() * 2.0,
    phase: Math.random() * Math.PI * 2,
    speed: 0.0018 + Math.random() * 0.0026,
    colorIndex: Math.floor(Math.random() * nightPalette.length),
    isGemini: idx < 12,
  }));

  // Floating foreground bokeh embers
  const bokehOrbs = Array.from({ length: 14 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 14 + Math.random() * 28,
    vy: -0.00018 - Math.random() * 0.00025,
    vx: (Math.random() - 0.5) * 0.00012,
    alpha: 0.04 + Math.random() * 0.07,
    colorIndex: Math.random() < 0.5 ? 0 : Math.random() < 0.5 ? 1 : 2,
  }));

  // Delicate cursor stardust trail, click bursts & state reaction particles
  const trailSparks = [];
  const palmBursts = [];
  const typingDust = [];
  const awayZParticles = [];
  let lastTrailAt = 0;
  let lastTypingDustAt = 0;
  let lastAwayZAt = 0;

  let reactionState = "idle";
  let reactionSubagents = 0;
  let reactionReducedMotion = false;
  let reactionTriggerNonce = 0;
  let hairTime = 0;
  let astrolabeTime = 0;
  let gazeOverrideX = 0;
  let gazeOverrideY = 0;
  let gazeOverrideMix = 0;
  let handLift = 0;
  let tintR = 1;
  let tintG = 1;
  let tintB = 1;
  let brightness = 1;
  let saturation = 1;
  let starPower = 1;
  let astrolabeBrightness = 1;
  let nextNotifyEarAt = 0;

  let meteor = null;
  let nextMeteorAt = performance.now() + 3000;

  const triggerBlink = () => {
    blinkMode = "both";
    blinkTimer = 0;
  };

  const triggerWink = (side = "winkL") => {
    blinkMode = side;
    blinkTimer = 0;
    handBoost = 1.0;
    earSide = side === "winkL" ? 1 : 2;
    earTimer = 0;
    // Trigger holographic palm ring pulse
    palmBursts.push({ r: 16, maxR: 135, alpha: dayMode ? 0.86 : 0.92, color: dayMode ? "#d4a73a" : "#fde68a" });
    palmBursts.push({ r: 8, maxR: 95, alpha: dayMode ? 0.74 : 0.82, color: dayMode ? "#c95496" : "#f472b6" });
  };

  const triggerEarTwitch = () => {
    earSide = Math.random() < 0.5 ? 1 : 2;
    earTimer = 0;
  };

  const onPointerMove = (e) => {
    if (!interactive) return;
    const rect = container.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    targetMouseX = (lx / w - 0.5) * 2;
    targetMouseY = (ly / h - 0.5) * 2;
    lastPointerAt = performance.now();

    const now = performance.now();
    if (showParticles && now - lastTrailAt > 42 && trailSparks.length < 28) {
      lastTrailAt = now;
      trailSparks.push({
        x: lx,
        y: ly,
        vx: (Math.random() - 0.5) * 0.9,
        vy: -0.35 - Math.random() * 0.7,
        size: 2.4 + Math.random() * 3.2,
        life: 1,
        colorIndex: Math.floor(Math.random() * nightPalette.length),
        rot: Math.random() * Math.PI,
      });
    }
  };

  const onPointerDown = () => {
    if (!interactive) return;
    triggerWink(Math.random() < 0.72 ? "winkL" : "winkR");
  };

  if (typeof window !== "undefined") {
    window.addEventListener("pointermove", onPointerMove);
    container.addEventListener("pointerdown", onPointerDown);
  }

  let width = 1280;
  let height = 720;
  let dpr = 1;
  let imgW = 1376;
  let imgH = 768;

  const resize = () => {
    const rect = container.getBoundingClientRect();
    width = Math.max(1, Math.floor(rect.width || window.innerWidth));
    height = Math.max(1, Math.floor(rect.height || window.innerHeight));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    glCanvas.width = Math.floor(width * dpr);
    glCanvas.height = Math.floor(height * dpr);
    if (gl) gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    if (fxCanvas && fxCtx) {
      fxCanvas.width = Math.floor(width * dpr);
      fxCanvas.height = Math.floor(height * dpr);
      fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  };
  resize();
  window.addEventListener("resize", resize);

  const uvToScreen = (iu, iv) => {
    const viewAspect = width / Math.max(1, height);
    const imgAspect = imgW / Math.max(1, imgH);
    let sx = 1;
    let sy = 1;
    if (viewAspect > imgAspect) sy = imgAspect / viewAspect;
    else sx = viewAspect / imgAspect;
    sx /= rig.overscan;
    sy /= rig.overscan;
    const screenX = ((iu - rig.focusX) / sx + rig.focusX) * width;
    const screenY = ((iv - rig.focusY) / sy + rig.focusY) * height;
    return [screenX, screenY];
  };

  const draw4Star = (ctx, x, y, outerR, innerR, rot, color, alpha) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 4;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  /**
   * Draw a crisp 3D-tilted counter-rotating Holographic Gemini Astrolabe orbiting her fingertip star.
   */
  const drawPalmAstrolabe = (ctx, x, y, t, scaleFactor, power = 1) => {
    const baseR = (54 + handBoost * 16 + handLift * 8) * scaleFactor;
    const clampedPower = Math.max(0, Math.min(1.85, power));
    if (clampedPower <= 0.01 && palmBursts.length === 0) return;

    ctx.save();
    ctx.translate(x, y);

    if (clampedPower > 0.01) {
      // Soft volumetric glow behind sigil
      const aura = ctx.createRadialGradient(0, 0, 0, 0, 0, baseR * 1.45);
      if (dayMode) {
        aura.addColorStop(0, `rgba(255, 250, 232, ${Math.min(0.72, (0.30 + handBoost * 0.18) * clampedPower)})`);
        aura.addColorStop(0.32, `rgba(212, 167, 58, ${Math.min(0.45, (0.20 + handBoost * 0.14) * clampedPower)})`);
        aura.addColorStop(0.64, `rgba(139, 92, 246, ${Math.min(0.24, 0.09 * clampedPower)})`);
        aura.addColorStop(1, "rgba(139, 92, 246, 0)");
      } else {
        aura.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.95, (0.42 + handBoost * 0.25) * clampedPower)})`);
        aura.addColorStop(0.28, `rgba(216, 180, 254, ${Math.min(0.85, (0.32 + handBoost * 0.2) * clampedPower)})`);
        aura.addColorStop(0.62, `rgba(139, 92, 246, ${Math.min(0.45, 0.14 * clampedPower)})`);
        aura.addColorStop(1, "rgba(139, 92, 246, 0)");
      }
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Outer 3D tilted golden celestial ring
      ctx.save();
      ctx.globalAlpha = Math.min(1, clampedPower);
      ctx.rotate(-0.26 + Math.sin(t * 0.9) * 0.06);
      ctx.scale(1, 0.56);
      ctx.rotate(t * 0.55);

      ctx.strokeStyle = dayMode ? "rgba(202, 148, 36, 0.74)" : "rgba(253, 230, 138, 0.56)";
      ctx.lineWidth = dayMode ? 1.45 : 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, baseR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = dayMode ? "rgba(124, 82, 214, 0.58)" : "rgba(196, 181, 253, 0.45)";
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 0.84, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 12 zodiac-like celestial ticks
      ctx.strokeStyle = dayMode ? "rgba(194, 140, 28, 0.80)" : "rgba(253, 230, 138, 0.65)";
      ctx.lineWidth = dayMode ? 1.25 : 1.1;
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const r0 = i % 3 === 0 ? baseR * 0.84 : baseR * 0.92;
        const r1 = baseR * 1.04;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
      }

      // Two tiny glowing planets/nodes orbiting the outer ring
      for (let k = 0; k < 2; k++) {
        const a = k * Math.PI + t * 0.9;
        ctx.fillStyle = dayMode
          ? k === 0
            ? "#d4a73a"
            : "#db4d91"
          : k === 0
          ? "#fde68a"
          : "#f472b6";
        ctx.beginPath();
        ctx.arc(Math.cos(a) * baseR, Math.sin(a) * baseR, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Inner counter-tilted cyan-orchid orbit ring
      ctx.save();
      ctx.globalAlpha = Math.min(1, clampedPower);
      ctx.rotate(0.42 + Math.cos(t * 0.8) * 0.05);
      ctx.scale(1, 0.48);
      ctx.rotate(-t * 0.95);
      ctx.strokeStyle = dayMode ? "rgba(59, 130, 196, 0.64)" : "rgba(125, 211, 252, 0.52)";
      ctx.lineWidth = dayMode ? 1.25 : 1.15;
      ctx.setLineDash([16, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 0.66, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Delicate geometric diamond crosshairs behind the floating star
      const starPulse = (13 + 3.5 * Math.sin(t * 3.8) + handBoost * 8 + handLift * 4) * scaleFactor;
      draw4Star(
        ctx,
        0,
        0,
        starPulse,
        starPulse * 0.16,
        t * 0.35,
        dayMode ? "#d4a73a" : "#ffffff",
        Math.min(1, (dayMode ? 0.68 : 0.58 + handBoost * 0.3) * clampedPower)
      );
    }

    // Expanding shockwaves on Wink/click
    for (let i = palmBursts.length - 1; i >= 0; i--) {
      const b = palmBursts[i];
      b.r += (b.maxR - b.r) * 0.14 + 2.5;
      b.alpha *= 0.91;
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.alpha);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, b.r * scaleFactor, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      if (b.alpha < 0.02) palmBursts.splice(i, 1);
    }

    ctx.restore();
  };

  /**
   * Draw up to 5 orbiting mini-stars outside the palm astrolabe representing active subagents.
   */
  const drawSubagentStars = (ctx, x, y, t, scaleFactor, count) => {
    const n = Math.min(5, Math.max(0, count | 0));
    if (n === 0) return;
    const orbitR = ((showAstrolabe ? 74 : 48) + handLift * 8) * scaleFactor;
    const subColors = dayMode
      ? ["#3b82c4", "#d4a73a", "#d9468f", "#7c5cc8", "#109872"]
      : ["#7dd3fc", "#fde68a", "#f472b6", "#c4b5fd", "#6ee7b7"];

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.18);

    // Subtle outer guide arc
    ctx.strokeStyle = dayMode ? "rgba(124, 92, 200, 0.36)" : "rgba(196, 181, 253, 0.24)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.ellipse(0, 0, orbitR, orbitR * 0.54, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2 + t * 1.15;
      const sx = Math.cos(angle) * orbitR;
      const sy = Math.sin(angle) * orbitR * 0.54;
      const col = subColors[i % subColors.length];
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 12 * scaleFactor);
      glow.addColorStop(0, dayMode ? "rgba(255, 250, 232, 0.88)" : "rgba(255, 255, 255, 0.92)");
      glow.addColorStop(0.4, col);
      glow.addColorStop(1, "rgba(139, 92, 246, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, 12 * scaleFactor, 0, Math.PI * 2);
      ctx.fill();
      draw4Star(ctx, sx, sy, 7.2 * scaleFactor, 2.0 * scaleFactor, t * 1.6 + i, dayMode ? col : "#ffffff", 0.95);
    }

    ctx.restore();
  };

  let program = null;
  let uniforms = null;
  let baseTex = null;
  let blinkTex = null;
  let ready = false;
  let hasDrawnFirstFrame = false;
  let imageLoadToken = 0;
  let fallbackImg = null;
  let fallbackBlink = null;
  const ctx2dFallback = !gl ? glCanvas.getContext("2d") : null;

  const applyLoadedImages = (baseImg, blinkImg) => {
    imgW = baseImg.naturalWidth || 1376;
    imgH = baseImg.naturalHeight || 768;

    if (gl) {
      if (!program) {
        const vs = compileShader(gl, gl.VERTEX_SHADER, LIVE2D_VERT);
        const fs = compileShader(gl, gl.FRAGMENT_SHADER, LIVE2D_FRAG);
        program = gl.createProgram();
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        gl.useProgram(program);

        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW
        );
        const aPos = gl.getAttribLocation(program, "aPos");
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        baseTex = createTexture(gl, baseImg);
        blinkTex = createTexture(gl, blinkImg);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, baseTex);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, blinkTex);

        const loc = (n) => gl.getUniformLocation(program, n);
        uniforms = {
          uBaseTex: loc("uBaseTex"),
          uBlinkTex: loc("uBlinkTex"),
          uResolution: loc("uResolution"),
          uImageSize: loc("uImageSize"),
          uTime: loc("uTime"),
          uMouse: loc("uMouse"),
          uBlinkL: loc("uBlinkL"),
          uBlinkR: loc("uBlinkR"),
          uEarL: loc("uEarL"),
          uEarR: loc("uEarR"),
          uHandBoost: loc("uHandBoost"),
          uFocus: loc("uFocus"),
          uOverscan: loc("uOverscan"),
          uHairTime: loc("uHairTime"),
          uGazeOverride: loc("uGazeOverride"),
          uGazeOverrideMix: loc("uGazeOverrideMix"),
          uHandLift: loc("uHandLift"),
          uTint: loc("uTint"),
          uBrightness: loc("uBrightness"),
          uStarPower: loc("uStarPower"),
          uDayMode: loc("uDayMode"),
          uSaturation: loc("uSaturation"),
        };

        gl.uniform1i(uniforms.uBaseTex, 0);
        gl.uniform1i(uniforms.uBlinkTex, 1);
        gl.uniform2f(loc("uBlinkMin"), rig.blinkMin[0], rig.blinkMin[1]);
        gl.uniform2f(loc("uBlinkMax"), rig.blinkMax[0], rig.blinkMax[1]);
        gl.uniform2f(loc("uEyeL"), rig.eyeL[0], rig.eyeL[1]);
        gl.uniform2f(loc("uEyeR"), rig.eyeR[0], rig.eyeR[1]);
        gl.uniform2f(loc("uPatchL"), rig.patchL[0], rig.patchL[1]);
        gl.uniform2f(loc("uPatchR"), rig.patchR[0], rig.patchR[1]);
        gl.uniform2f(loc("uWrist"), rig.wrist[0], rig.wrist[1]);
        gl.uniform2f(loc("uHandCenter"), rig.handCenter[0], rig.handCenter[1]);
        gl.uniform2f(loc("uFingerCenter"), rig.fingerCenter[0], rig.fingerCenter[1]);
        gl.uniform2f(loc("uStarCenter"), rig.starCenter[0], rig.starCenter[1]);
        gl.uniform2f(loc("uEarLBase"), rig.earLBase[0], rig.earLBase[1]);
        gl.uniform2f(loc("uEarLCenter"), rig.earLCenter[0], rig.earLCenter[1]);
        gl.uniform2f(loc("uEarRBase"), rig.earRBase[0], rig.earRBase[1]);
        gl.uniform2f(loc("uEarRCenter"), rig.earRCenter[0], rig.earRCenter[1]);
        gl.uniform2f(loc("uPinCenter"), rig.pinCenter[0], rig.pinCenter[1]);
      } else if (baseTex && blinkTex) {
        gl.activeTexture(gl.TEXTURE0);
        uploadTexture(gl, baseTex, baseImg);
        gl.activeTexture(gl.TEXTURE1);
        uploadTexture(gl, blinkTex, blinkImg);
      }
    } else {
      fallbackImg = baseImg;
      fallbackBlink = blinkImg;
    }
    ready = true;
  };

  const setImages = ({ baseSrc: nextBase, blinkSrc: nextBlink, dayMode: nextDayMode } = {}) => {
    const targetBase = typeof nextBase === "string" && nextBase ? nextBase : currentBaseSrc;
    const targetBlink = typeof nextBlink === "string" && nextBlink ? nextBlink : currentBlinkSrc;
    if (ready && targetBase === currentBaseSrc && targetBlink === currentBlinkSrc) {
      if (typeof nextDayMode === "boolean") dayMode = nextDayMode;
      return Promise.resolve(true);
    }
    const token = ++imageLoadToken;
    return Promise.all([loadImg(targetBase), loadImg(targetBlink)])
      .then(([baseImg, blinkImg]) => {
        if (destroyed || token !== imageLoadToken) return false;
        currentBaseSrc = targetBase;
        currentBlinkSrc = targetBlink;
        if (typeof nextDayMode === "boolean") dayMode = nextDayMode;
        applyLoadedImages(baseImg, blinkImg);
        return true;
      })
      .catch(() => false);
  };

  const setDayMode = (val) => {
    dayMode = Boolean(val);
  };

  setImages({ baseSrc: currentBaseSrc, blinkSrc: currentBlinkSrc, dayMode });

  const startMs = performance.now();
  let lastMs = startMs;

  const setReaction = (next = {}) => {
    const nextState = typeof next.state === "string" ? next.state : "idle";
    const nextSubs = Math.min(5, Math.max(0, Number(next.subagentCount) || 0));
    const nextReduced = Boolean(next.reducedMotion);
    const nextNonce = Number(next.triggerNonce) || 0;
    const stateChanged = nextState !== reactionState || nextNonce !== reactionTriggerNonce;

    reactionState = nextState;
    reactionSubagents = nextSubs;
    reactionReducedMotion = nextReduced;
    reactionTriggerNonce = nextNonce;

    if (stateChanged && !reactionReducedMotion) {
      if (reactionState === "happy") {
        triggerWink(Math.random() < 0.72 ? "winkL" : "winkR");
      } else if (reactionState === "error") {
        triggerEarTwitch();
      } else if (reactionState === "notification") {
        triggerEarTwitch();
        nextNotifyEarAt = performance.now() + 750;
      } else if (reactionState === "building") {
        handBoost = Math.max(handBoost, 0.85);
      }
    }
  };

  const getHeadAnchorScreen = () => {
    const u = Math.min(0.95, rig.earRBase[0] + 0.035);
    const v = Math.max(0.08, rig.earRBase[1] - 0.01);
    const [x, y] = uvToScreen(u, v);
    return { x, y, width, height };
  };

  const updateBlink = (now, dt) => {
    if (blinkMode === "idle") {
      blinkL = 0;
      blinkR = 0;
      if (now >= nextBlinkAt) {
        const r = Math.random();
        if (reactionState === "away" || reactionState === "thinking") {
          blinkMode = "both";
        } else if (r < 0.2) {
          blinkMode = "winkL";
        } else if (r < 0.38) {
          blinkMode = "double";
        } else {
          blinkMode = "both";
        }
        blinkTimer = 0;
        if (reactionState === "away") {
          nextBlinkAt = now + 6800 + Math.random() * 3200;
        } else if (reactionState === "thinking") {
          nextBlinkAt = now + 5200 + Math.random() * 2600;
        } else {
          nextBlinkAt = now + 2500 + Math.random() * 2700;
        }
      }
      return;
    }

    blinkTimer += dt;
    const bell = (t, total) => {
      if (t <= 0 || t >= total) return 0;
      const p = t / total;
      if (p < 0.36) return p / 0.36;
      if (p < 0.56) return 1;
      return Math.max(0, 1 - (p - 0.56) / 0.44);
    };

    if (blinkMode === "both") {
      const dur = reactionState === "away" ? 0.62 : reactionState === "thinking" ? 0.40 : 0.29;
      const v = bell(blinkTimer, dur);
      blinkL = v;
      blinkR = v;
      if (blinkTimer >= dur) blinkMode = "idle";
    } else if (blinkMode === "double") {
      let v = 0;
      if (blinkTimer < 0.25) v = bell(blinkTimer, 0.25);
      else if (blinkTimer > 0.34 && blinkTimer < 0.60) v = bell(blinkTimer - 0.34, 0.26);
      blinkL = v;
      blinkR = v;
      if (blinkTimer >= 0.62) blinkMode = "idle";
    } else if (blinkMode === "winkL") {
      blinkL = bell(blinkTimer, 0.54);
      blinkR = 0;
      if (blinkTimer >= 0.54) blinkMode = "idle";
    } else if (blinkMode === "winkR") {
      blinkL = 0;
      blinkR = bell(blinkTimer, 0.54);
      if (blinkTimer >= 0.54) blinkMode = "idle";
    }
  };

  const updateEars = (now, dt) => {
    if (reactionReducedMotion && reactionState !== "idle") {
      earSide = 0;
      earL = 0;
      earR = 0;
      return;
    }
    if (earSide === 0) {
      earL = 0;
      earR = 0;
      if (reactionState === "notification" && now >= nextNotifyEarAt) {
        earSide = Math.random() < 0.5 ? 1 : 2;
        earTimer = 0;
        nextNotifyEarAt = now + 780 + Math.random() * 260;
        return;
      }
      if (now >= nextEarAt) {
        earSide = Math.random() < 0.5 ? 1 : 2;
        earTimer = 0;
        nextEarAt = now + 3000 + Math.random() * 3600;
      }
      return;
    }
    earTimer += dt;
    const wave = Math.sin(earTimer * 26.0) * Math.exp(-earTimer * 7.2) * 0.12;
    if (earSide === 1) {
      earL = wave;
      earR = wave * 0.24;
    } else {
      earR = -wave;
      earL = -wave * 0.24;
    }
    if (earTimer > 0.52) {
      earSide = 0;
      earL = 0;
      earR = 0;
    }
  };

  const renderParticles = (now, t) => {
    if (!fxCtx) return;
    fxCtx.clearRect(0, 0, width, height);
    const scaleFactor = Math.max(0.65, Math.min(1.35, width / 1280));
    const activePalette = dayMode ? dayPalette : nightPalette;
    const activeBokehColors = dayMode ? dayBokehColors : nightBokehColors;

    // 1. Floating depth-of-field bokeh orbs (halved & softened in day mode)
    for (let i = 0; i < bokehOrbs.length; i++) {
      const orb = bokehOrbs[i];
      orb.x = (orb.x + orb.vx + 1) % 1;
      orb.y = (orb.y + orb.vy + 1) % 1;
      if (dayMode && i % 2 === 1) continue;
      const ox = orb.x * width - mouseX * 18;
      const oy = orb.y * height - mouseY * 14;
      const orbColor = activeBokehColors[orb.colorIndex % activeBokehColors.length];
      const orbAlpha = dayMode ? orb.alpha * 0.45 : orb.alpha;
      const g = fxCtx.createRadialGradient(ox, oy, 0, ox, oy, orb.r * scaleFactor);
      g.addColorStop(0, `rgba(${orbColor}, ${orbAlpha})`);
      g.addColorStop(1, `rgba(${orbColor}, 0)`);
      fxCtx.fillStyle = g;
      fxCtx.beginPath();
      fxCtx.arc(ox, oy, orb.r * scaleFactor, 0, Math.PI * 2);
      fxCtx.fill();
    }

    // 2. Twinkling cosmic Gemini stars in left sky (halved & recolored to soft gold/lavender in day mode)
    for (let i = 0; i < cosmosStars.length; i++) {
      if (dayMode && i % 2 === 1) continue;
      const s = cosmosStars[i];
      const x = s.x * width - mouseX * (s.isGemini ? 11 : 4.5);
      const y = s.y * height - mouseY * (s.isGemini ? 11 : 4.5);
      const a = 0.22 + 0.78 * (0.5 + 0.5 * Math.sin(now * s.speed + s.phase));
      const starCol = activePalette[s.colorIndex % activePalette.length];
      if (s.isGemini) {
        draw4Star(
          fxCtx,
          x,
          y,
          s.size * scaleFactor,
          s.size * 0.24 * scaleFactor,
          t * 0.35 + s.phase,
          starCol,
          a * (dayMode ? 0.38 : 0.88)
        );
      } else {
        fxCtx.globalAlpha = a * (dayMode ? 0.28 : 0.65);
        fxCtx.fillStyle = starCol;
        fxCtx.beginPath();
        fxCtx.arc(x, y, s.size * scaleFactor, 0, Math.PI * 2);
        fxCtx.fill();
      }
    }

    // 3. Fingertip Holographic Gemini Astrolabe, subagent stars & rising magic sparks
    const [starX, starY] = uvToScreen(
      rig.starCenter[0] + Math.cos(t * 1.55) * 0.004 - mouseX * 0.0088,
      rig.starCenter[1] + Math.sin(t * 2.25 - 0.6) * 0.011 + handLift * 0.014 - mouseY * 0.0064
    );

    const effectiveAstroPower =
      reactionState === "error"
        ? 0
        : reactionState === "notification" && !reactionReducedMotion
        ? astrolabeBrightness * (0.28 + 0.72 * Math.abs(Math.sin(t * 7.2)))
        : astrolabeBrightness;

    if (showAstrolabe) {
      drawPalmAstrolabe(fxCtx, starX, starY, astrolabeTime, scaleFactor, effectiveAstroPower);
    } else if (effectiveAstroPower > 0.01) {
      const auraR = (30 + 10 * Math.sin(astrolabeTime * 3.4) + handBoost * 24 + handLift * 10) * scaleFactor;
      const g = fxCtx.createRadialGradient(starX, starY, 0, starX, starY, Math.max(12, auraR));
      g.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.95, 0.52 * effectiveAstroPower)})`);
      g.addColorStop(0.35, `rgba(196, 181, 253, ${Math.min(0.85, 0.34 * effectiveAstroPower)})`);
      g.addColorStop(1, "rgba(139, 92, 246, 0)");
      fxCtx.fillStyle = g;
      fxCtx.beginPath();
      fxCtx.arc(starX, starY, Math.max(12, auraR), 0, Math.PI * 2);
      fxCtx.fill();
    }

    if (!reactionReducedMotion && reactionSubagents > 0 && reactionState !== "error") {
      drawSubagentStars(fxCtx, starX, starY, astrolabeTime, scaleFactor, reactionSubagents);
    }

    if (effectiveAstroPower > 0.02) {
      const sparkSpeed = reactionState === "building" && !reactionReducedMotion ? 1.55 : 1.0;
      for (let i = 0; i < handSparks.length; i++) {
        const sp = handSparks[i];
        sp.life -= 0.014 * sparkSpeed;
        if (sp.life <= 0) {
          const ang = Math.random() * Math.PI * 2;
          const rad = Math.random() * (showAstrolabe ? 32 : 15) * scaleFactor;
          sp.x = starX + Math.cos(ang) * rad;
          sp.y = starY + Math.sin(ang) * rad * 0.7;
          sp.vx = (Math.random() - 0.5) * 0.85 * sparkSpeed;
          sp.vy = (-0.48 - Math.random() * 1.25) * sparkSpeed;
          sp.size = (2.4 + Math.random() * 4.4) * scaleFactor;
          sp.maxLife = 0.75 + Math.random() * 0.65;
          sp.life = sp.maxLife;
          sp.colorIndex = Math.floor(Math.random() * nightPalette.length);
          sp.rot = Math.random() * Math.PI;
        } else {
          sp.x += sp.vx + Math.sin(t * 2.2 + sp.rot) * 0.28;
          sp.y += sp.vy;
          sp.rot += 0.045 * sparkSpeed;
          if (dayMode && i % 2 === 1) continue;
          const ratio = Math.max(0, sp.life / sp.maxLife);
          const alpha =
            Math.sin(ratio * Math.PI) *
            Math.min(1, (0.82 + handBoost * 0.18) * effectiveAstroPower) *
            (dayMode ? 0.68 : 1);
          draw4Star(
            fxCtx,
            sp.x,
            sp.y,
            sp.size * ratio,
            sp.size * 0.24 * ratio,
            sp.rot,
            activePalette[sp.colorIndex % activePalette.length],
            alpha
          );
        }
      }
    }

    // 3b. Gentle falling stardust during typing state
    if (!reactionReducedMotion && reactionState === "typing" && now - lastTypingDustAt > 240 && typingDust.length < 22) {
      lastTypingDustAt = now;
      typingDust.push({
        x: starX + (Math.random() - 0.5) * 210 * scaleFactor,
        y: Math.max(24, starY - 120 * scaleFactor + Math.random() * 60 * scaleFactor),
        vx: (Math.random() - 0.5) * 0.45,
        vy: 0.55 + Math.random() * 0.85,
        size: (2.2 + Math.random() * 3.0) * scaleFactor,
        life: 1,
        rot: Math.random() * Math.PI,
        isGold: Math.random() < 0.5,
      });
    }
    for (let i = typingDust.length - 1; i >= 0; i--) {
      const td = typingDust[i];
      td.x += td.vx + Math.sin(t * 1.8 + td.rot) * 0.22;
      td.y += td.vy;
      td.rot += 0.03;
      td.life -= 0.011;
      if (td.life <= 0 || td.y > height + 20) {
        typingDust.splice(i, 1);
      } else {
        const alpha = Math.sin(td.life * Math.PI) * (dayMode ? 0.52 : 0.72);
        const tdCol = dayMode ? (td.isGold ? "#d4a73a" : "#9f7aea") : td.isGold ? "#fde68a" : "#c4b5fd";
        draw4Star(fxCtx, td.x, td.y, td.size, td.size * 0.24, td.rot, tdCol, alpha);
      }
    }

    // 3c. Floating sleepy "z" particles during away state
    if (!reactionReducedMotion && reactionState === "away" && now - lastAwayZAt > 1250 && awayZParticles.length < 6) {
      lastAwayZAt = now;
      const [headX, headY] = uvToScreen(rig.earRBase[0] + 0.01, Math.max(0.08, rig.earRBase[1] - 0.02));
      awayZParticles.push({
        x: headX + (Math.random() - 0.5) * 26 * scaleFactor,
        y: headY,
        vx: 0.22 + Math.random() * 0.24,
        vy: -0.45 - Math.random() * 0.28,
        size: (13 + Math.random() * 6) * scaleFactor,
        life: 1,
        phase: Math.random() * Math.PI * 2,
        glyph: Math.random() < 0.45 ? "Z" : "z",
      });
    }
    for (let i = awayZParticles.length - 1; i >= 0; i--) {
      const zp = awayZParticles[i];
      zp.x += zp.vx + Math.sin(t * 1.5 + zp.phase) * 0.25;
      zp.y += zp.vy;
      zp.life -= 0.0085;
      if (zp.life <= 0) {
        awayZParticles.splice(i, 1);
      } else {
        const alpha = Math.sin(zp.life * Math.PI) * 0.78;
        fxCtx.save();
        fxCtx.globalAlpha = Math.max(0, alpha);
        fxCtx.font = `600 ${Math.round(zp.size * (0.85 + (1 - zp.life) * 0.3))}px "SF Pro Display", "Inter", sans-serif`;
        fxCtx.fillStyle = dayMode ? "#7c5cc8" : "#c4b5fd";
        fxCtx.shadowColor = dayMode ? "rgba(124, 92, 200, 0.32)" : "rgba(139, 92, 246, 0.7)";
        fxCtx.shadowBlur = dayMode ? 4 : 8;
        fxCtx.fillText(zp.glyph, zp.x, zp.y);
        fxCtx.restore();
      }
    }

    // 4. Delicate vanishing cursor stardust trail
    for (let i = trailSparks.length - 1; i >= 0; i--) {
      const ts = trailSparks[i];
      ts.x += ts.vx;
      ts.y += ts.vy;
      ts.rot += 0.08;
      ts.life -= 0.035;
      if (ts.life <= 0) {
        trailSparks.splice(i, 1);
      } else {
        const tsCol = activePalette[ts.colorIndex % activePalette.length];
        draw4Star(
          fxCtx,
          ts.x,
          ts.y,
          ts.size * ts.life,
          ts.size * 0.25 * ts.life,
          ts.rot,
          tsCol,
          ts.life * (dayMode ? 0.48 : 0.75)
        );
      }
    }

    // 5. Occasional violet-gold shooting star in upper left sky (night mode only)
    if (!dayMode) {
      if (!meteor && now >= nextMeteorAt) {
        meteor = {
          x: width * (0.04 + Math.random() * 0.30),
          y: height * (0.05 + Math.random() * 0.20),
          vx: 10 + Math.random() * 4.5,
          vy: 4.5 + Math.random() * 2.5,
          life: 1,
        };
      }
      if (meteor) {
        meteor.x += meteor.vx;
        meteor.y += meteor.vy;
        meteor.life -= 0.028;
        if (meteor.life <= 0) {
          meteor = null;
          nextMeteorAt = now + 3800 + Math.random() * 4000;
        } else {
          const tx = meteor.x - meteor.vx * 7.5;
          const ty = meteor.y - meteor.vy * 7.5;
          const mg = fxCtx.createLinearGradient(meteor.x, meteor.y, tx, ty);
          mg.addColorStop(0, `rgba(255,255,255,${meteor.life})`);
          mg.addColorStop(0.4, `rgba(245,208,254,${meteor.life * 0.78})`);
          mg.addColorStop(1, "rgba(139,92,246,0)");
          fxCtx.strokeStyle = mg;
          fxCtx.lineWidth = 1.9;
          fxCtx.beginPath();
          fxCtx.moveTo(meteor.x, meteor.y);
          fxCtx.lineTo(tx, ty);
          fxCtx.stroke();
          draw4Star(fxCtx, meteor.x, meteor.y, 6, 1.5, now * 0.01, "#fde68a", meteor.life);
        }
      }
    } else if (meteor) {
      meteor = null;
    }

    fxCtx.globalAlpha = 1;
  };

  const loop = (now) => {
    if (destroyed) return;
    const dt = Math.min(0.05, (now - lastMs) / 1000);
    lastMs = now;

    if (!paused && !document.hidden && ready) {
      const t = (now - startMs) / 1000;
      // Autonomous organic gaze & subtle sway when running inside non-interactive wallpaper iframes (e.g. opencode-backdrop)
      if (now - lastPointerAt > 1800) {
        targetMouseX = Math.sin(t * 0.48) * 0.52 + Math.sin(t * 1.15) * 0.22;
        targetMouseY = Math.cos(t * 0.37) * 0.36 + Math.sin(t * 0.88) * 0.14;
      }
      if (now >= nextAutoFlareAt) {
        nextAutoFlareAt = now + 6800 + Math.random() * 4200;
        if (!reactionReducedMotion && reactionState !== "error" && reactionState !== "away") {
          handBoost = Math.max(handBoost, 0.78);
          if (showAstrolabe) {
            palmBursts.push({ r: 16, maxR: 120, alpha: dayMode ? 0.72 : 0.78, color: dayMode ? "#d4a73a" : "#fde68a" });
          }
        }
      }

      // Compute smooth target parameters for the active reaction state
      let tgtGazeMix = 0;
      let tgtGazeX = 0;
      let tgtGazeY = 0;
      let tgtHandLift = 0;
      let tgtHairSpeed = 1.0;
      let tgtAstroSpeed = 1.0;
      let tgtAstroBright = 1.0;
      let tgtTintR = 1.0;
      let tgtTintG = 1.0;
      let tgtTintB = 1.0;
      let tgtBrightness = 1.0;
      let tgtSaturation = 1.0;

      if (reactionState === "thinking") {
        tgtGazeMix = 1;
        tgtGazeX = 0.85;
        tgtGazeY = -0.82;
        tgtAstroSpeed = 0.35;
        tgtAstroBright = 0.44;
        if (dayMode) {
          tgtTintR = 0.98;
          tgtTintG = 0.99;
          tgtTintB = 1.02;
          tgtBrightness = 0.97;
          tgtSaturation = 0.92;
        } else {
          tgtTintR = 0.97;
          tgtTintG = 0.98;
          tgtTintB = 1.04;
          tgtBrightness = 0.95;
        }
      } else if (reactionState === "typing") {
        tgtGazeMix = 1;
        tgtGazeX = -0.58;
        tgtGazeY = 0.55;
        tgtAstroSpeed = 1.0;
        tgtAstroBright = 1.0;
      } else if (reactionState === "building") {
        tgtHandLift = 1.0;
        tgtAstroSpeed = 2.6;
        tgtAstroBright = 1.55;
        tgtBrightness = dayMode ? 1.01 : 1.04;
        tgtSaturation = dayMode ? 1.05 : 1.0;
        if (!reactionReducedMotion) {
          handBoost = Math.max(handBoost, 0.42 + 0.18 * Math.sin(t * 5.0));
        }
      } else if (reactionState === "notification") {
        tgtGazeMix = 1;
        tgtGazeX = -0.45;
        tgtGazeY = 0.90;
        tgtAstroSpeed = 1.35;
        tgtAstroBright = 1.25;
        if (dayMode) {
          tgtTintR = 1.01;
          tgtTintG = 0.99;
          tgtTintB = 1.02;
          tgtBrightness = 1.01;
          tgtSaturation = 1.04;
        } else {
          tgtTintR = 1.04;
          tgtTintG = 0.99;
          tgtTintB = 1.06;
          tgtBrightness = 1.04;
        }
      } else if (reactionState === "compacting") {
        tgtHairSpeed = 0.28;
        tgtAstroSpeed = 0.48;
        tgtAstroBright = 0.58;
        if (dayMode) {
          tgtTintR = 0.97;
          tgtTintG = 0.96;
          tgtTintB = 1.01;
          tgtBrightness = 0.93;
          tgtSaturation = 0.72;
        } else {
          tgtTintR = 0.94;
          tgtTintG = 0.92;
          tgtTintB = 1.03;
          tgtBrightness = 0.84;
        }
      } else if (reactionState === "happy") {
        if (dayMode) {
          tgtTintR = 1.02;
          tgtTintG = 1.01;
          tgtTintB = 1.00;
          tgtBrightness = 1.02;
          tgtSaturation = 1.06;
        } else {
          tgtTintR = 1.05;
          tgtTintG = 1.01;
          tgtTintB = 1.03;
          tgtBrightness = 1.07;
        }
        tgtAstroBright = 1.35;
      } else if (reactionState === "error") {
        if (dayMode) {
          tgtTintR = 0.91;
          tgtTintG = 0.95;
          tgtTintB = 1.03;
          tgtBrightness = 0.90;
          tgtSaturation = 0.58;
        } else {
          tgtTintR = 0.78;
          tgtTintG = 0.88;
          tgtTintB = 1.08;
          tgtBrightness = 0.78;
        }
        tgtAstroBright = 0.0;
        tgtAstroSpeed = 0.2;
      } else if (reactionState === "away") {
        tgtGazeMix = 1;
        tgtGazeX = 0.0;
        tgtGazeY = 0.95;
        tgtHairSpeed = 0.48;
        tgtAstroSpeed = 0.35;
        tgtAstroBright = 0.45;
        if (dayMode) {
          tgtTintR = 0.95;
          tgtTintG = 0.96;
          tgtTintB = 1.00;
          tgtBrightness = 0.87;
          tgtSaturation = 0.62;
        } else {
          tgtTintR = 0.90;
          tgtTintG = 0.92;
          tgtTintB = 1.03;
          tgtBrightness = 0.68;
        }
      }

      if (reactionReducedMotion && reactionState !== "idle") {
        // Under reduced motion, keep tint & brightness reactions only; suppress acceleration/lifting
        tgtHandLift = 0;
        tgtAstroSpeed = Math.min(1.0, tgtAstroSpeed);
      }

      const reactLerp = Math.min(1, dt * 4.5);
      const brightLerp = reactionState === "away" ? Math.min(1, dt * 0.45) : Math.min(1, dt * 3.8);
      gazeOverrideMix += (tgtGazeMix - gazeOverrideMix) * reactLerp;
      gazeOverrideX += (tgtGazeX - gazeOverrideX) * reactLerp;
      gazeOverrideY += (tgtGazeY - gazeOverrideY) * reactLerp;
      handLift += (tgtHandLift - handLift) * reactLerp;
      tintR += (tgtTintR - tintR) * reactLerp;
      tintG += (tgtTintG - tintG) * reactLerp;
      tintB += (tgtTintB - tintB) * reactLerp;
      brightness += (tgtBrightness - brightness) * brightLerp;
      saturation += (tgtSaturation - saturation) * brightLerp;
      astrolabeBrightness += (tgtAstroBright - astrolabeBrightness) * reactLerp;
      starPower =
        reactionState === "error"
          ? 0
          : reactionState === "notification" && !reactionReducedMotion
          ? astrolabeBrightness * (0.3 + 0.7 * Math.abs(Math.sin(t * 7.2)))
          : astrolabeBrightness;
      hairTime += dt * tgtHairSpeed;
      astrolabeTime += dt * tgtAstroSpeed;

      mouseX += (targetMouseX - mouseX) * Math.min(1, dt * 6.5);
      mouseY += (targetMouseY - mouseY) * Math.min(1, dt * 6.5);
      handBoost = Math.max(0, handBoost - dt * 1.35);

      updateBlink(now, dt);
      updateEars(now, dt);

      if (gl && program && uniforms) {
        gl.useProgram(program);
        gl.uniform2f(uniforms.uResolution, width, height);
        gl.uniform2f(uniforms.uImageSize, imgW, imgH);
        gl.uniform1f(uniforms.uTime, t);
        gl.uniform2f(uniforms.uMouse, mouseX, mouseY);
        gl.uniform1f(uniforms.uBlinkL, blinkL);
        gl.uniform1f(uniforms.uBlinkR, blinkR);
        gl.uniform1f(uniforms.uEarL, earL);
        gl.uniform1f(uniforms.uEarR, earR);
        gl.uniform1f(uniforms.uHandBoost, handBoost);
        gl.uniform2f(uniforms.uFocus, rig.focusX, rig.focusY);
        gl.uniform1f(uniforms.uOverscan, rig.overscan);
        gl.uniform1f(uniforms.uHairTime, hairTime);
        gl.uniform2f(uniforms.uGazeOverride, gazeOverrideX, gazeOverrideY);
        gl.uniform1f(uniforms.uGazeOverrideMix, gazeOverrideMix);
        gl.uniform1f(uniforms.uHandLift, handLift);
        gl.uniform3f(uniforms.uTint, tintR, tintG, tintB);
        gl.uniform1f(uniforms.uBrightness, brightness);
        gl.uniform1f(uniforms.uStarPower, starPower);
        gl.uniform1f(uniforms.uDayMode, dayMode ? 1.0 : 0.0);
        gl.uniform1f(uniforms.uSaturation, saturation);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        if (!hasDrawnFirstFrame) {
          hasDrawnFirstFrame = true;
          glCanvas.style.opacity = "1";
        }
      } else if (ctx2dFallback && fallbackImg) {
        const scale = Math.max(glCanvas.width / imgW, glCanvas.height / imgH) * rig.overscan;
        const dw = imgW * scale;
        const dh = imgH * scale;
        const dx = (glCanvas.width - dw) * rig.focusX - mouseX * 10;
        const dy = (glCanvas.height - dh) * rig.focusY + Math.sin(t * 1.65) * 4 - mouseY * 8;
        ctx2dFallback.clearRect(0, 0, glCanvas.width, glCanvas.height);
        ctx2dFallback.drawImage(fallbackImg, dx, dy, dw, dh);
        if (fallbackBlink && (blinkL > 0.1 || blinkR > 0.1)) {
          ctx2dFallback.save();
          ctx2dFallback.globalAlpha = Math.max(blinkL, blinkR);
          ctx2dFallback.drawImage(
            fallbackBlink,
            dx + rig.blinkMin[0] * dw,
            dy + rig.blinkMin[1] * dh,
            (rig.blinkMax[0] - rig.blinkMin[0]) * dw,
            (rig.blinkMax[1] - rig.blinkMin[1]) * dh
          );
          ctx2dFallback.restore();
        }
        if (!hasDrawnFirstFrame) {
          hasDrawnFirstFrame = true;
          glCanvas.style.opacity = "1";
        }
      }

      renderParticles(now, t);
    }

    rafId = requestAnimationFrame(loop);
  };

  rafId = requestAnimationFrame(loop);

  return {
    triggerBlink,
    triggerWink,
    triggerEarTwitch,
    setImages,
    setDayMode,
    setReaction,
    getHeadAnchorScreen,
    resize,
    setPaused(val) {
      paused = Boolean(val);
      if (!paused) resize();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerdown", onPointerDown);
      if (gl) {
        if (baseTex) gl.deleteTexture(baseTex);
        if (blinkTex) gl.deleteTexture(blinkTex);
        const lose = gl.getExtension("WEBGL_lose_context");
        if (lose) lose.loseContext();
      }
      glCanvas.remove();
      if (fxCanvas) fxCanvas.remove();
    },
  };
}
