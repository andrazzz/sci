// The texts of the opening film, of the hidden memory and of the diary. All of it is the invented
// story of 2191. None of it is written into the page before the visitor has earned it.

// [id, caption, seconds on screen]
export const FILM = [
  ['morje', 'Noč. Morje šteje do dvanajst.', 3],
  ['svetilnik', 'Na rtu kroži luč.', 3],
  ['okno', 'Za oknom leži Vida Koren. Leto je 2191.', 3],
  ['vida', 'Mirna je. Pod vekami ni.', 3],
  ['oko', 'Tam luč še vedno kroži.', 2.5],
  ['mozgani', 'Stopi noter.', 2.5],
];
export const FILM_UI = {
  label: 'Uvodni film', skip: 'Preskoči', skipLabel: 'Preskoči uvodni film', again: 'Uvodni film',
  againLabel: 'Predvajaj uvodni film še enkrat',
};

export const FRAGMENTS = [
  {
    id: 'd1', name: 'Nevihta', color: '#a86bff',
    text: 'Zima 2147. Stari radio napove najhujše. Šipe brnijo, strela udari v rt, ti pa se primeš za mizo. Otrok ne bo čakal na lepo vreme.',
    hints: ['Nekatere noči začne nebo.', 'Na prvem zaslonu je nekaj, kar je treba držati.', 'Drži ›Nevihta misli‹, dokler se ne nabere do konca, nato spusti.'],
  },
  {
    id: 'd2', name: 'Tri sekunde', color: '#ff6f61',
    text: 'Strela vzame luč. Ena. Morje zarjovi. Dve. Tri. In sredi teme glas, ki ga še nisi slišala: tanek, jezen, živ. Luč se vrne.',
    hints: ['En trenutek je zapisan globlje od vseh.', 'Strah ima v globini svoj mandelj.', 'V atlasu izberi amigdalo, nato z roko povleci drsnik Globina skoraj do konca.'],
  },
  {
    id: 'd3', name: 'Rdeči čoln', color: '#ff4fd8',
    text: 'Luka odrine v rdečem čolnu v Piran po porodno babico. Še pozimi je bos. Smeje se z zaprtimi očmi, da te ne bi bilo strah. Tudi njega je.',
    hints: ['Nekdo je tisto noč odplul.', 'Ena misel v počasnem posnetku nosi ime plovila. Ne le glej je, zajahaj jo.', 'Pri Potovanjih izberi ›Poimenuješ sliko: čoln‹, klikni ›Zajahaj signal‹ in počakaj do cilja.'],
    flat: 'Brez 3D: pri tem potovanju pridi do zadnjega koraka.',
  },
  {
    id: 'd4', name: 'Kamenček', color: '#f4efff',
    text: 'Bolečina prihaja v valovih. V pesti stiskaš mamin beli kamenček: hladen natanko tri vdihe. Potem ga obrneš in začneš šteti znova.',
    hints: ['Tisto noč nekaj boli.', 'Telo ima za bolečino svoje lastne glasnike. Daj jim vso moč.', 'Med Prenašalci izberi Endorfine, nato pri sinapsi nastavi Moč signala na 100 %.'],
  },
  {
    id: 'd5', name: 'Rezervna luč', color: '#ffd84d',
    text: 'Velika žarnica mežika. Preženeš mačko iz škatle, rezervno vzameš z obema rokama in se s trebuhom lotiš stopnic. Po tej luči se Luka vrača.',
    hints: ['Luč ne gori sama od sebe.', 'Kdo spi na rezervi? Sledi mu do luči.', 'Pri Spominih klikni po vrsti: Mačka Sol, Velika žarnica, Svetilnik.'],
  },
  {
    id: 'd6', name: 'Uspavanka', color: '#3ee6ff',
    text: 'Jok noče nehati. Zapoješ ji mamino uspavanko, napačno, natanko tako kot mama. Drobna pest se zapre okoli tvojega prsta. Morja ne slišiš več.',
    hints: ['Nekaj se da samo zapeti.', 'Med spomini je pesem. Preberi, kako gre, in jo zaigraj na možgane.', 'Odpri ›Zaigraj na možgane‹ in tapni: zgoraj, zgoraj, sredina, spodaj (tipke Q, Q, A in prva v spodnji vrsti: na slovenski tipkovnici Y, na angleški Z).'],
    flat: 'Brez 3D: pod ›Več › Zaigraj na možgane‹ so tri tipke, visoko, sredina in nizko.',
  },
  {
    id: 'd7', name: 'Ob šestih', color: '#7dffb0',
    text: 'Nevihta je mimo. Ona spi na tebi. Enonogi galeb potrka na šipo. Spodaj udarijo vesla, zaškripa sedeminosemdeseta stopnica. Šele zdaj zapreš oči.',
    hints: ['Vsaka noč se enkrat konča.', 'Išči proti jutru, kjer so sanje najdaljše.', 'Pri Noči povleci v zadnji, najdaljši REM, tik pred budnostjo, in počakaj.'],
  },
];

export const HINT_BUTTONS = ['Namig', 'Še namig', 'Povej naravnost'];

export const DIARY = {
  button: 'Dnevnik', title: 'Vidina noč', find: 'Poišči izgubljeno noč',
  intro: 'Na zemljevidu je luknja: ena Vidina noč. Ni izbrisana, razsuta je. Poišči sedem drobcev. Vrstni red ni pomemben.',
  progress: [
    '0/7. Noč je še tema.', '1/7. Nekaj se je prižgalo.', '2/7. Dva drobca se iščeta.', '3/7. Slišiš morje?',
    '4/7. Več kot pol noči je tu.', '5/7. Vida se v spanju premakne.', '6/7. Manjka en sam.', '7/7. Noč je cela.',
  ],
  assemble: 'Sestavi spomin',
  found: (n) => `Drobec najden. ${n}/7`, read: 'Preberi', close: 'Zapri',
  back: (n) => `Vida še čaka. Najdenih drobcev: ${n}/7.`, resume: 'Nadaljuj', restart: 'Začni znova',
  confirm: 'Res pozabim vse najdene drobce?', forget: 'Pozabi in začni znova', keep: 'Obdrži',
  forgotten: 'Noč je spet razsuta.', unsaved: 'Ta brskalnik si drobcev ne bo zapomnil.',
};

// Each step of the hidden ending on its own screen; the last one stands alone.
export const ENDING = [
  'Zima 2147. Nevihta. Luka je na morju, ti v stolpu, otrok pa hoče ven.',
  'Neseš luč po stopnicah, ker mora nekdo najti pot domov.',
  'Stiskaš kamenček in šteješ.',
  'Potem tri sekunde teme.',
  'Raziskovalci so jih zapisali kot strah.',
  'A v tisti temi prvič slišiš svojo hčer.',
  'Noč ni manjkala. V rokah je, v ušesih, v nogah, v glasu. Prevelika za en sam kraj.',
  'Ob skenerju sedi ženska, stara štiriinštirideset let. Med delom si mrmra uspavanko. Narobe.',
];
export const ENDING_LAST = ['›Leta 2191 raziskovalci prvič odprejo celoten zemljevid živega uma.‹', 'Prvič? Ona ga je odprla že leta 2147, z enim samim jokom.'];
export const ENDING_UI = { next: 'Naprej', again: 'Preberi še enkrat', back: 'Nazaj na stran', label: 'Vidin spomin' };
export const ENDING_REAL = { at: 6, text: 'Spomini niso shranjeni na enem samem mestu.', s: [64] };
export const AFTERWARDS = 'Ko odpre oči, najprej zasliši pesem.';

export const MORE = {
  open: 'Več', title: 'Še več', close: 'Zapri', how: 'Kako brati stran',
  play: 'nevroni kot glasbilo', fire: 'poglej, kam steče', explore: 'zavrti in približaj', howSub: 'Resnično in Zgodba 2191',
};

export const PADS = { title: 'Zapoj na tri tone', high: 'Visoko', mid: 'Sredina', low: 'Nizko', note: 'Brez 3D so tu samo trije toni.' };
