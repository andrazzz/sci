// "Kino": the stops of the automatic show, from the research document. A sentence with `source` is a
// real statement supported by that source of the page; all the others belong to the story.
export const KINO = {
  button: 'Kino', sub: 'sedi in glej', stop: 'Ustavi kino (Esc)', fullscreen: 'Celoten zaslon (F)',
  end: 'Konec predstave.', explore: 'Raziskuj sam', label: 'Kino', source: (n) => `vir ${n}`,
};

export const STOPS = [
  { id: 'brain', section: 'brain', text: 'Ena glava, 86 milijard nevronov.', s: 11, source: 29 },
  { id: 'storm', section: 'brain', text: 'Včasih udari nevihta.', s: 10 },
  { id: 'regions', section: 'regions', text: 'Pod skorjo čakajo globine.', s: 12 },
  { id: 'journeys', section: 'journeys', text: 'Vonj najde pot do spomina.', s: 15 },
  { id: 'synapse', section: 'synapse', text: 'Med dvema celicama je komaj kaj praznine.', s: 11, source: 44 },
  { id: 'memory', section: 'memory', text: 'Noben spomin ne leži sam.', s: 12 },
  { id: 'grow', section: 'grow', text: 'Misel požene veje.', s: 10 },
  { id: 'night', section: 'night', text: 'V globokem spanju se valovi upočasnijo.', s: 12, source: 59 },
  { id: 'map', section: 'map', text: 'Od ene glave do celega zemljevida.', s: 10 },
  { id: 'end', section: 'end', text: 'In zjutraj potrka galeb.', s: 9 },
];
