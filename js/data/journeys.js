// The five everyday journeys. ms: where the slow-motion clock stands (lower bound), label: the time as
// written, est: an estimate, at: structure ids or "@" points outside the brain ("*": on the right side),
// from: where the signal of this step starts, if not at the previous step, z: a line of the 2191 story.
export const JOURNEY_NOTE = 'Časi so približni in se med ljudmi razlikujejo. Vrstni red je poenostavljen: v resnici teče veliko poti hkrati.';

export const JOURNEYS = [
  {
    id: 'zoga', name: 'Uloviš žogo', color: '#ffd84d',
    steps: [
      { ms: 0, label: '0 ms', est: true, at: ['@mreznica'], place: 'Mrežnica', t: 'Svetloba z žoge.' },
      { ms: 30, label: '30–50 ms', est: true, at: ['talamus'], place: 'Talamus', t: 'Vidni prenos.' },
      { ms: 40, label: '40–70 ms', est: true, at: ['vidna'], place: 'Vidna skorja', t: 'Robovi in gibanje. V1 se odzove pred drugimi področji.', s: [45] },
      { ms: 70, label: '70–120 ms', est: true, at: ['temenski'], place: 'Temenski reženj', t: 'Kje je žoga in kam leti.' },
      { ms: 150, label: '~150 ms', est: false, at: ['prefrontalna', 'celni'], place: 'Čelni reženj', t: 'Možgani že ločijo, kaj vidijo (izmerjeno pri prepoznavanju slik).', s: [46] },
      { ms: 150, label: '150–200 ms', est: true, at: ['gangliji', 'motoricna'], place: 'Bazalni gangliji in motorična skorja', t: 'Ukaz za gib.' },
      { ms: 180, label: 'ves čas', est: true, at: ['mali*'], from: 'motoricna', place: 'Mali možgani', t: 'Napoved in popravki.' },
      { ms: 200, label: '200–300 ms', est: true, at: ['@hrbtenjaca*', '@roka*'], from: 'motoricna', place: 'Hrbtenjača in roka', t: 'Desna roka se premakne: ukaz je šel iz leve motorične skorje.' },
    ],
  },
  {
    id: 'ime', name: 'Slišiš svoje ime', color: '#3ee6ff',
    fact: { t: 'Močnejši odziv na lastno ime ostane tudi v spanju.', s: [47] },
    steps: [
      { ms: 0, label: '0 ms', est: true, at: ['@uho*'], place: 'Uho', t: 'Zvok v desnem ušesu.' },
      { ms: 2, label: '2–10 ms', est: true, at: ['deblo'], place: 'Možgansko deblo', t: 'Prve postaje sluha.' },
      { ms: 10, label: '10–30 ms', est: true, at: ['talamus'], place: 'Talamus', t: 'Prenos.' },
      { ms: 20, label: '20–50 ms', est: true, at: ['slusna'], place: 'Slušna skorja', t: 'Zvok v skorji.' },
      { ms: 100, label: '100–300 ms', est: true, at: ['wernicke'], place: 'Wernickejevo področje', t: 'Glasovi postanejo beseda.' },
      { ms: 500, label: '~500 ms', est: false, at: ['temenski'], place: 'Temenski reženj', t: 'Močnejši val P3 za lastno ime.', s: [47] },
    ],
  },
  {
    id: 'vonj', name: 'Vonj prikliče spomin', color: '#ff4fd8',
    fact: { t: 'Na osebno pomembne vonje sta se amigdala in hipokampus odzvala močneje (majhna študija, 5 oseb).', s: [49] },
    steps: [
      { ms: 0, label: '0 ms', est: true, at: ['@nos'], place: 'Nos', t: 'Vdih.' },
      { ms: 110, label: '110–518 ms', est: false, at: ['@vohalna'], place: 'Vohalna skorja', t: 'V tem oknu je vonj že mogoče razbrati iz signalov.', s: [48] },
      { ms: 518, label: 'po tem', est: true, at: ['amigdala'], place: 'Amigdala', t: 'Čustveni pečat.', s: [49] },
      { ms: 518, label: 'po tem', est: true, at: ['hipokampus'], place: 'Hipokampus', t: 'Priklic dogodka.', s: [49] },
      { ms: 1000, label: '1000+ ms', est: true, at: ['prefrontalna'], place: 'Prefrontalna skorja', t: '»To je očetov pomol.«', z: true },
    ],
  },
  {
    id: 'pok', name: 'Prestrašiš se poka', color: '#ff6f61',
    fact: { t: 'Na prestrašen obraz se amigdala odzove že po 74 ms (meritve v možganih bolnikov). O »hitri bližnjici« se znanstveniki še prerekajo.', s: [52] },
    steps: [
      { ms: 0, label: '0 ms', est: true, at: ['@uho*'], place: 'Uho', t: 'Pok z desne.' },
      { ms: 5, label: '5–15 ms', est: true, at: ['deblo'], place: 'Možgansko deblo', t: 'Jedro v mostu sproži refleks.', s: [50] },
      { ms: 20, label: '20–50 ms', est: true, at: ['@veke', '@vrat'], place: 'Veke in vrat', t: 'Mežik in trzaj. Vratna mišica je med prvimi.', s: [51] },
      { ms: 100, label: '100+ ms', est: true, at: ['slusna', 'prefrontalna'], from: 'deblo', place: 'Skorja', t: 'Šele zdaj veš, kaj je bilo.' },
    ],
  },
  {
    id: 'coln', name: 'Poimenuješ sliko: »čoln«', color: '#a86bff',
    fact: { t: '600 ms velja za slike, ki jih ponavljaš. Drugje traja od 470 do več kot 2000 ms. Kraji ob korakih so poenostavitev.', s: [53] },
    steps: [
      { ms: 0, label: '0–175 ms', est: false, at: ['vidna', 'sencni'], place: 'Vidna skorja in senčni reženj', t: 'Prepoznaš sliko in izbereš pojem.', s: [53] },
      { ms: 175, label: '175–250 ms', est: false, at: ['sencni'], place: 'Senčni reženj', t: 'Izbereš besedo.', s: [53] },
      { ms: 250, label: '250–330 ms', est: false, at: ['wernicke'], place: 'Wernickejevo področje', t: 'Poiščeš njene glasove.', s: [53] },
      { ms: 330, label: '330–455 ms', est: false, at: ['broca'], place: 'Brocovo področje', t: 'Sestaviš zloge.', s: [53] },
      { ms: 455, label: '455–600 ms', est: false, at: ['motoricna'], place: 'Motorična skorja', t: 'Pripraviš gibe ust.', s: [53] },
    ],
  },
];
