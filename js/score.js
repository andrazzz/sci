// The score: a graph of WebAudio nodes that composes itself. No samples, no DOM, no shared state,
// so the same code plays in the page and renders into an OfflineAudioContext.
// Every method takes the time it should sound at.
import { SCALE, TONIC, CHORDS, NEXT, PARTS, BANDS, SLEEP, TIMBRES, PLAIN } from './data/score.js';

export const MAX_VOICES = 48;

/** MIDI note of a degree of the mode; degree 0 is the tonic D, `octave` 0 starts at D2. */
export const midiOf = (degree, octave = 0) => {
  const n = SCALE.length;
  return TONIC + 12 * (octave + Math.floor(degree / n)) + SCALE[((degree % n) + n) % n];
};
export const hzOf = (midi) => 440 * 2 ** ((midi - 69) / 12);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const PENTA = [0, 2, 3, 4, 6]; // degrees without the half steps, for running figures

export function createScore(ctx, { rand = Math.random, destination = ctx.destination, volume = 0.8 } = {}) {
  const gain = (value, to) => {
    const g = ctx.createGain();
    g.gain.value = value;
    if (to) g.connect(to);
    return g;
  };
  const filter = (type, frequency, q, to) => {
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = frequency; f.Q.value = q;
    if (to) f.connect(to);
    return f;
  };
  const panner = (pan, to) => {
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    p.connect(to);
    return p;
  };

  // ---- The way out: rumble and offset removed, two stages of compression, a soft ceiling ----
  const master = gain(volume);
  const fader = gain(0, destination);
  const ceiling = ctx.createWaveShaper();
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = i / 1024 - 1, a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.28 * Math.tanh((a - 0.6) / 0.28));
  }
  ceiling.curve = curve;
  ceiling.connect(master);
  master.connect(fader);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -9; limiter.knee.value = 3; limiter.ratio.value = 16;
  limiter.attack.value = 0.003; limiter.release.value = 0.2;
  limiter.connect(ceiling);
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -22; glue.knee.value = 18; glue.ratio.value = 2.5;
  glue.attack.value = 0.03; glue.release.value = 0.4;
  glue.connect(limiter);
  const mix = filter('highpass', 30, 0.6, glue);

  // ---- The room: a computed impulse, and a ping-pong delay ----
  const reverb = ctx.createConvolver();
  const seconds = 3.6, length = Math.floor(ctx.sampleRate * seconds);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = impulse.getChannelData(c);
    let low = 0;
    const pre = Math.floor(ctx.sampleRate * 0.018);
    for (let i = pre; i < length; i++) {
      const t = i / length;
      // The tail darkens as it dies away, like a large soft space.
      low += (rand() * 2 - 1 - low) * (0.55 - 0.45 * t);
      data[i] = low * (1 - t) ** 3 * Math.min(1, (i - pre) / 400);
    }
  }
  reverb.buffer = impulse;
  const wet = gain(0.55, mix);
  reverb.connect(wet);
  const room = gain(1, reverb);

  const echo = gain(1);
  const left = ctx.createDelay(1), right = ctx.createDelay(1);
  left.delayTime.value = 0.375; right.delayTime.value = 0.5625;
  const back = gain(0.38), over = gain(0.38);
  const damp = filter('lowpass', 2400, 0.3, left);
  echo.connect(damp);
  left.connect(back).connect(right);
  right.connect(over).connect(damp);
  const echoOut = gain(0.55, mix);
  left.connect(panner(-0.7, echoOut));
  right.connect(panner(0.7, echoOut));
  left.connect(room);

  // ---- Layers ----
  const padOut = gain(0.9, mix);
  const padFilter = filter('lowpass', 900, 0.5, padOut);
  padOut.connect(gain(0.55, room));
  const drift = ctx.createOscillator(), depth = gain(260);
  drift.frequency.value = 0.043;
  drift.connect(depth).connect(padFilter.frequency);
  const softWave = ctx.createPeriodicWave(new Float32Array(9), Float32Array.from([0, 1, 0.42, 0.22, 0.12, 0.08, 0.05, 0.03, 0.02]));
  const subOut = gain(0.8, mix);
  const bellOut = gain(1, mix);
  const bellRoom = gain(0.6, room), bellEcho = gain(0.4, echo);
  bellOut.connect(bellRoom); bellOut.connect(bellEcho);
  const fxOut = gain(1, mix);
  fxOut.connect(gain(0.4, room)); fxOut.connect(gain(0.22, echo));

  // Breath: two seconds of noise in a loop, never heard unfiltered.
  const noise = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = noise.getChannelData(c);
    for (let i = 0; i < data.length; i++) data[i] = rand() * 2 - 1;
  }
  const noiseSource = () => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    return s;
  };
  const airOut = gain(0, mix);
  airOut.connect(gain(0.8, room));
  const airFilter = filter('bandpass', 1500, 0.9, airOut);
  const air = noiseSource(), sweep = ctx.createOscillator(), sweepDepth = gain(700);
  sweep.frequency.value = 0.031;
  sweep.connect(sweepDepth).connect(airFilter.frequency);
  const breathe = gain(0.6, airFilter), tide = ctx.createOscillator(), tideDepth = gain(0.4);
  tide.frequency.value = 0.09;
  tide.connect(tideDepth).connect(breathe.gain);
  air.connect(breathe);

  // The charge of a thought storm and the wind of a ride: silent until asked for.
  const chargeOut = gain(0, fxOut), chargeFilter = filter('lowpass', 200, 4, chargeOut);
  const chargeOscs = [0, 7, 12].map((semi, i) => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = hzOf(TONIC + semi);
    o.detune.value = (i - 1) * 9;
    o.connect(gain(0.3, chargeFilter));
    return o;
  });
  const rush = gain(0, mix), rushFilter = filter('bandpass', 500, 1.4, rush);
  rush.connect(gain(0.3, room));
  const wind = noiseSource();
  wind.connect(rushFilter);

  const always = [drift, sweep, tide, air, wind, ...chargeOscs];

  const log = { chords: [], motifs: 0, most: 0 };

  // ---- One-shot voices: capped, and let go of when they have sounded ----
  let voices = [];
  function claim(t, end, important) {
    voices = voices.filter((v) => v.end > ctx.currentTime);
    let busy = 0;
    for (const v of voices) if (v.start <= t && v.end > t) busy++;
    if (busy >= (important ? MAX_VOICES + 8 : MAX_VOICES)) return false;
    voices.push({ start: t, end });
    if (busy + 1 > log.most) log.most = busy + 1;
    return true;
  }
  const release = (source, nodes) => { source.onended = () => { for (const n of nodes) n.disconnect(); }; };
  /** A gain that rises from silence and returns to it, so nothing can click. */
  function envelope(t, attack, peak, hold, fall, to) {
    const g = gain(0, to);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    if (hold > 0) g.gain.setValueAtTime(peak, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * 0.001), t + attack + hold + fall);
    g.gain.linearRampToValueAtTime(0, t + attack + hold + fall + 0.02);
    return g;
  }

  /** A soft struck tone: a sine bent by another one (FM). */
  function tone(t, midi, { level = 0.12, pan = 0, attack = 0.008, decay = 1.6, ratio = 3.5, index = 0.7, type = 'sine', out = bellOut, important } = {}) {
    const end = t + attack + decay + 0.05;
    if (!claim(t, end, important)) return false;
    const f = hzOf(midi);
    const p = panner(pan, out), env = envelope(t, attack, level, 0, decay, p);
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), amount = gain(0);
    car.type = type;
    car.frequency.value = f;
    mod.frequency.value = f * ratio;
    // High notes are bent less: nothing shrill.
    amount.gain.setValueAtTime(f * index * Math.min(1, 700 / f), t);
    amount.gain.exponentialRampToValueAtTime(1, t + decay * 0.7);
    mod.connect(amount).connect(car.frequency);
    car.connect(env);
    car.start(t); mod.start(t);
    car.stop(end); mod.stop(end);
    release(car, [car, mod, amount, env, p]);
    return true;
  }

  /** A burst or sweep of filtered noise. */
  function hiss(t, { from, to = from, q = 1.2, level = 0.1, attack = 0.02, decay = 0.6, pan = 0, out = fxOut }) {
    const end = t + attack + decay + 0.05;
    if (!claim(t, end, true)) return;
    const p = panner(pan, out), env = envelope(t, attack, level, 0, decay, p);
    const band = filter('bandpass', from, q, env);
    band.frequency.setValueAtTime(from, t);
    band.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    const source = noiseSource();
    source.connect(band);
    source.start(t, rand() * 2);
    source.stop(end);
    release(source, [source, band, env, p]);
  }

  /** A deep, falling thump or a swell. */
  function low(t, { from, to = from, level = 0.3, attack = 0.012, decay = 0.35, hold = 0, type = 'sine', out = subOut }) {
    const end = t + attack + hold + decay + 0.05;
    if (!claim(t, end, true)) return;
    const env = envelope(t, attack, level, hold, decay, out);
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + attack + decay * 0.6);
    o.connect(env);
    o.start(t); o.stop(end);
    release(o, [o, env]);
  }

  // ---- The composer ----
  let part = 'brain', band = 'alfa', stage = null, era = 16, calm = 0, running = false;
  let params = { ...PARTS.brain };
  let chord = 'Dm9', nextChord = 0, nextBeat = 0, nextStep = 0, stepCount = 0;
  let motif = [4, 6, 7], steps = 0;

  function colour() {
    const p = { ...PARTS[part] ?? PARTS.brain };
    if (part === 'waves' || part === 'night') {
      Object.assign(p, BANDS[band]);
      if (part === 'night' && stage) Object.assign(p, SLEEP[stage]);
    }
    if (part === 'map') {
      // From one worm to a whole mind: the years grow denser.
      const full = era / 16;
      Object.assign(p, { bells: 0.05 + full * 0.9, arp: era >= 12 ? 2 : era >= 8 ? 1 : 0, cut: 500 + full * 1500, pad: 0.45 + full * 0.6, beat: full * 0.6, bpm: 46 + full * 40 });
    }
    if (calm > 0) { p.cut *= 0.55; p.bells *= 0.3; p.bpm *= 0.75; p.arp = 0; }
    return p;
  }

  function apply(t, tau = 1.1) {
    params = colour();
    padFilter.frequency.setTargetAtTime(params.cut, t, tau);
    padOut.gain.setTargetAtTime(0.9 * params.pad, t, tau);
    wet.gain.setTargetAtTime(0.55 * params.wet, t, tau);
    echoOut.gain.setTargetAtTime(0.9 * params.echo, t, tau);
    airOut.gain.setTargetAtTime(0.055 * params.air, t, tau);
    const spb = 60 / params.bpm;
    // The echo follows the tempo very slowly: a delay time that moves fast ticks in every block.
    left.delayTime.setTargetAtTime(clamp(spb * 0.75, 0.2, 0.9), t, 6);
    right.delayTime.setTargetAtTime(clamp(spb * 0.5, 0.15, 0.95), t, 6);
  }

  /** The pad and the bass take the next chord; the old one dies away under it. */
  function playChord(t, name, len, attack = Math.min(3, len * 0.35)) {
    chord = name;
    log.chords.push({ t, name, part });
    const notes = CHORDS[name];
    const hold = Math.max(0, len - attack), fall = 4.5;
    notes.slice(1).forEach((degree, i) => {
      const pan = (i % 2 ? 1 : -1) * (0.25 + i * 0.11);
      const p = panner(pan, padFilter), env = envelope(t + i * 0.09, attack, 0.06, hold, fall, p);
      const end = t + i * 0.09 + attack + hold + fall + 0.1;
      const pair = [-6, 7].map((cents) => {
        const o = ctx.createOscillator();
        o.setPeriodicWave(softWave);
        // Every other note an octave up: the pad opens out instead of muddying the bass.
        o.frequency.value = hzOf(midiOf(degree, i % 2 ? 1 : 0));
        o.detune.value = cents + (rand() - 0.5) * 3;
        o.connect(env);
        o.start(t); o.stop(end);
        return o;
      });
      release(pair[0], [...pair, env, p]);
    });
    // The bass: a sine under the chord, never below what small speakers lose altogether.
    let bass = hzOf(midiOf(notes[0], -1));
    if (bass < 41) bass *= 2;
    low(t, { from: bass, level: 0.045, attack, hold, decay: fall * 0.7 });
    low(t, { from: bass * 2, level: 0.028, attack: attack * 1.2, hold, decay: fall * 0.6, out: padOut });
  }

  /** A motif changes a little every time it returns: moved, turned over, shortened or grown. */
  function develop() {
    const kind = Math.floor(rand() * 6);
    const tones = CHORDS[chord];
    if (kind === 0) motif = motif.map((d) => d + (rand() < 0.5 ? -1 : 1));
    else if (kind === 1) motif = motif.map((d) => motif[0] * 2 - d);
    else if (kind === 2 && motif.length > 2) motif.splice(Math.floor(rand() * motif.length), 1);
    else if (kind <= 3 && motif.length < 5) motif.push(motif.at(-1) + (rand() < 0.5 ? -2 : 2));
    else if (kind === 4) motif.reverse();
    motif[0] = tones[1 + Math.floor(rand() * (tones.length - 1))] % 7 + (rand() < 0.3 ? 7 : 0);
    motif = motif.map((d) => (d < -3 ? d + 7 : d > 13 ? d - 7 : d));
    log.motifs++;
  }

  function bellPhrase(t) {
    develop();
    const spb = 60 / params.bpm;
    let at = t + rand() * spb;
    const sad = part === 'memory';
    motif.forEach((d, i) => {
      const soft = part === 'myths' ? 0.08 : 0.12;
      tone(at, midiOf(d, params.high - 1), {
        level: soft * (1 - i * 0.09), pan: (rand() - 0.5) * 1.3, decay: sad ? 3 : 2,
        ratio: sad ? 2 : part === 'regions' ? 4 : 3.5, index: sad ? 0.35 : 0.65,
      });
      if (sad && i === 0) tone(at + 0.03, midiOf(d, params.high - 1) + 0.09, { level: 0.03, pan: 0.4, decay: 3, ratio: 2, index: 0.2 });
      at += spb * (rand() < 0.3 ? 1 : 0.5) * (sad ? 1.5 : 1);
    });
  }

  function heartbeat(t) {
    if (params.beat <= 0.02) return;
    const level = 0.065 * params.beat;
    low(t, { from: 78, to: 44, level, attack: 0.014, decay: 0.28 });
    low(t + 0.26, { from: 66, to: 40, level: level * 0.6, attack: 0.014, decay: 0.24 });
  }

  /** Write the music up to the given time. */
  function advance(until) {
    if (!running) return;
    for (let n = 0; nextChord < until && n < 200; n++) {
      const options = NEXT[chord];
      playChord(nextChord, part === 'end' ? 'Home' : options[Math.floor(rand() * options.length)] ?? 'Dm9', params.len);
      nextChord += params.len;
    }
    for (let n = 0; nextBeat < until && n < 400; n++) {
      const spb = 60 / params.bpm;
      heartbeat(nextBeat);
      // A motif now and then; most bars are left to the room.
      if (stepCount % 4 === 1 && rand() < params.bells) bellPhrase(nextBeat);
      stepCount++;
      nextBeat += spb;
    }
    for (let n = 0; nextStep < until && n < 1600; n++) {
      const spb = 60 / params.bpm;
      if (params.arp) {
        const tones = CHORDS[chord];
        const i = steps++;
        // A running figure with holes in it, so it never turns into a buzz.
        if (i % 7 !== 3 && i % 11 !== 5) {
          const degree = tones[1 + ((i * 3) % (tones.length - 1))];
          tone(nextStep, midiOf(degree, 1 + (i % 8 > 3 ? 1 : 0)), {
            level: 0.1 * (i % params.arp ? 0.65 : 1), pan: Math.sin(i * 0.7) * 0.7, decay: 0.22, ratio: 2, index: 0.4, type: 'triangle', out: fxOut,
          });
        }
        nextStep += spb / params.arp;
      } else nextStep += spb / 2;
    }
  }

  // ---- What the visitor does ----
  const api = {
    ctx,
    log,
    get voices() { return voices.filter((v) => v.end > ctx.currentTime).length; },
    get part() { return part; },
    get chord() { return chord; },
    get params() { return params; },
    /** What the two continuous sounds are set to right now (tests). */
    get levels() { return { charge: chargeOut.gain.value, wind: rush.gain.value }; },

    /** Begin (or begin again): the opening gesture, then the music. */
    start(t, { opening = true } = {}) {
      if (!running) {
        running = true;
        if (!always.started) {
          for (const node of always) node.start(t);
          always.started = true;
        }
      }
      api.fade(true, t);
      apply(t, 0.05);
      if (opening) {
        // A deep swell rises out of nothing, a shimmer climbs over it and the first notes fall.
        low(t, { from: hzOf(midiOf(0, -1)) * 0.5, to: hzOf(midiOf(0, -1)), level: 0.15, attack: 1.1, hold: 0.4, decay: 3.6 });
        low(t, { from: hzOf(midiOf(4, -1)), level: 0.07, attack: 1.4, hold: 0.2, decay: 3, type: 'triangle' });
        low(t + 0.04, { from: 120, to: 38, level: 0.2, attack: 0.02, decay: 1.2 });
        hiss(t, { from: 220, to: 6500, q: 1.6, level: 0.16, attack: 1.7, decay: 1.6 });
        for (let i = 0; i < 18; i++) {
          tone(t + 0.12 + i * 0.085 - i * i * 0.0012, midiOf(PENTA[i % 5] + 7 * Math.floor(i / 5), 1), {
            level: 0.035 + i * 0.0022, pan: Math.sin(i * 1.9) * 0.85, attack: 0.04, decay: 1.4, ratio: 2, index: 0.3, important: true,
          });
        }
        [[1.15, 7, -0.5], [1.55, 11, 0.45], [2.05, 15, -0.1], [2.75, 16, 0.3]].forEach(([at, d, pan]) =>
          tone(t + at, midiOf(d, 2), { level: 0.13, pan, decay: 3.2, ratio: 3.5, index: 0.8, important: true }));
      }
      // Switched off and on again quickly: the chord still sounds, another would only pile on it.
      if (nextChord > t + 0.5) {
        nextBeat = Math.max(nextBeat, t + 0.6);
        nextStep = Math.max(nextStep, t + 0.8);
        return;
      }
      playChord(t, part === 'end' ? 'Home' : 'Dm9', params.len, opening ? 0.9 : 1.6);
      nextChord = t + params.len;
      nextBeat = t + (opening ? 2.6 : 0.6);
      nextStep = t + (opening ? 3 : 0.8);
      stepCount = opening ? 2 : 0;
    },
    stop() { running = false; },
    fade(on, t) {
      fader.gain.cancelScheduledValues(t);
      fader.gain.setTargetAtTime(on ? 1 : 0, t, on ? 0.02 : 0.15);
    },
    setVolume(v, t = ctx.currentTime) { master.gain.setTargetAtTime(clamp(v, 0, 1), t, 0.05); },
    advance,

    /** Another part of the journey: its colour and density fade in, and a chord leads there. */
    section(name, t) {
      if (!PARTS[name] || name === part) return;
      part = name;
      apply(t);
      if (!running) return;
      // A new chord soon, but never on top of one that has just begun.
      if (name === 'end' || nextChord - t > 2.5) nextChord = t + (name === 'end' ? 0.3 : 1.2);
      nextStep = Math.max(t + 0.3, Math.min(nextStep, t + 0.5));
      nextBeat = Math.min(nextBeat, t + 60 / params.bpm);
    },
    setBand(t, mode, quiet) { band = mode; if (part === 'waves' || part === 'night') { apply(t); if (!quiet) tone(t, midiOf(Object.keys(BANDS).indexOf(mode) * 2, 2), { level: 0.08, decay: 2.5 }); } },
    setStage(t, name) { stage = name; if (part === 'night') { apply(t); nextChord = Math.min(nextChord, t + 1.5); } },

    neuron(t, { height, pan, region = -1, level = 0.1, short = false }) {
      const v = TIMBRES[region] ?? PLAIN;
      // Height from the brain stem to the crown becomes pitch: three octaves of the mode.
      const i = Math.round(clamp((height + 1.2) / 2.6, 0, 1) * 14);
      const degree = PENTA[i % 5] + 7 * Math.floor(i / 5);
      return tone(t, midiOf(degree, 1), { level, pan, type: v.type, ratio: v.ratio, index: v.index, decay: short ? v.decay * 0.5 : v.decay });
    },
    /** A signal wave: notes follow its real steps. `hits` are {at, height, pan, region}, sorted by time. */
    wave(t, hits) {
      const slot = 0.11;
      let last = -1, played = 0;
      for (const hit of hits) {
        if (hit.at - last < slot) continue;
        last = hit.at;
        api.neuron(t + hit.at, { height: hit.height, pan: hit.pan, region: hit.region, level: 0.09 * 0.96 ** played, short: true });
        if (++played >= 16) break;
      }
    },
    /** Each of the twenty structures has a tone of its own. */
    region(t, i, pan = 0) {
      tone(t, midiOf(i, 1), { level: 0.14, pan, decay: 2.2, ratio: 2, index: 0.8, important: true });
      tone(t + 0.14, midiOf(i + 4, 1), { level: 0.07, pan: -pan * 0.5, decay: 2.4, ratio: 3.5, index: 0.4 });
    },
    /** Vesicles emptying: small wet drops. */
    vesicles(t, n, pan = 0) {
      for (let i = 0; i < Math.min(n, 10); i++) {
        const at = t + 0.34 + i * 0.035 + rand() * 0.05;
        tone(at, midiOf(PENTA[i % 5] + 7, 2), { level: 0.028, pan: pan + (rand() - 0.5) * 0.6, decay: 0.16, ratio: 0.5, index: 1.8 });
      }
      if (n) hiss(t + 0.34, { from: 1800, to: 500, level: 0.045, decay: 0.35, pan });
    },
    fire(t, pan = 0) {
      low(t, { from: 130, to: 52, level: 0.2, decay: 0.5 });
      hiss(t, { from: 800, to: 3800, level: 0.05, attack: 0.012, decay: 0.3, pan });
      [0, 4, 9].forEach((d, i) => tone(t + i * 0.035, midiOf(d, 2), { level: 0.075, pan: pan + (i - 1) * 0.35, decay: 1.2, ratio: 2, index: 1 }));
    },
    /** Each messenger has its sound; GABA quiets everything down. */
    chem(t, id, index = 0) {
      const was = calm;
      calm = id === 'gaba' ? 1 : 0;
      if (calm !== was) apply(t, calm ? 0.5 : 1.5);
      if (calm) {
        [11, 9, 7, 4].forEach((d, i) => tone(t + i * 0.28, midiOf(d, 1), { level: 0.085, attack: 0.12, pan: (i - 1.5) * 0.3, decay: 2.6, ratio: 1, index: 0.2, important: true }));
        low(t, { from: 98, to: 73, level: 0.14, attack: 0.6, decay: 2.4 });
        return;
      }
      [0, 2, 4].forEach((d, i) => tone(t + i * (0.05 + index * 0.012), midiOf(d + index * 2, 2), { level: 0.08, pan: (i - 1) * 0.5, decay: 0.9 + index * 0.2, ratio: 1 + index * 0.5, index: 0.9 }));
    },
    plant(t, n, pan = 0) {
      const d = PENTA[n % 5] + 7 * (Math.floor(n / 5) % 2);
      tone(t, midiOf(d, 2), { level: 0.12, pan, decay: 0.5, ratio: 2, index: 0.5, type: 'triangle' });
      tone(t + 0.12, midiOf(d + 4, 2), { level: 0.07, pan: -pan, decay: 0.7, ratio: 3, index: 0.3 });
      hiss(t, { from: 500, to: 2200, level: 0.025, decay: 0.3, pan });
    },
    /** A memory: its own three-note tune. */
    memory(t, i, pan = 0) {
      [i % 7, (i * 3) % 7 + 2, (i * 5) % 7 + 4].forEach((d, k) => {
        tone(t + k * 0.32, midiOf(d, 2), { level: 0.1 - k * 0.015, pan: pan + (k - 1) * 0.2, decay: 2.8, ratio: 2, index: 0.3, important: true });
      });
    },
    link(t, i, pan = 0) { tone(t, midiOf((i * 2) % 9 + 2, 2), { level: 0.07, pan, decay: 1.8, ratio: 2, index: 0.3 }); },
    /** A myth comes apart: a breath falls and splinters scatter. */
    myth(t, pan = 0) {
      hiss(t, { from: 5200, to: 260, q: 1.8, level: 0.15, attack: 0.03, decay: 1.5, pan });
      for (let i = 0; i < 14; i++) {
        tone(t + rand() * 0.9 + i * 0.03, midiOf(PENTA[Math.floor(rand() * 5)] + 7 * Math.floor(rand() * 2), 2), {
          level: 0.035, pan: (rand() - 0.5) * 1.8, decay: 0.5 + rand(), ratio: 3.5, index: 0.5,
        });
      }
    },
    era(t, i, quiet) {
      era = i;
      if (part === 'map') apply(t);
      if (!quiet) tone(t, midiOf(i, 1), { level: 0.11, decay: 1.6, pan: i / 8 - 1, ratio: 2, important: true });
    },
    /** The signal of a journey reaches its next place. */
    journey(t, step, pan = 0, height = 0) {
      low(t, { from: 90, to: 55, level: 0.1, decay: 0.3 });
      tone(t, midiOf(step * 2 + 4, 1), { level: 0.12, pan, decay: 1.1, ratio: 2, index: 0.9, important: true });
      tone(t + 0.16, midiOf(step * 2 + 8 + Math.round(height), 1), { level: 0.07, pan: pan * 0.6, decay: 1, ratio: 3.5, index: 0.4 });
    },

    /** Holding: the brain charges, the sound rises with it. level 0..1. */
    charge(t, level) {
      chargeOut.gain.setTargetAtTime(level > 0 ? 0.02 + level * 0.11 : 0, t, level > 0 ? 0.08 : 0.12);
      chargeFilter.frequency.setTargetAtTime(160 + level * level * 2200, t, 0.1);
      chargeOscs.forEach((o, i) => o.frequency.setTargetAtTime(hzOf(TONIC + [0, 7, 12][i]) * (1 + level), t, 0.15));
    },
    /** Silence the two continuous sounds at once (the page is left or the sound switched off). */
    hush(t) {
      for (const g of [chargeOut.gain, rush.gain]) {
        g.cancelScheduledValues(t);
        g.setTargetAtTime(0, t, 0.05);
      }
    },

    /** The storm breaks. */
    storm(t, strength, pan = 0) {
      api.charge(t, 0);
      low(t, { from: 150, to: 30, level: 0.24 + strength * 0.2, attack: 0.012, decay: 1.4 + strength });
      hiss(t, { from: 6000, to: 180, q: 0.8, level: 0.1 + strength * 0.14, attack: 0.02, decay: 1.4 + strength * 1.6, pan });
      const n = Math.round(8 + strength * 18);
      for (let i = 0; i < n; i++) {
        tone(t + i * 0.055 + rand() * 0.03, midiOf(PENTA[i % 5] + 7 * (Math.floor(i / 5) % 3), 1), {
          level: 0.06 * (1 - i / n * 0.5), pan: (rand() - 0.5) * 1.8, decay: 1 + strength * 2, ratio: i % 2 ? 2 : 3.5, index: 0.7, important: true,
        });
      }
      CHORDS.Home.slice(1).forEach((d, i) => tone(t + 1.1 + i * 0.07, midiOf(d, 1), { level: 0.045 * (0.4 + strength), attack: 0.5, decay: 3.4, pan: (i - 2) * 0.35, ratio: 2, index: 0.25, important: true }));
    },

    /** Riding a signal: wind that follows the speed. speed 0 stops it. */
    rush(t, speed) {
      rush.gain.setTargetAtTime(speed > 0 ? 0.045 + Math.min(speed, 2.5) * 0.04 : 0, t, speed > 0 ? 0.25 : 0.12);
      rushFilter.frequency.setTargetAtTime(220 + speed * 620, t, 0.3);
    },
    pass(t, i, pan = 0) {
      hiss(t, { from: 2600, to: 320, level: 0.12, attack: 0.09, decay: 0.55, pan });
      [0, 4].forEach((d, k) => tone(t + k * 0.06, midiOf(d + i * 2, 2), { level: 0.1, pan: (k ? 1 : -1) * 0.5, decay: 1.6, ratio: 2, index: 0.6, important: true }));
      low(t, { from: 100, to: 48, level: 0.18, decay: 0.45 });
    },
    /** A fragment of the night is found: each one a step higher, the last one opens wide. */
    found(t, n) {
      CHORDS.Home.forEach((d, i) => tone(t + i * 0.13, midiOf(d + n, 1), { level: 0.085 - i * 0.006, attack: 0.02, decay: 2.8, pan: (i - 2.5) * 0.32, ratio: 2, index: 0.35, important: true }));
      hiss(t, { from: 700, to: 6800, q: 1.4, level: 0.055, attack: 0.7, decay: 1.1 });
      tone(t + 1.9, midiOf(n + 7, 2), { level: 0.1, decay: 3.2, ratio: 3.5, index: 0.5, important: true });
      low(t, { from: 75, to: 73, level: n === 7 ? 0.24 : 0.14, attack: 0.3, decay: 2.2 });
    },
    /** The opening film: each of its pictures has its own breath of sound. */
    cue(t, i) {
      const bell = (d, at, o) => tone(t + at, midiOf(d, o.octave ?? 1), { decay: 3, ratio: 2, index: 0.3, important: true, ...o });
      if (i === 0) { // the night sea
        hiss(t, { from: 160, to: 900, q: 0.5, level: 0.11, attack: 1.4, decay: 2.6, pan: -0.4 });
        hiss(t + 1.6, { from: 700, to: 190, q: 0.5, level: 0.08, attack: 0.9, decay: 2.2, pan: 0.4 });
        bell(0, 0.4, { level: 0.07, attack: 0.3, decay: 4 });
      } else if (i === 1) { // the light goes round
        [4, 7, 11].forEach((d, k) => bell(d, k * 0.5, { level: 0.08 - k * 0.012, pan: k - 1, attack: 0.05 }));
        hiss(t + 0.2, { from: 900, to: 3200, q: 2, level: 0.035, attack: 0.8, decay: 1.2, pan: 0.7 });
      } else if (i === 2) { // the warm window
        CHORDS.Home.slice(0, 4).forEach((d, k) => bell(d, k * 0.09, { level: 0.06, attack: 0.4, pan: (k - 1.5) * 0.4 }));
      } else if (i === 3) { // she sleeps
        [9, 7, 11].forEach((d, k) => bell(d, 0.3 + k * 0.7, { octave: 2, level: 0.055, pan: (k - 1) * 0.3, attack: 0.08 }));
        low(t, { from: 55, to: 50, level: 0.12, attack: 1, decay: 2 });
      } else if (i === 4) { // into the eye
        hiss(t, { from: 300, to: 4200, q: 3, level: 0.07, attack: 1.8, decay: 0.8 });
        for (let k = 0; k < 9; k++) bell(k * 2, k * 0.22, { level: 0.04, pan: Math.sin(k * 1.4), decay: 1.2 });
      } else api.arrive(t);
    },
    arrive(t) {
      CHORDS.Home.forEach((d, i) => tone(t + i * 0.08, midiOf(d, 1), { level: 0.075, attack: 0.05, decay: 3.2, pan: (i - 2.5) * 0.3, ratio: 2, index: 0.4, important: true }));
      low(t, { from: 110, to: 38, level: 0.26, decay: 1.6 });
      hiss(t, { from: 500, to: 7000, level: 0.07, attack: 0.3, decay: 1.4 });
    },
  };
  apply(0, 0.001);
  return api;
}
