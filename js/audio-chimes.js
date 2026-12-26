/**
 * ============================================================================
 * CHENNAI 22K GOLD NEXT: PHYSICAL ACOUSTIC GOLD COIN CHIME
 * Synthesizes resonant acoustic tone of 22K sovereign coin strike via Web Audio
 * ============================================================================
 */

(function(root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.GoldAudio = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : (typeof self !== "undefined" ? self : this), function() {
  "use strict";

  const MUTE_KEY = "gold_audio_muted_next";
  const MAX_RESUME_DELAY_MS = 250;
  let audioCtx = null;
  let muted = readMuted();

  function readMuted() {
    try {
      if (typeof localStorage !== "undefined" && localStorage && typeof localStorage.getItem === "function") {
        const raw = localStorage.getItem(MUTE_KEY);
        return raw === "1" || raw === "true";
      }
    } catch (_) {}
    return false;
  }

  function isMuted() {
    return Boolean(muted);
  }

  function setMuted(value) {
    muted = Boolean(value);
    try {
      if (typeof localStorage !== "undefined" && localStorage && typeof localStorage.setItem === "function") {
        localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
      }
    } catch (_) {}
    return muted;
  }

  function clampVolume(volume) {
    if (volume === undefined) return 0.8;
    const num = Number(volume);
    if (!Number.isFinite(num)) return 0;
    return Math.max(0, Math.min(1, num));
  }

  function getAudioContextConstructor() {
    if (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext)) {
      return window.AudioContext || window.webkitAudioContext;
    }
    if (typeof globalThis !== "undefined" && (globalThis.AudioContext || globalThis.webkitAudioContext)) {
      return globalThis.AudioContext || globalThis.webkitAudioContext;
    }
    return null;
  }

  function ensureAudioContext() {
    if (audioCtx && audioCtx.state === "closed") {
      audioCtx = null;
    }
    if (!audioCtx) {
      const AudioCtor = getAudioContextConstructor();
      if (!AudioCtor) return null;
      audioCtx = new AudioCtor();
    }
    return audioCtx;
  }

  async function unlock() {
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return false;
      if ((ctx.state === "suspended" || ctx.state === "interrupted") && typeof ctx.resume === "function") {
        await ctx.resume();
      }
      return ctx.state === "running";
    } catch (_) {
      return false;
    }
  }

  function disconnectNodes(nodes) {
    nodes.forEach(node => {
      try {
        if (node && typeof node.disconnect === "function") node.disconnect();
      } catch (_) {}
    });
  }

  function scheduleChime(ctx, safeVol) {
    if (!ctx || ctx.state !== "running" || muted || safeVol <= 0) return false;
    let osc1 = null, gain1 = null, osc2 = null, gain2 = null;
    try {
      const now = ctx.currentTime;

      // Primary ring oscillator
      osc1 = ctx.createOscillator();
      gain1 = ctx.createGain();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(5420, now);
      osc1.frequency.exponentialRampToValueAtTime(5380, now + 1.2);

      const peak1 = Math.max(0.0001, Math.min(1, safeVol * 0.4));
      gain1.gain.setValueAtTime(Math.min(0.001, peak1), now);
      gain1.gain.linearRampToValueAtTime(peak1, now + 0.005);
      gain1.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);

      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      const o1 = osc1, g1 = gain1;
      osc1.onended = () => disconnectNodes([o1, g1]);

      // Harmonic shimmer overtone
      osc2 = ctx.createOscillator();
      gain2 = ctx.createGain();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(10840, now);

      const peak2 = Math.max(0.0001, Math.min(1, safeVol * 0.15));
      gain2.gain.setValueAtTime(Math.min(0.001, peak2), now);
      gain2.gain.linearRampToValueAtTime(peak2, now + 0.003);
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);

      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      const o2 = osc2, g2 = gain2;
      osc2.onended = () => disconnectNodes([o2, g2]);

      osc1.start(now);
      osc2.start(now);

      osc1.stop(now + 1.25);
      osc2.stop(now + 0.85);
      return true;
    } catch (_) {
      disconnectNodes([osc1, gain1, osc2, gain2]);
      return false;
    }
  }

  /**
   * Play high-resonance gold coin acoustic ping
   * Fundamental frequency of 8g Sovereign: ~5400Hz + overtone series with exponential decay
   */
  function playCoinChime(volume = 0.8) {
    try {
      if (muted) return false;
      const safeVol = clampVolume(volume);
      if (safeVol <= 0) return false;
      if (typeof document !== "undefined" && document.hidden) return false;

      const ctx = ensureAudioContext();
      if (!ctx) return false;

      if (ctx.state === "running") {
        return scheduleChime(ctx, safeVol);
      }

      if ((ctx.state === "suspended" || ctx.state === "interrupted") && typeof ctx.resume === "function") {
        const requestedAt = Date.now();
        const result = ctx.resume();
        if (result && typeof result.then === "function") {
          return result.then(() => {
            if (ctx.state !== "running") return false;
            if (Date.now() - requestedAt > MAX_RESUME_DELAY_MS) return false;
            if (typeof document !== "undefined" && document.hidden) return false;
            return scheduleChime(ctx, safeVol);
          }).catch(() => false);
        }
        return ctx.state === "running" ? scheduleChime(ctx, safeVol) : false;
      }

      return false;
    } catch (_) {
      // Audio permission or unsupported context handled silently
      return false;
    }
  }

  function haptic(ms = 10) {
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      const duration = Number.isFinite(Number(ms)) ? Math.max(0, Math.min(200, Math.round(Number(ms)))) : 10;
      if (duration <= 0) return;
      try { navigator.vibrate(duration); } catch (_) {}
    }
  }

  return {
    unlock,
    playCoinChime,
    isMuted,
    setMuted,
    haptic
  };
});
