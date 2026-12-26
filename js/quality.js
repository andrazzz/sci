// Decides when rendering should get cheaper, and when it can get richer again.
// Pure logic (no DOM, no Three.js), so it can be checked in Node.
import { QUALITY } from './config.js';

export function createQuality(apply) {
  const quality = { level: 0, frameMs: 16 };
  let samples = 0, total = 0, skip = false, good = 0, needed = 1, raised = false;
  const step = (level) => {
    quality.level = level;
    apply(level);
  };
  return {
    quality,
    /** Call after returning to the tab: the next frame covers the time away. */
    skipNext() { skip = true; },
    watch(ms) {
      if (skip) { skip = false; return; }
      total += Math.min(ms, QUALITY.longestFrameMs); samples++;
      // Very slow devices are judged by time, not by a long count of frames.
      if (samples < QUALITY.sampleFrames && (total < QUALITY.sampleMs || samples < 6)) return;
      quality.frameMs = total / samples;
      total = 0; samples = 0;
      if (quality.frameMs > QUALITY.slowFrameMs) {
        good = 0;
        // Raising it was too much for this device: wait longer before the next try.
        if (raised) needed = Math.min(needed * 2, 32);
        raised = false;
        if (quality.level < QUALITY.levels) step(quality.level + 1);
      } else if (quality.frameMs < QUALITY.fastFrameMs && quality.level > 0) {
        if (++good >= needed) { good = 0; raised = true; step(quality.level - 1); }
      } else good = 0;
    },
  };
}
