// Generated once from the research document "MREŽA 7 – znanje o možganih"; edit the texts here.
// routes: structure ids, "@" a point outside the brain, "~" a bend on the way, "*" the right hemisphere.
export const CONNECTIONS = [
 {
  "n": 1,
  "path": "leva in desna polobla",
  "name": "korpus kalozum",
  "what": "zaznave, gibi, spomini med stranema",
  "s": [
   31
  ],
  "ids": [
   "kalozum"
  ],
  "routes": [
   [
    "temenski",
    "kalozum",
    "temenski*"
   ]
  ],
  "both": true
 },
 {
  "n": 2,
  "path": "Wernickejevo in Brocovo področje",
  "name": "arkuatni (lokasti) snop, tudi obvoz prek temenskega režnja",
  "what": "glasovi in besede",
  "s": [
   34
  ],
  "ids": [
   "wernicke",
   "broca"
  ],
  "routes": [
   [
    "wernicke",
    "broca"
   ],
   [
    "wernicke",
    "temenski",
    "broca"
   ]
  ],
  "both": true
 },
 {
  "n": 3,
  "path": "hipokampus › hipotalamus, talamus",
  "name": "forniks (obok)",
  "what": "signali spominskega kroga",
  "s": [
   14
  ],
  "ids": [
   "hipokampus",
   "hipotalamus",
   "talamus"
  ],
  "routes": [
   [
    "hipokampus",
    "~fornix",
    "hipotalamus"
   ],
   [
    "hipokampus",
    "~fornix",
    "talamus"
   ]
  ],
  "both": false
 },
 {
  "n": 4,
  "path": "(mrežnica) › talamus › vidna skorja",
  "name": "vidni živec, vidni trakt, vidna radiacija",
  "what": "slika; polovica vlaken se prekriža",
  "s": [
   5
  ],
  "ids": [
   "talamus",
   "vidna"
  ],
  "routes": [
   [
    "@nosna",
    "~hiazma",
    "~koleno*",
    "vidna*"
   ],
   [
    "@sencna",
    "~trakt",
    "~koleno",
    "vidna"
   ],
   [
    "@nosna*",
    "~hiazma",
    "~koleno",
    "vidna"
   ],
   [
    "@sencna*",
    "~trakt*",
    "~koleno*",
    "vidna*"
   ]
  ],
  "both": false
 },
 {
  "n": 5,
  "path": "motorična skorja › možgansko deblo › (hrbtenjača)",
  "name": "kortikospinalna (piramidna) pot",
  "what": "ukazi za gib; večina se prekriža v podaljšani hrbtenjači",
  "s": [
   8
  ],
  "ids": [
   "motoricna",
   "deblo"
  ],
  "routes": [
   [
    "motoricna",
    "~kraka",
    "~medula",
    "@hrbtenjaca*"
   ]
  ],
  "both": false
 },
 {
  "n": 6,
  "path": "(koža) › deblo › talamus › telesnočutna skorja",
  "name": "čutne poti, npr. medialni lemniskus",
  "what": "dotik, lega telesa",
  "s": [
   9
  ],
  "ids": [
   "deblo",
   "talamus",
   "telesnocutna"
  ],
  "routes": [
   [
    "@koza*",
    "deblo",
    "talamus",
    "telesnocutna"
   ]
  ],
  "both": false
 },
 {
  "n": 7,
  "path": "(uho) › deblo › talamus › slušna skorja",
  "name": "slušna pot",
  "what": "zvok, urejen po višini",
  "s": [
   4
  ],
  "ids": [
   "deblo",
   "talamus",
   "slusna"
  ],
  "routes": [
   [
    "@uho*",
    "deblo",
    "talamus",
    "slusna"
   ]
  ],
  "both": false
 },
 {
  "n": 8,
  "path": "mali možgani › talamus › motorična skorja",
  "name": "izhodna pot malih možganov",
  "what": "popravki giba",
  "s": [
   28
  ],
  "ids": [
   "mali",
   "talamus",
   "motoricna"
  ],
  "routes": [
   [
    "mali*",
    "~kriz",
    "talamus",
    "motoricna"
   ],
   [
    "mali",
    "~kriz",
    "talamus*",
    "motoricna*"
   ]
  ],
  "both": false
 },
 {
  "n": 9,
  "path": "skorja › bazalni gangliji",
  "name": "kortikostriatne poti",
  "what": "predlogi za dejanja",
  "s": [
   25
  ],
  "ids": [
   "celni",
   "temenski",
   "prefrontalna",
   "gangliji"
  ],
  "routes": [
   [
    "celni",
    "gangliji"
   ],
   [
    "temenski",
    "gangliji"
   ],
   [
    "prefrontalna",
    "gangliji"
   ]
  ],
  "both": false
 },
 {
  "n": 10,
  "path": "bazalni gangliji › talamus",
  "name": "izhod bazalnih ganglijev (zaviralen)",
  "what": "zavora ali sprostitev",
  "s": [
   25
  ],
  "ids": [
   "gangliji",
   "talamus"
  ],
  "routes": [
   [
    "gangliji",
    "talamus"
   ]
  ],
  "both": false
 },
 {
  "n": 11,
  "path": "srednji možgani (deblo) › bazalni gangliji",
  "name": "nigrostriatna pot",
  "what": "dopamin",
  "s": [
   26
  ],
  "ids": [
   "deblo",
   "gangliji"
  ],
  "routes": [
   [
    "deblo",
    "gangliji"
   ]
  ],
  "both": false
 },
 {
  "n": 12,
  "path": "(nos) › vohalna skorja, amigdala",
  "name": "vohalni trakt",
  "what": "vonj",
  "s": [
   22
  ],
  "ids": [
   "amigdala"
  ],
  "routes": [
   [
    "@nos",
    "@vohalna",
    "amigdala"
   ]
  ],
  "both": false
 },
 {
  "n": 13,
  "path": "amigdala in hipotalamus",
  "name": "stria terminalis",
  "what": "alarm v telesne odzive",
  "s": [
   17
  ],
  "ids": [
   "amigdala",
   "hipotalamus"
  ],
  "routes": [
   [
    "amigdala",
    "~stria",
    "hipotalamus"
   ]
  ],
  "both": true
 },
 {
  "n": 14,
  "path": "senčni reženj in prefrontalna skorja",
  "name": "kavljasti (uncinatni) snop",
  "what": "spomin, vrednost, odločitev",
  "s": [
   2
  ],
  "ids": [
   "sencni",
   "prefrontalna"
  ],
  "routes": [
   [
    "sencni",
    "~uncus",
    "prefrontalna"
   ]
  ],
  "both": true
 },
 {
  "n": 15,
  "path": "možgansko deblo › skoraj vsa skorja",
  "name": "poti iz locus coeruleus",
  "what": "noradrenalin: budnost",
  "s": [
   26
  ],
  "ids": [
   "deblo"
  ],
  "routes": [
   [
    "deblo",
    "prefrontalna"
   ],
   [
    "deblo",
    "motoricna"
   ],
   [
    "deblo",
    "temenski"
   ],
   [
    "deblo",
    "zatilni"
   ],
   [
    "deblo",
    "sencni"
   ]
  ],
  "both": false
 }
];
