// All tunables in one place.
export const PALETTE = ['#ff6f61', '#3ee6ff', '#ffd84d', '#a86bff', '#ff4fd8'];

export const BRAIN = {
  pointsDesktop: 46000,
  pointsPhone: 17000,
  neuronsDesktop: 520,
  neuronsPhone: 300,
  fibreSegments: 16,
  dustPoints: 900,
};

export const CAMERA = {
  fov: 42,
  home: { yaw: -1.2, pitch: 0.12, dist: 5.4 },
  minDist: 2.8,
  maxDist: 8.5,
  introSeconds: 4.2,
};

export const WAVE_SPEED = { secondsPerUnit: 0.55, minHop: 0.07 };

export const SYNAPSE = {
  vesicles: 14,
  transmittersPerVesicle: 36,
  interval: 1.9,
  rest: -70,
  threshold: -55,
  millivoltsPerHit: 0.11,
  leakPerSecond: 1.7,
};

export const GROW = { maxNeurons: 60, seedNeurons: 6, reach: 260, links: 3 };

export const QUALITY = {
  maxPixelRatio: 1.75,
  levels: 3,
  slowFrameMs: 40,     // slower than this: one level down
  fastFrameMs: 35,     // faster than this: one level back up (a 30 fps cap still counts)
  longestFrameMs: 500, // longer frames count as this much
  sampleFrames: 90,
  sampleMs: 4000,
};
