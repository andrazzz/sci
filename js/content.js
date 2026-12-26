// All Slovenian content that JavaScript renders.
export const REGIONS = [
  {
    id: 'spomin', name: 'Spomin', of: 'spomina', lives: 'živi', color: '#ffd84d',
    place: 'globoko v senčnem režnju, v hipokampusu',
    title: 'Vonj po mokri vrvi',
    story: 'Ko Vida zavoha katran, se prižge isti venček nevronov kot leta 2124 na pomolu v Piranu. Raziskovalci so ga sprva imeli za napako zemljevida. Potem so ugotovili, da je to oče, ki veže čoln.',
  },
  {
    id: 'sanje', name: 'Sanje', of: 'sanj', lives: 'živijo', color: '#a86bff',
    place: 'zadaj zgoraj, kjer se slike sestavljajo brez oči',
    title: 'Mesto, ki ga ni nikjer',
    story: 'Že štirideset let se Vida v sanjah vrača v mesto s stopnicami iz stekla. Na zemljevidu ima svoje ulice: vsako noč se pot signalov vije po istem vrtincu in na koncu vedno zgreši isti vogal.',
  },
  {
    id: 'strah', name: 'Strah', of: 'strahu', lives: 'živi', color: '#ff6f61',
    place: 'v amigdali, majhnem mandlju pod vsem ostalim',
    title: 'Tri sekunde brez luči',
    story: 'Neke zime je svetilnik ugasnil za tri sekunde. Ta trenutek zaseda več povezav kot vse Vidino deseto leto. Ko se ga dotakneš, se amigdala strese, preden Vida sploh ve, zakaj.',
  },
  {
    id: 'jezik', name: 'Jezik', of: 'jezika', lives: 'živi', color: '#3ee6ff',
    place: 'na levi strani, ob stranski brazdi',
    title: 'Beseda za točno to meglo',
    story: 'Vida pozna besedo, ki je ni v nobenem slovarju: »sivkljanje«, megla, ki diši po soli. Signal za njo teče v zlogih, po tri naenkrat, kot bi nekdo trkal na leseno mizo.',
  },
  {
    id: 'gibanje', name: 'Gibanje', of: 'gibanja', lives: 'živi', color: '#ff4fd8',
    place: 'v pasu čez vrh glave, v motorični skorji',
    title: 'Sto štiriinsedemdeset stopnic',
    story: 'Noge poznajo stolp bolje od glave. Val gre od ušesa do temena in nazaj, stopnica za stopnico. Tudi zdaj, ko Vida mirno leži v skenerju, se ponoči še vedno vzpenja.',
  },
];

// [id, title, colour index, text]
export const MEMORIES = [
  ['katran', 'Katran', 2, 'Vrv na pomolu je lepljiva in topla od sonca.'],
  ['oce', 'Očetove roke', 2, 'Vozel zaveže, ne da bi pogledal, in zraven žvižga.'],
  ['coln', 'Rdeči čoln', 0, 'Barva se lušči v dolgih trakovih, spodaj je še modra.'],
  ['piran', 'Pomol v Piranu', 1, 'Deske pojejo, kadar stopiš na tretjo od konca.'],
  ['svetilnik', 'Svetilnik', 2, 'Luč naredi krog v dvanajstih sekundah. Šteješ jih tudi spe.'],
  ['tema', 'Tri sekunde teme', 0, 'Morje je naenkrat glasnejše, kot je kdaj koli bilo.'],
  ['nevihta', 'Nevihta 2147', 0, 'Šipe brnijo v tonu, ki ga še danes prepoznaš.'],
  ['radio', 'Stari radio', 1, 'Med dvema postajama nekdo počasi bere vremensko napoved.'],
  ['glas', 'Glas z obale', 1, '»Vida, pridi dol, juha se hladi.«'],
  ['juha', 'Ribja juha', 2, 'Lovorov list, ki ga vedno dobiš ti.'],
  ['mama', 'Mamin predpasnik', 4, 'V žepu je vedno kamenček, gladek od prstov.'],
  ['kamen', 'Beli kamenček', 4, 'Če ga stisneš, je hladen natanko tri vdihe.'],
  ['stopnice', 'Stopnice', 3, 'Sto štiriinsedemdeset. Sedeminosemdeseta zaškripa.'],
  ['megla', 'Sivkljanje', 3, 'Megla, ki diši po soli in požre zvonove.'],
  ['zvon', 'Zvon na boji', 1, 'Udari dvakrat, potem dolgo nič.'],
  ['pismo', 'Neodposlano pismo', 4, 'Tri strani in pol. Četrta se konča sredi besede.'],
  ['luka', 'Luka', 4, 'Smeje se z zaprtimi očmi in nikoli ne nosi čevljev.'],
  ['poljub', 'Poljub pri sidru', 4, 'Okus po slivah. Rja na tvoji dlani.'],
  ['slive', 'Slive', 3, 'Vijoličaste, z belim prahom, ki ga obrišeš v rokav.'],
  ['vrt', 'Vrt za stolpom', 3, 'Paradižniki rastejo postrani, stran od vetra.'],
  ['hci', 'Prvi jok', 0, 'Ura v sobi stoji, ti pa slišiš vse.'],
  ['uspavanka', 'Uspavanka', 0, 'Poješ jo napačno, tako kot jo je pela mama.'],
  ['galeb', 'Enonogi galeb', 1, 'Vsako jutro ob šestih potrka na okno.'],
  ['zvezde', 'Zvezde nad rtom', 3, 'Luka jim daje imena po vaških mačkah.'],
  ['macka', 'Mačka Sol', 2, 'Spi v škatli od rezervnih žarnic.'],
  ['zarnica', 'Velika žarnica', 2, 'Držiš jo z obema rokama, kot bi nesel jajce.'],
  ['mesto', 'Stekleno mesto', 3, 'Stopnice vodijo v nebo, vogal se vedno premakne.'],
  ['dez', 'Dež po strehi', 1, 'Najprej posamezne kaplje, potem cel orkester.'],
  ['rojstni', 'Devetdeset svečk', 0, 'Babica jih upihne v treh poskusih in zmaga.'],
  ['sol', 'Sol na ustnicah', 1, 'Ostane še dolgo po tem, ko odideš z morja.'],
];

// [from, to, why one evokes the other]
export const LINKS = [
  ['katran', 'oce', 'vonj odpre roke'], ['oce', 'coln', 'vozel drži čoln'], ['coln', 'piran', 'čoln čaka ob pomolu'],
  ['piran', 'sol', 'deske so bele od soli'], ['sol', 'megla', 'sol visi v zraku'], ['megla', 'zvon', 'v megli slišiš le zvon'],
  ['zvon', 'nevihta', 'zvon bije hitreje'], ['nevihta', 'tema', 'strela vzame luč'], ['tema', 'svetilnik', 'luč se vrne'],
  ['svetilnik', 'stopnice', 'do luči vodijo stopnice'], ['stopnice', 'mesto', 'v sanjah so iz stekla'], ['mesto', 'zvezde', 'stopnice kažejo vanje'],
  ['zvezde', 'luka', 'on jim daje imena'], ['luka', 'poljub', 'smeh se konča tiho'], ['poljub', 'slive', 'okus ostane'],
  ['slive', 'vrt', 'drevo stoji v kotu'], ['vrt', 'galeb', 'galeb krade paradižnike'], ['galeb', 'macka', 'mačka ga gleda skozi šipo'],
  ['macka', 'zarnica', 'spi med žarnicami'], ['zarnica', 'svetilnik', 'brez nje ni kroga'], ['luka', 'pismo', 'pismo je zanj'],
  ['pismo', 'dez', 'pisano med nalivom'], ['dez', 'radio', 'oba šumita'], ['radio', 'glas', 'glas pride skozi šum'],
  ['glas', 'juha', 'kliče k mizi'], ['juha', 'mama', 'lovor diši po njej'], ['mama', 'kamen', 'kamenček iz žepa'],
  ['kamen', 'piran', 'pobran pod pomolom'], ['mama', 'uspavanka', 'poje med likanjem'], ['uspavanka', 'hci', 'pesem gre naprej'],
  ['hci', 'rojstni', 'leta se štejejo'], ['rojstni', 'mama', 'ista nagajivost v očeh'], ['nevihta', 'hci', 'rodila se je ob grmenju'],
  ['oce', 'radio', 'on vrti gumb'], ['coln', 'poljub', 'sidro leži ob njem'],
];

export const WAVES = {
  spanje: {
    name: 'Spanje', hz: 2, tempo: 0.42, colors: ['#8a6bff', '#4f7dff'], ground: '#0d0830',
    text: 'Počasni delta valovi, 0,5 do 4 na sekundo. Vida prestavlja današnji dan v dolgoročni spomin.',
  },
  mir: {
    name: 'Mir', hz: 10, tempo: 1, colors: ['#3ee6ff', '#ff4fd8'], ground: '#1a0b45',
    text: 'Alfa valovi, 8 do 12 na sekundo. Oči so zaprte, morje je blizu, nič ni treba.',
  },
  zbranost: {
    name: 'Zbranost', hz: 22, tempo: 1.9, colors: ['#ffd84d', '#ff6f61'], ground: '#2a0d48',
    text: 'Hitri beta valovi, 13 do 30 na sekundo. Vida popravlja luč in šteje vijake.',
  },
};
