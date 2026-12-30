# Mreža 7 – potovanje po živem umu

Znanstvenofantastična interaktivna stran z resničnim znanjem o možganih. Leta 2191 raziskovalci odprejo prvi celotni zemljevid živega uma, ti pa potuješ po njem: živi 3D možgani, atlas 20 struktur in povezav, miselna potovanja, pogled v sinapso, mreža spominov, gojenje lastne nevronske mreže in možganski valovi. Zraven igra živa, sproti sestavljena glasba, z možgani pa se lahko tudi igraš.

## Uvodni film in skrivnost

Ob prvem obisku steče kratek film (okoli 17 s), sestavljen v brskalniku iz točk in niti: od nočnega morja do možganov. Preskočiš ga z gumbom »Preskoči«, s tipko `Esc`, s klikom ali s pomikom; povezava na razdelek (`#journeys`) ga preskoči sama. Pri naslednjih obiskih ga ponovi gumb »Uvodni film«. Pri zmanjšanem gibanju so namesto leta mirne slike s kratkimi prehodi, brez WebGL filma ni.

V Vidinem spominu manjka ena noč: po strani je skritih sedem drobcev. »Dnevnik« v glavi kaže napredek in ponuja namige v treh stopnjah. Napredek ostane v brskalniku (`localStorage`), nikamor se ne pošilja in ga je mogoče pozabiti; če brskalnik shranjevanja ne dovoli, stran to pove in deluje naprej. Vse se da najti z miško, na dotik in s tipkovnico, tudi brez 3D. Besedila so v `js/data/story.js` (**razkrijejo zgodbo**).

Na prvem zaslonu so le glavne stvari; drugo je za gumbom »Več«.

## Tvoj um

Razdelek s tremi kratkimi preizkusi: **odziv** (pet veljavnih poskusov, mediana; čas teče od sličice, ki nariše dražljaj, do dogodka `pointerdown` ali `keydown`), **obseg spomina** (devet področij možganov v vse daljšem zaporedju) in **Stroop** (4 vaje in 24 besed, razlika median neskladnih in skladnih; z »Načinom z oblikami« tudi za barvno slepe). Vsak se da narediti posebej, ponoviti ali prekiniti (`Esc`), z miško, na dotik in s tipkovnico; v skritem zavihku se ustavi.

Iz rezultatov zrastejo obiskovalčevi lastni svetleči možgani (2D risba na platnu, zato dela tudi brez WebGL): odziv določi barvo jedra in hitrost signalov, obseg gostoto mreže, Stroop obliko povezav med polovicama (ravni snopi, prepleteni loki ali široke spirale). Oblika je določena z rezultati, datumom in osebnim semenom. »Shrani sliko« naredi PNG 1600 × 2000 v brskalniku. Rezultati so samo v `localStorage` in jih je mogoče izbrisati. To je igra, ne zdravniški test; dejstva imajo vire.

## Kino

Gumb »Kino« (v meniju »Več«) pokaže 112-sekundno predstavo skozi deset postaj: kamera in stran se premikata sami, vmesnik je skrit, teče glasba (če je bila izklopljena, se po koncu spet izklopi). Vsaka tipka, klik, dotik ali pomik jo ustavi; obiskovalec ostane pri postaji, ki je bila na zaslonu. Tipka `F` ali gumb preklopi celoten zaslon. Vse, česar se Kino dotakne (atlas, sinapsa, mreža spominov, gredica, noč, zemljevid), se nato povrne; za drobce in rezultate ne šteje. Kjer brskalnik to zna, zaslon med predstavo ne ugasne; po navadnem `http` (npr. `http://192.168.…:3300`) brskalniki tega ne dovolijo, zato se tam lahko ugasne, predstava pa teče naprej. Pri zmanjšanem gibanju so mirni prizori s prehodi, brez WebGL gumba ni.

## Zagon

Gradnje ni. Stran potrebuje le statični strežnik:

```sh
python3 -m http.server 8000
```

Nato odpri <http://localhost:8000>. Vse knjižnice in pisave so v mapi `vendor/`, stran ne kliče nobenega zunanjega naslova.

Na počasnih napravah se kakovost sama zniža in po potrebi spet zviša; parameter `?q=high` to izklopi.

Anatomski podatki imajo x od leve (−) proti desni (+), y navzgor in z naprej. V 3D prizor jih na enem mestu (`toScene` v `js/anatomy.js`) pretvori z obratom osi x, da je leva stran modela res leva.

Signali tečejo po povezavi samo v eno smer, tako kot pri kemičnih sinapsah.

Poti vida, dotika, giba in malih možganov se križajo tam kot v telesu. Ko takšno povezavo vklopiš, se pogled obrne tako, da je križišče vidno, in ga poimenuje.

## Vsebina in viri

Stran ima atlas, potovanja misli, prenašalce, možganske valove in noč, mite, zgodovino zemljevida in seznam 106 virov. Besedila z oznako »Resnično« (ravna črta) imajo vir, besedila z oznako »Zgodba 2191« (črtkan okvir) so izmišljena. Ocene so posebej označene. Stran je izobraževalna in ni zdravniški nasvet.

Brez WebGL se atlas in potovanja berejo kot besedilo.

## Upravljanje

- Povleci po možganih, da jih zavrtiš. Klik na nevron sproži signal.
- Ko se z miško sprehodiš čez možgane, se od kazalca do nevronov spletejo žive niti.
- Kolesce približa samo v načinu »Raziskuj od blizu«. Puščice vrtijo, `+` in `−` približata, `Esc` zapre.
- Vse deluje tudi s tipkovnico. Zvok je privzeto izklopljen.

## Trije učinki

Vsi trije so predstava iz leta 2191 (tako so tudi označeni), ne prikaz pravih možganov. Brez WebGL ostaneta le nabiranje nevihte in trije toni, ker jih potrebuje skrivnost.

- **Nevihta misli**: na začetni strani pridrži možgane (ali gumb; s tipkovnico preslednico ali Enter) in spusti. Dlje ko držiš, močnejša je. Kratek klik še vedno sproži navaden signal, vlečenje vrti, poteg s prstom pomika stran. Med dvema nevihtama mine vsaj 3 s.
- **Zaigraj na možgane**: vleci ali drsi čez nevrone oziroma igraj s tipkami A–L, Q–P in Y–M (šteje lega tipke, zato velja za vsako razporeditev). Višina tona je višina nevrona, stran zvoka njegova stran, barva tona njegovo območje. »Ponovi kot zanko« predvaja zaigrano. `Esc` zapre.
- **Zajahaj signal**: pri potovanjih misli ter pri vklopljeni povezavi ali na kartici kraja. Kamera zleti po kablu; hitrost uravnava drsnik (ali ↑ ↓), pogled vlečenje (ali ← →), `Esc` vrne natanko prejšnji pogled.

Pri zmanjšanem gibanju (`prefers-reduced-motion`) je vožnja po korakih, nevihta pa le mehak sij barv.

Vožnja tudi pri največji hitrosti utripne največ dvakrat na sekundo, nevihta največ enkrat; to meri `tests/review.mjs`.

## Zvok

Glasbo sestavlja `js/score.js` z WebAudio, brez posnetkov in zunanjih datotek: uvodni val ob vklopu, topla ploskev s počasnimi akordi v D-dorskem načinu, mehak bas, zvončki z motivi, ki se sproti spreminjajo, zračni šum, izračunan odmev, stereo zakasnitev in tih srčni utrip. Vsaka postaja ima svojo barvo, dejanja obiskovalca svoje tone. Ob gumbu je drsnik za glasnost (zapomni se). Izklopljen ali v skritem zavihku se zvočni pogon ustavi.

`node tests/sample.mjs` zapiše približno minuto zvoka v `test-output/mreza7-zvok.wav`.

## Zgradba

| Pot | Vsebina |
| --- | --- |
| `index.html`, `css/` | ogrodje strani in videz |
| `js/main.js` | povezave med moduli in glavna zanka |
| `js/scene.js` | 3D prizor, kamera, sij, zaključek |
| `js/quality.js` | samodejno nižanje in vračanje kakovosti |
| `js/brain.js`, `js/brain-data.js`, `js/shaders.js` | možgani: oblika, graf nevronov, senčilniki |
| `js/atlas.js`, `js/atlas3d.js`, `js/anatomy.js` | atlas 20 struktur in 15 povezav |
| `js/journeys.js` | pet miselnih potovanj z uro v milisekundah |
| `js/chem.js` | sedem živčnih prenašalcev v sinapsi |
| `js/night.js` | noč in hipnogram |
| `js/myths.js`, `js/myth-web.js` | miti, delci in nevronske niti za njimi |
| `js/timeline.js` | časovnica zemljevidov |
| `js/cite.js`, `js/data/` | oznake virov in vsebina (ločena od kode) |
| `js/cursor-web.js` | niti okrog kazalca in kolobarji ob kliku |
| `js/synapse.js`, `js/synapse-visuals.js` | simulacija in prikaz sinapse |
| `js/memory-web.js` | mreža spominov |
| `js/grow.js` | gojenje mreže |
| `js/waves.js` | možganski valovi |
| `js/score.js`, `js/data/score.js`, `js/audio.js` | graditelj zvoka (deluje tudi v `OfflineAudioContext`), akordi in barve postaj, predvajanje v strani |
| `js/storm.js`, `js/storm3d.js` | nevihta misli: upravljanje in slika |
| `js/film.js`, `js/film3d.js` | uvodni film: potek in slika |
| `js/mystery.js`, `js/celebrate.js`, `js/ending.js`, `js/data/story.js` | drobci, dnevnik, najdba in konec |
| `js/mind.js`, `js/mind-score.js`, `js/data/mind.js` | »Tvoj um«: preizkusi, pravila točkovanja in besedila |
| `js/portrait.js`, `js/portrait-png.js` | možgani iz rezultatov in shranjena slika |
| `js/kino.js`, `js/kino-scenes.js`, `js/data/kino.js`, `css/mind.css` | »Kino«: potek, dogajanje na postajah, videz |
| `js/more.js`, `css/story.css` | gumb »Več« ter videz filma, dnevnika in konca |
| `js/play.js` | možgani kot glasbilo |
| `js/ride.js`, `js/ride3d.js`, `js/ride-path.js` | vožnja po signalu: upravljanje, predor, pot |
| `js/config.js`, `js/content.js` | nastavitve in slovenska vsebina |
| `js/state.js`, `js/util.js` | skupno stanje in pomožne funkcije |
| `vendor/` | Three.js 0.180.0 (MIT) ter pisavi Unbounded in Figtree (OFL) |

## Preizkusi

```sh
npm install
npx playwright install chromium
npm test
```

Preizkusi zaženejo Chromium s programskim WebGL, preverijo interakcije in popravljene napake ter shranijo posnetke zaslona v `screenshots/`. Neodvisne skupine iz `tests/` tečejo vzporedno (privzeto največ tri, na osemjedrnem računalniku dve; `TEST_WORKERS=1` jih zažene zaporedno). `npm test -- --no-shots` preskoči posnetke, `--shots-only` naredi samo te, `--grep=input` zažene samo eno skupino ali test. Programsko risanje ne pove nič o hitrosti na pravi grafični kartici.

Da je nabor hiter (celoten traja okoli 40 minut na osemjedrnem računalniku brez grafične kartice): strani brez 3D tečejo v brskalniku brez GPU, kjer slika ni predmet preizkusa, ima 3D četrtino točk (razporeditev strani je ista), dolge skupine z neodvisnimi preizkusi tečejo v več delih, čakanje pa odneha šele, ko stran riše naprej brez napredka ali obstane.

Na strežniku brez sistemskih pisav se Chromium občasno sesuje že ob zagonu ali odpiranju strani. Samo takrat preizkus stran odpre še enkrat (največ dvakrat) in to izpiše z `RETRY`; že začetega preizkusa ne ponovi nikoli.

Če Chromiumu manjkajo sistemske knjižnice (npr. `libatk-1.0.so.0`), mu jih pokaži z `LD_LIBRARY_PATH`.

## Objava v lokalnem omrežju

Stran teče v Dockerju (nginx) na vratih 3300 in se po ponovnem zagonu strežnika sama vklopi:

```
docker compose up -d --build   # objavi trenutno različico
docker compose down            # ustavi stran
```

Nato odpri `http://<IP strežnika>:3300`.
