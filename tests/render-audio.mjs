// Renders the score in the page with an OfflineAudioContext and measures the result.

/**
 * Play a timeline offline. `timeline` is a list of [seconds, method, ...args]; "section" changes
 * the part of the journey, every other method is called on the score at that time.
 */
export const render = (page, seconds, timeline, { keep = false, volume = 0.8 } = {}) => page.evaluate(async ({ seconds, timeline, keep, volume }) => {
  const { createScore } = await import('/js/score.js');
  const { rng } = await import('/js/util.js');
  const rate = 44100;
  const ctx = new OfflineAudioContext(2, rate * seconds, rate);
  const score = createScore(ctx, { rand: rng(5), volume });
  if (timeline[0]?.[1] === 'section' && timeline[0][0] === 0) score.section(timeline[0][2], 0);
  score.start(0);
  for (const [at, method, ...args] of timeline) {
    score.advance(at);
    if (method === 'section') score.section(args[0], at);
    else score[method](at, ...args);
  }
  score.advance(seconds);
  const buffer = await ctx.startRendering();
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
  if (keep) window.__rendered = channels;

  const db = (v) => 10 * Math.log10(v + 1e-12);
  let peak = 0, jump = 0;
  const dc = [0, 0];
  channels.forEach((data, c) => {
    for (let i = 0; i < data.length; i++) {
      peak = Math.max(peak, Math.abs(data[i]));
      if (i) jump = Math.max(jump, Math.abs(data[i] - data[i - 1]));
      dc[c] += data[i];
    }
    dc[c] /= data.length;
  });
  const power = (from, to, c) => {
    let sum = 0;
    const a = Math.floor(from * rate), b = Math.floor(to * rate);
    for (let i = a; i < b; i++) sum += c === undefined ? (channels[0][i] ** 2 + channels[1][i] ** 2) / 2 : channels[c][i] ** 2;
    return sum / (b - a);
  };

  // Spectrum of one window: a plain radix-2 FFT.
  const N = 8192;
  function spectrum(from) {
    const re = new Float64Array(N), im = new Float64Array(N);
    const start = Math.floor(from * rate);
    for (let i = 0; i < N; i++) re[i] = (channels[0][start + i] + channels[1][start + i]) / 2 * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
    for (let i = 1, j = 0; i < N; i++) {
      let bit = N >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j |= bit;
      if (i < j) [re[i], re[j]] = [re[j], re[i]];
    }
    for (let len = 2; len <= N; len *= 2) {
      const wr = Math.cos(-2 * Math.PI / len), wi = Math.sin(-2 * Math.PI / len);
      for (let i = 0; i < N; i += len) {
        for (let k = 0, cr = 1, ci = 0; k < len / 2; k++) {
          const a = i + k, b = a + len / 2;
          const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
          [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
        }
      }
    }
    return Array.from({ length: N / 2 }, (_, i) => re[i] ** 2 + im[i] ** 2);
  }
  /** Over a stretch: where the weight of the spectrum lies, how much one line holds, what is loudest when. */
  function shape(from, to) {
    const total = new Float64Array(N / 2);
    const tops = [];
    for (let t = from; t + N / rate < to; t += 0.5) {
      const s = spectrum(t);
      let best = 0;
      s.forEach((v, i) => { total[i] += v; if (v > s[best]) best = i; });
      tops.push(Math.round(best * rate / N));
    }
    const sum = total.reduce((a, b) => a + b, 0);
    let strongest = 0;
    for (let i = 2; i < total.length - 2; i++) strongest = Math.max(strongest, total[i - 1] + total[i] + total[i + 1]);
    return {
      centroid: total.reduce((a, v, i) => a + v * i, 0) / sum * rate / N,
      line: strongest / sum,
      tops: new Set(tops).size,
      high: total.reduce((a, v, i) => a + (i * rate / N > 3000 ? v : 0), 0) / sum,
    };
  }
  /** Sudden rises of loudness per second: how busy it is. */
  function onsets(from, to) {
    let n = 0, last = 0;
    const step = 0.04;
    for (let t = from; t < to - step; t += step) {
      // Of the difference between neighbouring samples: it follows struck notes, not the drone under them.
      let now = 0;
      for (let i = Math.floor(t * rate) + 1; i < (t + step) * rate; i++) now += (channels[0][i] - channels[0][i - 1]) ** 2;
      now /= step * rate;
      if (now > last * 1.6 && now > 2e-7) n++;
      last = now;
    }
    return n / (to - from);
  }
  return {
    peak, jump, dc, most: score.log.most,
    starts: Math.max(...channels.map((d) => Math.max(...d.subarray(0, 220).map(Math.abs)))),
    loud: db(power(0, seconds)),
    stretch: (window.__stretch = (from, to) => ({ loud: db(power(from, to)), left: db(power(from, to, 0)), right: db(power(from, to, 1)), onsets: onsets(from, to), ...shape(from, to) }), null),
    chords: score.log.chords,
    motifs: score.log.motifs,
  };
}, { seconds, timeline, keep, volume });

export const stretch = (page, from, to) => page.evaluate(([from, to]) => window.__stretch(from, to), [from, to]);

/** The last render kept as a 16-bit stereo WAV, as base64. */
export const wav = (page) => page.evaluate(() => {
  const [left, right] = window.__rendered;
  const bytes = new DataView(new ArrayBuffer(44 + left.length * 4));
  const text = (at, s) => { for (let i = 0; i < s.length; i++) bytes.setUint8(at + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); bytes.setUint32(4, 36 + left.length * 4, true); text(8, 'WAVEfmt ');
  bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 2, true);
  bytes.setUint32(24, 44100, true); bytes.setUint32(28, 176400, true); bytes.setUint16(32, 4, true); bytes.setUint16(34, 16, true);
  text(36, 'data'); bytes.setUint32(40, left.length * 4, true);
  for (let i = 0; i < left.length; i++) {
    bytes.setInt16(44 + i * 4, Math.max(-1, Math.min(1, left[i])) * 32767, true);
    bytes.setInt16(46 + i * 4, Math.max(-1, Math.min(1, right[i])) * 32767, true);
  }
  let binary = '';
  const all = new Uint8Array(bytes.buffer);
  for (let i = 0; i < all.length; i += 32768) binary += String.fromCharCode(...all.subarray(i, i + 32768));
  return btoa(binary);
});
