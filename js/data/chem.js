// Seven messengers. role/myth/truth are from the research document; the rest says how the model draws them.
// sign: +1 pushes the receiver towards firing, -1 holds it back, 0 the model does not draw its effect on voltage.
export const TRANSMITTERS = [
  { id: 'glutamat', name: 'Glutamat', color: '#ffd84d', sign: 1, speed: 1, wiggle: 1, size: 1, spread: 1,
    role: 'Glavni spodbujevalec; učenje.', s: [39], myth: 'Več je bolje.', truth: 'Presežek zunaj celic je lahko strupen; sproti ga pospravljajo.', ts: [39] },
  { id: 'gaba', name: 'GABA', color: '#3ee6ff', sign: -1, speed: 0.75, wiggle: 0.4, size: 1.35, spread: 0.8,
    role: 'Glavni zaviralec.', s: [39], myth: 'Možgani delajo le, ko se celice prožijo.', truth: 'Zaviranje je enako nujno: brez njega se celice lahko prožijo v verigi (epilepsija).', ts: [39] },
  { id: 'dopamin', name: 'Dopamin', color: '#ff4fd8', sign: 0, speed: 1.35, wiggle: 2.2, size: 1.1, spread: 1.5,
    role: 'Gib, motivacija, učenje.', s: [26], myth: 'Hormon užitka.', truth: 'Bolj poganja »hočem« kot »všeč mi je«.', ts: [54] },
  { id: 'serotonin', name: 'Serotonin', color: '#a86bff', sign: 0, speed: 0.55, wiggle: 1.6, size: 1.45, spread: 1.7,
    role: 'Spanje, apetit, agresivnost.', s: [26], myth: 'Depresija je pomanjkanje serotonina.', truth: 'Veliki pregled tega ni potrdil; razprava traja. Zdravil ne opuščaj brez zdravnika.', ts: [55] },
  { id: 'acetilholin', name: 'Acetilholin', color: '#7dffb0', sign: 1, speed: 1.8, wiggle: 0.3, size: 0.85, spread: 0.6,
    role: 'Mišice, pozornost, spomin.', s: [56], myth: 'Je le kemija spomina.', truth: 'Z njim živec ukaže vsaki skeletni mišici.', ts: [56] },
  { id: 'noradrenalin', name: 'Noradrenalin', color: '#ff6f61', sign: 0, speed: 2, wiggle: 3, size: 0.8, spread: 1.9,
    role: 'Budnost, pozornost.', s: [26], myth: 'Deluje samo ob strahu.', truth: 'Ves čas uravnava, kako buden si.', ts: [26] },
  { id: 'endorfini', name: 'Endorfini', color: '#ffb3e6', sign: 0, speed: 0.4, wiggle: 0.8, size: 2, spread: 1.1,
    role: 'Lastni opioidi, blažijo bolečino.', s: [57], myth: 'Tekaška evforija je od endorfinov.', truth: 'Tudi z blokado opioidov je evforija nastala; verjetno pomagajo endokanabinoidi.', ts: [58] },
];
