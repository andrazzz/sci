// What the music is made of: one mode, its chords and the colour of every part of the journey.

// D dorian, as steps above D. Everything that sounds is taken from here.
export const SCALE = [0, 2, 3, 5, 7, 9, 10];
export const TONIC = 38; // D2 as a MIDI note

// Chords as degrees of the scale (7 = one octave up): bass first, then the pad voices.
export const CHORDS = {
  Dm9: [0, 7, 11, 13, 15, 16],
  Fmaj7: [2, 9, 11, 13, 15],
  G69: [3, 7, 10, 12, 16],
  Am7: [4, 8, 11, 13, 16],
  Cmaj9: [6, 10, 13, 15, 17],
  Em7: [1, 8, 10, 12, 14],
  Home: [0, 4, 8, 11, 14, 18], // open and warm: the end of the journey
};
// Which chord may follow which.
export const NEXT = {
  Dm9: ['Fmaj7', 'G69', 'Am7', 'Cmaj9'],
  Fmaj7: ['Cmaj9', 'G69', 'Dm9', 'Em7'],
  G69: ['Dm9', 'Fmaj7', 'Am7'],
  Am7: ['Fmaj7', 'Dm9', 'G69'],
  Cmaj9: ['Dm9', 'G69', 'Em7'],
  Em7: ['Fmaj7', 'Am7', 'Cmaj9'],
  Home: ['Home'],
};

// len: seconds a chord lasts; cut: how open the pad is (Hz); bells: chance of a motif in a bar;
// high: octave of the bells; air: the breath of noise; wet: how much room; echo: the delay;
// bpm and beat: the heartbeat; arp: notes per beat that run on (0 none).
export const PARTS = {
  brain: { len: 9, cut: 900, pad: 1, bells: 0.55, high: 3, air: 1, wet: 0.95, echo: 0.45, bpm: 52, beat: 0.7, arp: 0 },
  regions: { len: 8, cut: 1600, pad: 0.8, bells: 0.8, high: 3, air: 0.4, wet: 0.5, echo: 0.3, bpm: 60, beat: 0.45, arp: 0 },
  journeys: { len: 6, cut: 1100, pad: 0.7, bells: 0.25, high: 3, air: 0.35, wet: 0.45, echo: 0.55, bpm: 96, beat: 1, arp: 2 },
  synapse: { len: 10, cut: 520, pad: 0.85, bells: 0.4, high: 2, air: 0.8, wet: 1.2, echo: 0.8, bpm: 58, beat: 0.9, arp: 0 },
  chem: { len: 9, cut: 640, pad: 0.85, bells: 0.45, high: 2, air: 0.7, wet: 1.1, echo: 0.7, bpm: 58, beat: 0.8, arp: 0 },
  memory: { len: 11, cut: 800, pad: 1.05, bells: 0.9, high: 3, air: 0.6, wet: 1, echo: 0.55, bpm: 46, beat: 0.35, arp: 0 },
  grow: { len: 6, cut: 1800, pad: 0.6, bells: 0.95, high: 3, air: 0.3, wet: 0.6, echo: 0.5, bpm: 84, beat: 0.5, arp: 1 },
  waves: { len: 8, cut: 900, pad: 1, bells: 0.4, high: 2, air: 0.7, wet: 0.8, echo: 0.5, bpm: 60, beat: 0.8, arp: 0 },
  myths: { len: 9, cut: 1000, pad: 0.6, bells: 0.3, high: 4, air: 1.2, wet: 1.2, echo: 0.6, bpm: 50, beat: 0.3, arp: 0 },
  map: { len: 8, cut: 700, pad: 0.7, bells: 0.2, high: 3, air: 0.6, wet: 0.9, echo: 0.4, bpm: 50, beat: 0.3, arp: 0 },
  end: { len: 12, cut: 1400, pad: 1.15, bells: 0.5, high: 3, air: 0.7, wet: 1, echo: 0.4, bpm: 44, beat: 0.25, arp: 0 },
  mind: { len: 9, cut: 1300, pad: 0.9, bells: 0.7, high: 3, air: 0.5, wet: 0.9, echo: 0.5, bpm: 56, beat: 0.5, arp: 0 },
  sources: { len: 12, cut: 600, pad: 0.6, bells: 0.15, high: 3, air: 0.4, wet: 0.8, echo: 0.3, bpm: 44, beat: 0, arp: 0 },
};
PARTS.night = PARTS.waves;

// The waves and the night follow the chosen band and the stage of sleep.
export const BANDS = {
  delta: { len: 13, cut: 340, bells: 0.12, high: 1, bpm: 40, beat: 1, arp: 0, air: 0.9 },
  theta: { len: 11, cut: 520, bells: 0.3, high: 2, bpm: 48, beat: 0.8, arp: 0 },
  alfa: {},
  beta: { len: 6, cut: 1700, bells: 0.6, bpm: 88, beat: 0.6, arp: 2 },
  gama: { len: 5, cut: 2300, bells: 0.8, high: 4, bpm: 112, beat: 0.5, arp: 4 },
};
export const SLEEP = {
  W: {},
  N1: { bells: 0.2, pad: 0.9 },
  N2: { bells: 0.55, high: 3 },
  N3: { len: 14, cut: 300, bells: 0.05, bpm: 36, beat: 1.1, air: 1 },
  REM: { cut: 1300, bells: 0.95, high: 3, wet: 1.2, echo: 0.75 },
};

// How a neuron sounds, by the story region it belongs to (-1: none).
export const TIMBRES = [
  { type: 'sine', ratio: 2, index: 0.6, decay: 1.6 },      // memory: warm
  { type: 'sine', ratio: 3.01, index: 1.1, decay: 2.2 },   // dreams: glass
  { type: 'triangle', ratio: 1.41, index: 0.5, decay: 0.7 }, // fear: dry
  { type: 'sine', ratio: 1, index: 1.6, decay: 0.9 },      // language: vowel-like
  { type: 'triangle', ratio: 2, index: 0.3, decay: 0.5 },  // movement: pluck
];
export const PLAIN = { type: 'sine', ratio: 3.5, index: 0.7, decay: 1.3 };
