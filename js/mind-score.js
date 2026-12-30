// The rules of the three tests and what is remembered of them. Pure functions: checked in Node.

export const REACTION = { tries: 5, min: 110, max: 1000, waitMin: 1500, waitMax: 4000 };
export const SPAN = { from: 2, to: 9, on: 600, off: 400, attempts: 2 };
export const STROOP = { practice: 4, each: 12, min: 200, max: 3000, enough: 8, gap: 500 };

export function median(list) {
  if (!list.length) return null;
  const a = [...list].sort((x, y) => x - y), m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

/** What a single press counts as: 'ok', 'early' (before the light or too fast to be a reaction) or 'slow'. */
export const judge = (ms) => (ms < REACTION.min ? 'early' : ms > REACTION.max ? 'slow' : 'ok');

export const reactionClass = (ms) => (ms < 260 ? 'hitro' : ms <= 420 ? 'tipicno' : 'pocasi');
export const spanClass = (n) => (n >= 7 ? 'vec' : n >= 5 ? 'tipicno' : n >= 2 ? 'manj' : 'brez');
export const stroopClass = (d) => (d < 0 ? 'obratno' : d < 50 ? 'hitro' : d <= 200 ? 'tipicno' : 'pocasi');

/** The span test as a small machine: length, attempts left, longest correct. */
export function spanStep(s, correct) {
  const next = { ...s };
  if (correct) {
    next.best = s.length;
    if (s.length >= SPAN.to) next.over = true;
    else { next.length++; next.failed = 0; }
  } else if (++next.failed >= SPAN.attempts) next.over = true;
  return next;
}
export const spanStart = () => ({ length: SPAN.from, failed: 0, best: 0, over: false });

/** 12 congruent and 12 incongruent words, mixed; no ink colour more than twice in a row. */
export function stroopDeck(rand, each = STROOP.each, inks = 4) {
  for (;;) {
    const deck = [];
    for (let i = 0; i < each * 2; i++) {
      const ink = i % inks;
      const same = i < each;
      // Twelve of each kind, three per ink.
      deck.push({ ink, same, word: same ? ink : (ink + 1 + Math.floor(rand() * (inks - 1))) % inks });
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    if (deck.every((c, i) => i < 2 || !(c.ink === deck[i - 1].ink && c.ink === deck[i - 2].ink))) return deck;
  }
}

/** Trials are {same, correct, ms}. Null difference when a group has too few valid answers. */
export function stroopScore(trials) {
  const valid = (same) => trials.filter((t) => t.same === same && t.correct && t.ms >= STROOP.min && t.ms <= STROOP.max).map((t) => t.ms);
  const c = valid(true), i = valid(false);
  const errors = trials.filter((t) => !t.correct).length;
  if (c.length < STROOP.enough || i.length < STROOP.enough) return { errors, diff: null };
  return { errors, same: Math.round(median(c)), other: Math.round(median(i)), diff: Math.round(median(i) - median(c)) };
}

/** A real day written as YYYY-MM-DD: 2026-02-30 is none. */
const day = (d) => {
  if (typeof d !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(d)) return false;
  const time = Date.parse(`${d}T12:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(d);
};
const whole = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;

/** Whatever was stored, only sound values come out. */
export function parseStore(text) {
  const out = { seed: null, date: '', results: {} };
  let data;
  try { data = JSON.parse(text); } catch { return out; }
  if (!data || typeof data !== 'object') return out;
  if (whole(data.seed, 1, 4294967295)) out.seed = Math.floor(data.seed);
  if (day(data.date)) out.date = data.date;
  const r = data.results && typeof data.results === 'object' ? data.results : {};
  if (whole(r.odziv?.ms, REACTION.min, REACTION.max)) out.results.odziv = { ms: Math.round(r.odziv.ms) };
  if (whole(r.spomin?.n, SPAN.from, SPAN.to)) out.results.spomin = { n: Math.round(r.spomin.n) };
  if (whole(r.stroop?.diff, -2800, 2800)) {
    out.results.stroop = { diff: Math.round(r.stroop.diff), errors: whole(r.stroop.errors, 0, 24) ? Math.round(r.stroop.errors) : 0, shapes: r.stroop.shapes === true };
  }
  return out;
}

/** One number from the personal seed, the date and the results: the same input, the same brain. */
export function shapeSeed({ seed, date, results }) {
  const text = [seed, date, results.odziv?.ms ?? '-', results.spomin?.n ?? '-', results.stroop?.diff ?? '-'].join('|');
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0 || 1;
}

/** What the portrait looks like. A missing test gives the neutral middle form. */
export function traits({ results }) {
  const speed = results.odziv ? reactionClass(results.odziv.ms) : null;
  const density = results.spomin ? spanClass(results.spomin.n) : null;
  let bridge = results.stroop ? stroopClass(results.stroop.diff) : null;
  if (bridge === 'obratno') bridge = 'hitro';
  return { speed, density, bridge, done: Object.keys(results).length };
}
