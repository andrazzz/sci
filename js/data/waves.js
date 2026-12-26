// Five bands and the sleep stages. hz drives the picture, tempo the whole page, sound the hum.
export const WAVES = {
  delta: { name: 'Delta', range: '0,5–4', hz: 2, tempo: 0.42, amp: 1.45, colors: ['#8a6bff', '#4f7dff'], ground: '#0d0830',
    sound: { root: 55, pulse: 2, cutoff: 320 }, when: 'globoko spanje',
    t: 'Počasni, visoki valovi. Če se pri budnem odraslem pojavijo, je to opozorilo.', s: [59], vida: 'Vida prestavlja današnji dan v dolgoročni spomin.' },
  theta: { name: 'Theta', range: '4–8', hz: 6, tempo: 0.68, amp: 1.15, colors: ['#a86bff', '#3ee6ff'], ground: '#140a3a',
    sound: { root: 65.4, pulse: 6, cutoff: 480 }, when: 'dremavost, lahko spanje', t: 'Na pragu spanja.', s: [59] },
  alfa: { name: 'Alfa', range: '8–12', hz: 10, tempo: 1, amp: 1, colors: ['#3ee6ff', '#ff4fd8'], ground: '#1a0b45',
    sound: { root: 82.4, pulse: 10, cutoff: 700 }, when: 'buden, sproščen, zaprte oči', t: 'Najlepše se vidi zadaj na glavi.', s: [59], vida: 'Oči so zaprte, morje je blizu, nič ni treba.' },
  beta: { name: 'Beta', range: '13–30', hz: 22, tempo: 1.6, amp: 0.7, colors: ['#ffd84d', '#ff6f61'], ground: '#2a0d48',
    sound: { root: 110, pulse: 18, cutoff: 1500 }, when: 'budno delovanje, dremavost, nekatera zdravila', t: 'Hitri, nizki valovi. Meje pasov se med viri nekoliko razlikujejo.', s: [59], vida: 'Vida popravlja luč in šteje vijake.' },
  gama: { name: 'Gama', range: '30–90', hz: 45, tempo: 2.3, amp: 0.55, colors: ['#ff4fd8', '#ffd84d'], ground: '#330b45',
    sound: { root: 146.8, pulse: 36, cutoff: 2400 }, when: 'v budnosti in spanju, kratki izbruhi', t: 'Kratki, zelo hitri. Vloga še ni povsem jasna.', s: [60] },
};

export const STAGES = {
  W: { name: 'Budnost', band: 'alfa', level: 0, color: '#3ee6ff', t: 'Buden, sproščen, z zaprtimi očmi.', s: [59] },
  REM: { name: 'REM', band: 'beta', level: 1, color: '#ff4fd8', share: '20–25 %', t: 'Budnim podobni valovi, sanje, mišice ohlapne.', s: [59, 61, 62] },
  N1: { name: 'N1', band: 'theta', level: 2, color: '#a86bff', share: '5–10 %', t: 'Prehod v spanec, počasno gibanje oči.', s: [59] },
  N2: { name: 'N2', band: 'theta', level: 3, color: '#8a6bff', share: '~50 %', t: 'Vretena (kratki izbruhi) in K-kompleksi.', s: [59] },
  N3: { name: 'N3', band: 'delta', level: 4, color: '#4f7dff', share: '~20 %', t: 'Globoko spanje, delta. Hipokampus »predvaja« dnevne dogodke in skorja jih vgrajuje.', s: [59, 64] },
};

// A schematic night of eight hours: [stage, minutes]. The order is not verified, the page says so.
export const NIGHT = [
  ['W', 12], ['N1', 8], ['N2', 25], ['N3', 45], ['N2', 10], ['REM', 8],
  ['N1', 6], ['N2', 35], ['N3', 35], ['N2', 14], ['REM', 16],
  ['N1', 6], ['N2', 50], ['N3', 12], ['N2', 18], ['REM', 20],
  ['N1', 6], ['N2', 47], ['REM', 27], ['N1', 6], ['N2', 30], ['REM', 34], ['W', 10],
];

export const NIGHT_FACTS = [
  { t: 'Cikel traja 90–100 minut, na noč je 4–6 ciklov.', s: [59, 63] },
  { t: 'Sanje niso samo v REM, sanja se tudi v drugih fazah. Povezane so z dejavnostjo v »vroči coni« zadaj v skorji.', s: [61] },
];
