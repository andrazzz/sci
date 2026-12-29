// "Tvoj um": all words, from the research document "MREŽA 7 – skrivnost, tvoj um in kino".
// Real statements carry the numbers of their sources in sources.js.
export const MIND = {
  title: 'Tvoj um', lead: 'Trije kratki preizkusi. Iz njih zrastejo tvoji možgani.',
  always: 'Igra, ne zdravniški test. Rezultati ostanejo v tem brskalniku.',
  abort: 'Prekini', again: 'Še enkrat', next: 'Naslednji', start: 'Začni', done: 'Končaj',
  portrait: 'Portret tvojega uma',
  closing: 'To ni slika tvojih možganov. Je spomin na nekaj minut igre. Jutri bo drugačen, in to je prav.',
  save: 'Shrani sliko', replay: 'Igraj znova', erase: 'Izbriši rezultate',
  eraseAsk: 'Res izbrišem rezultate?', eraseYes: 'Izbriši', eraseNo: 'Obdrži', erased: 'Rezultati so izbrisani.',
  unsaved: 'Ta brskalnik si rezultatov ne bo zapomnil.',
  partial: (n) => `Opravljeni preizkusi: ${n}/3. Portret zraste tudi iz manj.`,
  empty: 'Portret še čaka. Opravi prvi preizkus.',
  stamp: 'Mreža 7 · moj portret uma · igra, ne meritev',
  mark: 'Igra, ne meritev',
  paused: 'Premor. Ko se vrneš, nadaljuj.', resume: 'Nadaljuj',
  facts: 'Kaj o tem vemo', never: 'Iz tega ne smemo sklepati', unfinished: 'ni opravljen',
};

export const TESTS = {
  odziv: {
    name: 'Odziv',
    how: 'Ko se nevron prižge, takoj tapni (ali pritisni preslednico). Petkrat. Ne ugibaj vnaprej.',
    wait: 'Počakaj…', now: 'Zdaj!', ms: (ms) => `${ms} ms`,
    early: 'Še pred lučjo! Ta poskus ne šteje, gremo znova.',
    slow: 'Misel je odtavala. Ponovimo.',
    line: (ms) => `Mediana: ${ms} ms`,
    words: {
      hitro: 'Bliskovito. Tvoj signal ne postopa.',
      tipicno: 'Lep, običajen ritem za zaslon.',
      pocasi: 'Mirno in premišljeno. Tudi naprava doda svoje.',
    },
    facts: [
      ['V natančnem laboratorijskem merjenju pri 1469 odraslih (18–65 let) je bil povprečni preprosti odziv na luč 231 ms, po odštetju zakasnitve naprave 213 ms.', [91]],
      ['S starostjo se v povprečju počasi daljša, približno pol milisekunde na leto.', [91]],
      ['Na spletu so časi daljši: v veliki spletni raziskavi (40–70 let) je bilo povprečje okoli 480 ms. Drugi ljudje, naprave in postopek, zato številk ne primerjaj neposredno.', [92]],
      ['Kaj meri: čas od luči do giba: zaznavo, odločitev in gib skupaj.', []],
      ['Sodelujejo vidna skorja, motorična skorja, bazalni gangliji in mali možgani.', [5, 3, 25, 28]],
      ['Zakaj je približno: brskalnik in naprava dodata zakasnitev. Robotski test je pokazal povprečno 71–87 ms preveč (namizni in prenosni računalniki).', [93]],
      ['Na telefonih z dotikom v drugem testu približno 58–70 ms.', [94]],
    ],
    never: 'O inteligenci, zdravju, pozornosti, starosti, utrujenosti ali sposobnosti za vožnjo. Ne primerjaj dveh naprav.',
  },
  spomin: {
    name: 'Obseg spomina',
    how: 'Poglej, katera področja zasvetijo. Ko ugasnejo, jih tapni v istem vrstnem redu. Tipke 1–9.',
    look: 'Glej…', turn: 'Tvoja vrsta', held: (n) => `Drži. Zdaj ${n}.`, again: 'Skoraj. Še en poskus te dolžine.',
    line: (n) => `Najdaljša pot: ${n}.`, region: (k) => `Področje ${k}`,
    words: {
      vec: 'Dolga pot! Veliko si drži hkrati.',
      tipicno: 'Trden obseg, kot pri mnogih ljudeh.',
      manj: 'Kratke poti so tudi poti. Naslednjič bo morda daljša.',
      brez: 'Ta krog je bil muhast. Poskusi še enkrat.',
    },
    facts: [
      ['Pri Corsijevem preizkusu s kockami je običajni obseg okoli 5–6.', [96, 97]],
      ['V italijanski raziskavi (340 ljudi, 21–89 let) je bilo povprečje 4,97 (SD 1,03).', [98]],
      ['Kaj meri: koliko mest v vrsti lahko za kratek čas držiš v mislih.', []],
      ['Sodelujeta prefrontalna skorja in temenski reženj. Pri bolnikih je okvara desne strani obseg slabšala bolj kot okvara leve.', [99, 100, 97]],
      ['Zakaj je približno: naša igra ni standardni preizkus. Velikost zaslona, prst in motnje vplivajo.', []],
    ],
    never: 'O demenci, inteligenci, »dobrem« ali »slabem« spominu na splošno.',
  },
  stroop: {
    name: 'Stroop',
    how: 'Izberi barvo črk, ne besede. Hitro, a pravilno. Tipke 1–4.',
    example: 'Beseda MODRA, napisana rdeče → pravilno: rdeča.',
    shapes: 'Način z oblikami', shapesNote: 'Z oblikami: rezultata ne primerjaj z barvnim načinom.',
    practice: (i, n) => `Vaja ${i}/${n}`, real: (i, n) => `${i}/${n}`,
    right: 'Prav.', wrong: 'To je bila beseda. Glej barvo.',
    few: 'Premalo pravih odgovorov za sliko. Še enkrat?',
    errors: (x) => `Napak: ${x} od 24.`,
    line: (d) => `Razlika (neskladna − skladna): ${d} ms`,
    words: {
      hitro: 'Besede te komaj premaknejo.',
      tipicno: 'Beseda se vmeša, ti pa jo utišaš. Tako dela branje.',
      pocasi: 'Branje je pri tebi močna navada: črke te potegnejo za sabo.',
      obratno: 'Neskladne so bile celo hitrejše. Naključje ima rado kratke preizkuse.',
    },
    facts: [
      ['Pri neskladnih besedah je odziv v povprečju počasnejši. To je Stroopov pojav.', [103, 104]],
      ['V raziskavi s tipkami so mladi odrasli (21–34 let) potrebovali okoli 737 ms pri skladnih in 820 ms pri neskladnih: razlika okoli 80 ms.', [103]],
      ['V spletni ponovitvi, kjer so ljudje odgovor vtipkali, sta bila časa 859 in 1152 ms. Velikost razlike je močno odvisna od naloge.', [104]],
      ['Kaj meri: koliko te samodejno branje ovira pri drugi nalogi.', []],
      ['Sodelujeta sprednja cingulatna skorja (opazi spor) in prefrontalna skorja (drži pravilo).', [105]],
      ['Zakaj je približno: 24 poskusov je malo. Tudi v laboratoriju razlike med posamezniki pri tem preizkusu niso vedno zanesljive.', [106]],
      ['Naprave dodajo zakasnitev; razlika dveh časov je na isti napravi manj občutljiva nanjo kot sam čas.', [93, 94, 95]],
    ],
    never: 'O ADHD, samonadzoru, inteligenci ali možganski okvari.',
    colourBlind: ['Rdeče-zeleno barvno slepoto ima okoli 8 % moških in 0,4 % žensk evropskega porekla.', [102]],
  },
};

export const INKS = [
  { word: 'RDEČA', name: 'rdeča', shape: '●', colour: '#ff5148' },
  { word: 'MODRA', name: 'modra', shape: '■', colour: '#6f9dff' },
  { word: 'ZELENA', name: 'zelena', shape: '▲', colour: '#3fe58c' },
  { word: 'RUMENA', name: 'rumena', shape: '★', colour: '#fff27a' },
];

export const SENTENCE = {
  odziv: { hitro: 'Iskre pri tebi švigajo,', tipicno: 'Signali pri tebi tečejo v enakomernem ritmu,', pocasi: 'Signali pri tebi potujejo mirno kot plima,' },
  spomin: { vec: 'mreža je gosta', tipicno: 'mreža je lepo prepletena', manj: 'mreža je zračna in svetla' },
  stroop: { hitro: 'in poti gredo naravnost.', tipicno: 'in poti se rade srečajo.', pocasi: 'in poti delajo lepe ovinke.' },
  // A test not yet done takes the middle shape; the sentence does not claim anything for it.
};
