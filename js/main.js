// Wires the page together and runs the single animation loop.
import { state, on, emit, storm as stormState } from './state.js';
import { CAMERA } from './config.js';
import { REGIONS, SOUND } from './content.js';
import { STRUCTURES } from './data/atlas.js';
import { GROW_FACTS } from './data/facts.js';
import { fillCites, fillSources, real } from './cite.js';
import { atlasState } from './state.js';
import { sim, initSynapse } from './synapse.js';
import { initAtlas } from './atlas.js';
import { initJourneys } from './journeys.js';
import { initChem } from './chem.js';
import { initNight } from './night.js';
import { initMyths } from './myths.js';
import { initTimeline } from './timeline.js';
import { initMemory } from './memory-web.js';
import { initGrow } from './grow.js';
import { initWaves } from './waves.js';
import { audio } from './audio.js';
import { createCursorWeb } from './cursor-web.js';
import { initStorm } from './storm.js';
import { initPlay } from './play.js';
import { initRide } from './ride.js';
import { initFilm } from './film.js';
import { initMystery } from './mystery.js';
import { initEnding } from './ending.js';
import { initMore } from './more.js';
import { initMind } from './mind.js';
import { initKino } from './kino.js';
import { kinoScenes } from './kino-scenes.js';
import { clamp } from './util.js';

const $ = (s) => document.querySelector(s);
const sections = [...document.querySelectorAll('[data-scene]')];
const railLinks = [...document.querySelectorAll('.rail a')];
const hero = $('#brain'), atlasSection = $('#regions'), journeySection = $('#journeys');
fillCites();
fillSources($('#source-list'));
$('#grow-facts').append(...GROW_FACTS.map((f) => real(f.t, f.s, f.name)));

// The 3D part is optional: without it the text and 2D parts still work.
let scene = null, three = null, lost = null, road = null;
function noWebGL(error) {
  state.webgl = false;
  scene = null;
  document.body.classList.add('no-webgl');
  $('#no-webgl').hidden = false;
  $('.all-steps').open = true;
  if (error) console.warn('WebGL unavailable:', error.message);
}
$('#no-webgl-close').addEventListener('click', () => { $('#no-webgl').hidden = true; });
$('#no-webgl-reload').addEventListener('click', () => location.reload());
try {
  three = {
    ...await import('./scene.js'),
    ...await import('./brain.js'),
  };
  road = { ...await import('./ride3d.js'), ...await import('./ride-path.js'), ...await import('./film3d.js') };
  scene = three.createScene($('#scene'));
  // The browser may take the graphics context away (a phone does so to background tabs) and give it back.
  $('#scene').addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (!scene) return;
    lost = scene;
    cinema?.skip();
    kino?.stop();
    ride?.leave();
    storm?.cancel();
    play?.toggle(false);
    if (state.explore) setExplore(false);
    setHover(-1);
    threads.leave();
    $('#no-webgl-text').textContent = '3D možgani so se ustavili, ker je brskalnik sprostil grafiko. Če se ne vrnejo, stran naloži znova.';
    $('#no-webgl-reload').hidden = false;
    noWebGL();
  });
  $('#scene').addEventListener('webglcontextrestored', () => {
    if (!lost) return;
    scene = lost;
    lost = null;
    state.webgl = true;
    document.body.classList.remove('no-webgl');
    $('#no-webgl').hidden = true;
  });
} catch (error) {
  noWebGL(error);
}

const synapse = initSynapse($('#synapse'));
const atlas = initAtlas(atlasSection, { onSelect: (i) => { if (three) three.focusStructure(i); if (three && i < 0) three.view.region = -1; } });
const journeys = initJourneys(journeySection);
const chem = initChem($('#chem'));
const night = initNight($('#night'));
const myths = initMyths($('#myths'));
const timeline = initTimeline($('#map'));
// One of the five stories lights its old region of the living network, with its own motion.
on('story', (i) => { if (three) three.view.region = i; });
on('fire-from', (i) => fireFrom(i));
on('look', (side) => three?.lookFrom(side));
const memory = initMemory($('#memory'));
const grow = initGrow($('#grow'));
const waves = initWaves($('#waves'));

// ---- Sound ----
const soundButton = $('#sound');
const volume = $('#volume');
volume.value = Math.round(audio.volume * 100);
volume.setAttribute('aria-label', SOUND.volume);
volume.title = SOUND.volume;
soundButton.addEventListener('click', () => audio.toggle());
volume.addEventListener('input', () => { audio.volume = volume.value / 100; });
audio.changed((playing) => {
  soundButton.setAttribute('aria-pressed', String(playing));
  soundButton.querySelector('span').textContent = playing ? SOUND.on : SOUND.off;
  volume.hidden = !playing;
});

// Sounds come from the side their cause is seen on.
let pointerAt = 0;
window.addEventListener('pointerdown', (e) => { pointerAt = e.clientX / window.innerWidth * 2 - 1; }, { passive: true, capture: true });
window.addEventListener('keydown', () => { pointerAt = 0; }, { capture: true });
const spotOf = {};
const side = (p) => scene.project(p[0], p[1], p[2], spotOf).x / window.innerWidth * 2 - 1;
audio.world.neuron = (i) => {
  if (!scene) return { height: 0, pan: 0, region: -1 };
  const n = three.graph.nodes[i];
  return { height: n.y, pan: clamp(side([n.x, n.y, n.z]), -1, 1), region: n.region };
};
audio.world.structure = (i) => (scene ? clamp(side(scene.atlas.anchors[i]), -1, 1) : 0);
audio.world.x = (at) => (at && scene ? clamp(side(at), -1, 1) : pointerAt);

// ---- The three things to play with (they need the 3D brain) ----
const heroActions = $('#brain .actions');
const storm = initStorm({ hero, actions: heroActions, status: $('#signal-status'), scene: () => scene, three });
heroActions.append($('#more'));
const play = initPlay({
  hero, actions: $('#more-list .play-slot'), scene: () => scene, three, audio,
  onChange: (on) => { storm.cancel(); setHover(-1); threads.leave(); if (on) more?.close(false); },
  // Its button lives in the menu: the keyboard comes back to the menu's button.
  focusBack: () => $('#more'),
});
let resumeJourney = false;
const ride = initRide({
  scene: () => scene, build: (made) => road.buildRide(made), audio,
  onLeave: () => { if (resumeJourney) journeys.play(true); resumeJourney = false; },
});
function rideAlong(make, trigger) {
  if (!scene) return;
  resumeJourney = journeys.playing;
  if (resumeJourney) journeys.play(false);
  storm.cancel();
  setHover(-1);
  threads.leave();
  ride.start(make(), trigger);
}
on('ride-cable', ({ k, colour, from }) => rideAlong(() => road.cableRoad(k, colour), from));
on('ride-journey', ({ j, from }) => rideAlong(() => road.journeyRoad(j), from));

// ---- The calmer first screen, the diary and the hidden ending ----
const more = initMore();
const ending = initEnding();
const mystery = initMystery({ openEnding: (from) => ending.open(from) });
$('#find').addEventListener('click', () => mystery.open({ intro: true, trigger: $('#find') }));
// While one of the windows is open the page behind it rests.
let windowOpen = false;
on('diary', (open) => { windowOpen = open; if (open) { storm.cancel(); threads.leave(); setHover(-1); } });
on('ending', (open) => { windowOpen = open; if (open) { storm.cancel(); threads.leave(); setHover(-1); } });

// ---- The visitor's own brain ----
const mind = initMind($('#mind'));
on('lab', (open) => { windowOpen = open; if (open) { storm.cancel(); threads.leave(); setHover(-1); } });
$('#go-mind').addEventListener('click', () => {
  $('#mind').scrollIntoView();
  $('#mind-start-odziv').focus({ preventScroll: true });
});

// ---- Kino: the page shows itself ----
const show = kinoScenes({
  three: () => (three && scene ? three : null), road: () => road, ride: () => ride,
  synapse, memory, grow, night, timeline, journeys,
});
const kino = initKino({
  audio, scrolled: () => readScroll(), ...show,
  ready: () => !!scene && !state.ride && !state.film && !windowOpen,
});
$('#go-kino').addEventListener('click', () => {
  storm.cancel();
  setStations(false);
  setHover(-1);
  threads.leave();
  if (state.play) play.toggle(false);
  if (state.explore) setExplore(false);
  window.scrollTo({ top: 0, behavior: 'instant' });
  readScroll();
  kino.start();
});

// ---- The opening film ----
const cinema = initFilm({
  scene: () => scene, audio, make: (view) => road.createFilm(view.borrow()),
  onStart: () => { storm.cancel(); setStations(false); setHover(-1); threads.leave(); more.close(false); if (state.explore) setExplore(false); },
  onEnd: ({ intro: at, arrived }) => {
    intro = at;
    if (scene) { scene.brain.uniforms.uIntro.value = at; if (arrived || at > 0.6) scene.settle(); }
    readScroll();
  },
});

// ---- Signals ----
const status = $('#signal-status');
const tip = $('#tip');
on('wave', ({ reached }) => { status.textContent = `Signal teče. Dosegel bo ${reached} nevronov.`; });
for (const button of document.querySelectorAll('[data-fire]')) {
  button.addEventListener('click', () => { if (scene) three.fireWave(three.randomNeuron()); });
}
// From a structure of the atlas: the wave starts at the neuron nearest to it.
function fireFrom(i) {
  if (!scene) return;
  const [x, y, z] = scene.atlas.anchors[i];
  let best = 0, near = Infinity;
  three.graph.nodes.forEach((n, k) => {
    const d = (n.x - x) ** 2 + (n.y - y) ** 2 + (n.z - z) ** 2;
    if (d < near) { near = d; best = k; }
  });
  three.fireWave(best);
}

// ---- Turning, zooming and picking the brain ----
const threads = createCursorWeb($('#cursor-web'));
const pointers = new Map();
let moved = 0, pinch = 0;
let hoverAt = null; // picked once per frame, however many times the mouse moved

function placeTip(text, x, y) {
  tip.hidden = false;
  tip.textContent = text;
  tip.style.transform = `translate(${Math.min(x + 16, window.innerWidth - tip.offsetWidth - 8)}px, ${y + 14}px)`;
}
function setHover(i, x, y) {
  if (i < 0) { hoverAt = null; atlasState.hover = -1; }
  if (!scene) return;
  // In the atlas the pointer finds structures, elsewhere neurons.
  const inAtlas = i >= 0 && state.section === 'atlas';
  if (inAtlas) i = scene.pickStructure(x, y);
  atlasState.hover = inAtlas ? i : -1;
  scene.brain.uniforms.uHover.value = inAtlas ? -1 : i;
  document.body.classList.toggle('on-neuron', i >= 0);
  tip.hidden = i < 0;
  if (i < 0) return;
  if (inAtlas) return placeTip(STRUCTURES[i].full, x, y);
  const n = three.graph.nodes[i];
  const where = n.region >= 0 ? `Nevron v območju ${REGIONS[n.region].of}` : 'Nevron';
  placeTip(`${where}, povezav: ${n.links.length}`, x, y);
}

const isControl = (target) => target.closest('button, a, input, label, summary, .panel, .more-panel, .atlas-panel, .journeys .column');

for (const surface of [hero, atlasSection]) {
  surface.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || isControl(e.target) || state.play) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    moved = 0; pinch = 0;
  });
  surface.addEventListener('pointermove', (e) => {
    if (!scene) return;
    // Charging or playing, a moving hand neither turns nor tickles the brain.
    if (storm.charging || state.play) { threads.leave(); return; }
    // A release we never heard about (outside the window, over a dialog) ends the drag here.
    if (e.pointerType === 'mouse' && e.buttons === 0) pointers.delete(e.pointerId);
    const p = pointers.get(e.pointerId);
    if (e.pointerType === 'mouse') {
      if (isControl(e.target)) threads.leave();
      else threads.move(e.clientX, e.clientY);
    }
    if (!p) {
      if (e.pointerType !== 'mouse') return;
      if (isControl(e.target)) setHover(-1);
      else hoverAt = { x: e.clientX, y: e.clientY };
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    moved += Math.abs(dx) + Math.abs(dy);
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) three.orbit(0, 0, pinch / d);
      pinch = d;
    } else if (moved > 6) {
      const vertical = p.type !== 'touch' || state.explore; // a vertical swipe scrolls the page
      three.orbit(-dx * 0.008, vertical ? dy * 0.006 : 0);
      setHover(-1);
    }
  });
  surface.addEventListener('pointerleave', () => { setHover(-1); threads.leave(); });
}

// The button can be released anywhere, so the end of a drag is heard on the window.
window.addEventListener('pointerup', (e) => {
  if (!pointers.delete(e.pointerId) || moved > 8 || !scene || storm.charging || storm.took(e.pointerId)) return;
  if (!(hero.contains(e.target) || atlasSection.contains(e.target)) || isControl(e.target)) return;
  if (atlasSection.contains(e.target)) {
    const s = scene.pickStructure(e.clientX, e.clientY, e.pointerType === 'mouse' ? 26 : 34);
    if (s >= 0) { atlas.select(s); threads.ripple(e.clientX, e.clientY); return; }
  }
  const i = scene.pick(e.clientX, e.clientY, e.pointerType === 'mouse' ? 18 : 28);
  if (i >= 0) { three.fireWave(i); threads.ripple(e.clientX, e.clientY); }
});
window.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));

for (const button of document.querySelectorAll('[data-orbit]')) {
  button.addEventListener('click', () => {
    const [yaw, pitch, zoom] = button.dataset.orbit.split(',').map(Number);
    three?.orbit(yaw, pitch, zoom);
  });
}

// ---- Explore mode: only here does the wheel zoom ----
const exploreButton = $('#explore');
function setExplore(value) {
  if (value === state.explore || (value && !scene)) return;
  state.explore = value;
  if (value) window.scrollTo({ top: 0, behavior: 'instant' });
  document.body.classList.toggle('exploring', value);
  $('#explore-bar').hidden = !value;
  if (value) $('#explore-close').focus();
  else {
    three.view.dist = CAMERA.home.dist;
    $('#more').focus({ preventScroll: true });
  }
}
exploreButton.addEventListener('click', () => setExplore(true));
$('#explore-close').addEventListener('click', () => setExplore(false));
window.addEventListener('wheel', (e) => {
  // While the brain is played or a cable is ridden, the page stays where it is.
  if (state.play || state.ride) return e.preventDefault();
  if (!state.explore) return;
  e.preventDefault();
  three.orbit(0, 0, Math.exp(clamp(e.deltaY, -120, 120) * 0.0016));
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (state.film || state.kino || e.defaultPrevented || document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') {
    if (more.open) return more.close(true);
    if ($('#rail').matches('.open')) { setStations(false); return; }
    if (state.ride) return ride.leave();
    if (state.play) return play.toggle(false);
    if (storm.charging) return storm.cancel();
    if (state.explore) setExplore(false);
    else if (atlas.current >= 0) atlas.close(true);
    else if (memory.selected >= 0) memory.choose(-1);
    return;
  }
  if (!state.explore || !three) return;
  const moves = { ArrowLeft: [-0.2, 0, 1], ArrowRight: [0.2, 0, 1], ArrowUp: [0, 0.15, 1], ArrowDown: [0, -0.15, 1], '+': [0, 0, 0.88], '-': [0, 0, 1.14] };
  if (moves[e.key]) { e.preventDefault(); three.orbit(...moves[e.key]); }
});

// ---- Stations menu (small screens) ----
const stations = $('#stations');
function setStations(open) {
  $('#rail').classList.toggle('open', open);
  stations.setAttribute('aria-expanded', String(open));
}
stations.addEventListener('click', () => setStations(!$('#rail').matches('.open')));
for (const a of railLinks) a.addEventListener('click', () => setStations(false));

// ---- Which scene is in view ----
let lastActive = null, lastPlace = 'brain';
function readScroll() {
  const middle = window.innerHeight / 2;
  let active = sections[0];
  for (const s of sections) if (s.getBoundingClientRect().top <= middle) active = s;
  state.section = active.dataset.scene;
  if (active.id !== lastPlace) { lastPlace = active.id; emit('place', active.id); }
  document.body.classList.toggle('flat-ground', state.section === 'off');
  for (const a of railLinks) {
    if (a.hash === `#${active.id}`) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  }
  // Close the card only when the visitor leaves the atlas, not while approaching it.
  if (lastActive === atlasSection && active !== atlasSection && atlas.current >= 0 && !state.kino) atlas.select(-1);
  lastActive = active;
  if (active !== hero && active !== atlasSection) setHover(-1);
  if (active !== hero && active !== atlasSection) threads.leave();
  const syn = $('#synapse').getBoundingClientRect();
  // Cables are not drawn under the atlas panels (on a wide screen they stand left and right).
  if (three) three.view.free = state.section === 'atlas' && !state.kino && window.innerWidth > 860 ? [$('.atlas-panel').getBoundingClientRect().right, $('#card').hidden ? window.innerWidth : $('#card').getBoundingClientRect().left] : null;
  if (three) three.view.chem = $('#chem').getBoundingClientRect().top < window.innerHeight * 0.5;
  if (three) three.view.synapseProgress = clamp(-syn.top / Math.max(1, syn.height - window.innerHeight), 0, 1);
}
window.addEventListener('scroll', readScroll, { passive: true });
window.addEventListener('resize', readScroll);
readScroll();

// ---- One loop for everything ----
let previous = performance.now();
let intro = state.reduced ? 1 : 0;
let ambient = 2;
// A part that throws is reported once and must not stop the others.
const failed = new Set();
function run(name, fn) {
  try { fn(); } catch (error) {
    if (!failed.has(name)) console.error(`${name} failed:`, error);
    failed.add(name);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - previous;
  previous = now;
  if (document.hidden || held) return;
  // A test window covers the page and keeps its own clock: the page behind it rests.
  if (!mind.isOpen) advance(ms);
}
/** One step of the whole page, `ms` after the last one. */
function advance(ms) {
  const real = clamp(ms / 1000, 0, 0.25);
  const dt = Math.min(real, 0.05);
  if (state.film) {
    run('film', () => cinema.frame(real));
    if (scene) { run('scene', () => scene.update(real, sim)); run('quality', () => scene.watchQuality(ms)); }
    return;
  }
  if (state.kino) run('kino', () => kino.frame(real));
  // Inside a cable nothing else is seen, so nothing else is worked out or drawn. The page's own
  // clock stands still too, so that the visitor comes back to exactly the view they left.
  // The hidden ending covers everything and draws itself.
  if (ending.isOpen) { run('ending', () => ending.frame(real)); return; }
  if (state.ride) {
    run('ride', () => ride.frame(real));
    if (scene) { run('scene', () => scene.update(real, sim)); run('quality', () => scene.watchQuality(ms)); }
    return;
  }
  state.time += dt * state.tempo * (state.reduced ? 0.35 : 1);
  run('storm', () => storm.frame(real));

  run('synapse', () => synapse.frame(dt, chem.visible));
  run('chem', () => chem.frame(dt));
  run('night', () => night.frame(real)); // real time: a slow device must not slow the night
  run('myths', () => myths.frame(dt));
  run('map', () => timeline.frame(dt));
  run('journeys', () => journeys.frame(real, state.section === 'journey' || !state.webgl, scene && state.section === 'journey' ? scene.project : null));
  run('memory', () => memory.frame(dt));
  run('grow', () => grow.frame(dt));
  run('waves', () => waves.frame(dt));
  run('mind', () => mind.frame(real));

  if (!scene) return;
  run('brain', () => {
    intro = state.reduced ? 1 : Math.min(1, intro + Math.max(0, ms) / 1000 / CAMERA.introSeconds);
    scene.brain.uniforms.uIntro.value = intro;
    // Every so often a small spontaneous thought.
    ambient -= dt * state.tempo;
    if (ambient < 0 && intro >= 1 && !state.reduced && !state.play) {
      ambient = 1.2 + Math.random() * 1.4;
      if (state.time > quietUntil) three.fireWave(three.randomNeuron(), { maxHops: 6, silent: true });
    }
  });
  run('scene', () => scene.update(real, sim));
  run('hover', () => {
    if (!hoverAt) return;
    setHover(scene.pick(hoverAt.x, hoverAt.y), hoverAt.x, hoverAt.y);
    hoverAt = null;
  });
  run('atlas names', () => { if (state.section === 'atlas') atlas.frame(scene.atlas, scene.project); });
  run('play', () => play.frame(real));
  run('pointer threads', () => threads.frame(real, scene.nearest));
  run('quality', () => scene.watchQuality(ms));
}
// Tests stop the clock and drive a ride or a storm frame by frame.
let held = false;
function film(dt) {
  if (ending.isOpen) return ending.frame(dt);
  if (state.film) cinema.frame(dt);
  else if (state.ride) ride.frame(dt);
  else { storm.frame(dt); state.time += dt; }
  scene.update(dt, sim);
}
// A visitor's own wave stays on screen without spontaneous ones competing.
let quietUntil = 0;
on('wave', () => { quietUntil = state.time + 4; });
requestAnimationFrame(frame);

// The first visit opens with the film; a link to a section goes straight there.
const first = document.documentElement.classList.contains('film-first');
if (!(first && !location.hash && window.scrollY < 40 && cinema.start())) document.documentElement.classList.remove('film-first');
document.documentElement.classList.add('ready');
// Small hook for the automated tests.
window.__mreza = {
  hold(on) { held = on; },
  film,
  mind, kino,
  /** Tests drive the whole page by hand: `seconds` in steps of `dt`. */
  advance(seconds, dt = 0.1) { for (let i = 0; i < Math.round(seconds / dt); i++) advance(dt * 1000); },
  state, atlasState, storm, stormState, play, ride, cinema, mystery, ending, more, sim, audio, memory, grow, atlas, waves, journeys, chem, night, myths, timeline,
  get three() {
    return three && scene ? {
      pose: three.pose, view: three.view, stats: three.stats, weights: three.weights, quality: scene.quality,
      uniforms: scene.brain.uniforms,
      cloudDrawn: () => scene.brain.cloud.geometry.drawRange.count,
      tempest: scene.tempest,
      stormShown: scene.tempest.shown,
      positionOf: (i) => { const n = three.graph.nodes[i]; return [n.x, n.y, n.z]; },
      rideCamera: () => scene.stage?.camera.position.toArray() ?? null,
      rideLook: () => scene.stage ? Array.from(scene.stage.camera.matrixWorld.elements.slice(8, 11)) : null,
      levels: scene.atlas.levels, renders: () => scene.renders, geometries: () => scene.geometries, pickStructure: scene.pickStructure,
      anchors: scene.atlas.anchors, cableDim: scene.atlas.cableDim, cameraAt: () => scene.camera.position.toArray(),
      // Feed the quality control with made-up frame times (tests only).
      tune: (ms, times) => { for (let i = 0; i < times; i++) scene.watchQuality(ms); },
      project: scene.project,
      neuronOnScreen: () => {
        for (let i = 0; i < three.graph.nodes.length; i++) {
          const n = three.graph.nodes[i];
          const p = scene.project(n.x, n.y, n.z);
          const el = document.elementFromPoint(p.x, p.y);
          if (el && el.closest('#brain') && !el.closest('button, a, .panel') && scene.pick(p.x, p.y) >= 0) return p;
        }
        return null;
      },
    } : null;
  },
};
