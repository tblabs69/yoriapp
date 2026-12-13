// Vérifie la forme des données du journal (v2/formats.js) : un journal normal ressort identique, au caractère
// près, et ce qui n'a pas la bonne forme est remis d'aplomb ou écarté. Sans réseau ni serveur.
// Usage : node outils/tester-formats.mjs
import { readFileSync } from 'node:fs';
globalThis.window = globalThis;
await import('../v2/data.js');
await import('../v2/formats.js');
await import('../v2/sauvegarde.js');
await import('../v2/serveur.js');
const F = globalThis.YoriFormats, S = globalThis.YoriSauvegarde, D = globalThis.YORI_DATA;
let echecs = 0;
const noter = (ok, nom, detail) => { if (!ok) echecs++; console.log(`${ok ? 'OK    ' : 'ÉCHEC '} ${nom}${ok || detail === undefined ? '' : ' → ' + JSON.stringify(detail).slice(0, 300)}`); };
const pareil = (a, b) => S.empreinte(a) === S.empreinte(b);

const pose = (id, plus) => ({ uid: 'mj2k1abcd', id, x: .273, y: 1.05, s: .35, r: -372.5, ...plus });
const texte = 'Bonjour <b>toi</b> & "moi"\n\tl’été, 5 < 6 > 4 😊  é';
const journal = () => ({
  stickers: Object.fromEntries(D.stickers.map(s => [s.id, 2])), fonds: Object.fromEntries(D.fonds.map(f => [f.id, 1])), petales: 45, plus: false,
  derniereEnveloppe: '2026-12-13', dernierTirage: [{ type: 'fond', id: 'ligne', rarete: 'commun', nouveau: false, petales: 5 }],
  pages: [
    { date: '2026-12-13', fond: 'ligne', texte, humeur: 'a_plat', police: 'patrick', encre: 'bleu', taille: 1.3, fit: .7, projet: 'moment', auto: true, masque: true,
      stickers: [pose('sakura'), pose('washi:pois'), pose('carte:la_lune'), pose('photo:mj2k1abcdefgh'), pose('perso:mj2k1abcdefgi'), pose('texte:bloc', { t: texte, q: 'C’était où', w: .62, k: 2.2, p: 'nunito', e: null, f: 'nu', a: 'g', m: 1 })] },
    { date: '2024-02-29', fond: 'coton', texte: '', humeur: 'bof', stickers: [], police: 'caveat', encre: null, taille: 1, fit: 1 },
  ],
  profil: { onboardingFini: true, etape: null, premiereOuverte: true, refuse: false, annee: 2005, mineure: false, pseudo: 'Léa <3', intention: null, rappel: '21:00', consentHumeur: true, video: 'souvenirs', visite: '2026-12-13', vues: { lettre: { n: 2, le: '2026-12-13' } }, listeAttente: 'non', votePlus: 'papeterie' },
  bonus: { semaine: '2026-12-07', dispo: 1 }, collectionsFinies: ['japan'], cadeauxRecus: ['k3j2h1g0'], cadeauEnAttente: { t: 's', i: 'sakura', d: 'Inès', n: 'k3j2h1g9' },
  inspirations: { la_lune: 2 }, carteDuJour: { date: '2026-12-13', id: 'la_lune' }, persos: [{ cle: 'mj2k1abcdefgi', nom: 'Mon "chat" & moi', date: '2026-12-12' }],
  lettres: [{ id: 'mj2k1abc', ecrite: '2026-12-01', arrive: '2026-12-08', texte, ouverte: '2026-12-08' }, { id: 'lt1', ecrite: '2026-12-01', arrive: '2027-12-08', texte: 'Plus tard', ouverte: false }],
  decouvertes: { 'sticker:sakura': '2026-12-12', 'fond:ligne': '2026-12-12', 'sticker:perso:mj2k1abcdefgi': '2026-12-12', 'sticker:carte:la_lune': '2026-12-12' },
  copies: [{ cle: '2026-12-13.mj2k1abc.x1y', de: 'page', ref: '2026-12-13', le: '2026-12-13', contenu: { date: '2026-12-13', fond: 'coton', texte, humeur: null, stickers: [], police: 'caveat', encre: null, taille: 1, fit: 1 } }],
  carnet: { nom: 'Le carnet "à moi"', couv: 'coll:japan', gagnees: ['souvenirs', 'coll:japan'] }, projet: { etapes: { moment: '2026-12-13' }, recompense: false, ferme: false },
  ateliers: { japan: 1 }, rituels: { dimanche: '2026-12-13', mois: '2026-12', moisNon: '2026-11', carteMois: 'la_lune', recap: '2026-11' },
});

console.log('Un journal normal');
noter(pareil(F.etat(journal()), journal()), 'ressort identique, textes compris');
noter(pareil(F.etat(F.etat(journal())), journal()), 'y compris si on le contrôle deux fois');
const elements = S.elementsDe(journal(), true);
noter([...elements.values()].every(e => pareil(F.element(e.genre, e.cle, e.contenu), e.contenu)), 'chaque élément sauvegardé revient identique', [...elements.values()].filter(e => !pareil(F.element(e.genre, e.cle, e.contenu), e.contenu)).map(e => e.genre));
const futur = journal(); futur.pages[0].musique = 'titre'; futur.nouveaute = { a: 1 };
noter(F.etat(futur).pages[0].musique === 'titre' && F.etat(futur).nouveaute.a === 1, 'un champ ajouté par une version plus récente n’est pas perdu');
const ids = [...D.stickers, ...D.fonds, ...D.collections, ...D.washis, ...D.inspirations, ...D.couvertures, ...D.humeurs, ...D.polices, ...D.encres, ...D.modeles].map(x => x.id);
noter(ids.every(F.estId), 'tous les identifiants du catalogue ont la forme attendue', ids.filter(i => !F.estId(i)));
noter(pareil(F.etat({ pages: [{ date: '2026-12-13', fond: 'coton' }] }).pages[0], { date: '2026-12-13', fond: 'coton', texte: '', stickers: [] }), 'une page incomplète redevient lisible');

console.log('\nCe qui n’a pas la bonne forme');
const bizarre = ['a b', 'A-B', '../x', 'constructor', '__proto__', '', 12, null, [], {}, 'x'.repeat(65), '"', '<'];
for (const v of bizarre) {
  const e = F.etat({ petales: v, stickers: { sakura: v, [String(v)]: 1 }, carnet: { couv: v, gagnees: [v] }, collectionsFinies: [v], persos: [{ cle: v, nom: 'x' }], derniereEnveloppe: v, rituels: { mois: v },
    lettres: [{ id: v, texte: 'Chère moi', ecrite: v, arrive: v }], pages: [{ date: '2026-12-13', texte: 'Ma page', fond: v, humeur: v, stickers: [{ id: v }, { id: 'sakura', uid: v, x: v, s: v }, { id: 'texte:bloc', t: 'Mon bloc', k: v, f: v }] }] });
  const p = e.pages[0], nombre = x => typeof x === 'number' && Number.isFinite(x);
  noter(nombre(e.petales) && Object.entries(e.stickers).every(([k, n]) => F.estId(k) && nombre(n)) && /^[a-z0-9_:]+$/.test(e.carnet.couv) && e.carnet.gagnees.length === 0 && !e.persos.length && e.derniereEnveloppe === null
    && F.cleValide('lettre', e.lettres[0].id) && e.lettres[0].texte === 'Chère moi' && F.estDate(e.lettres[0].ecrite)
    && p.texte === 'Ma page' && F.estId(p.fond) && p.stickers.length === 2 && p.stickers.every(s => nombre(s.x) && nombre(s.s) && F.cleValide('lettre', s.uid)) && p.stickers[1].t === 'Mon bloc' && nombre(p.stickers[1].k),
  `${JSON.stringify(v).slice(0, 20)} : remis d’aplomb, et les textes du journal sont toujours là`, e);
}
noter(['2026-13-01', '2026-02-30', '2026-1-1', 'hier', null].every(d => !F.estDate(d) && F.page({ date: d, texte: 'x' }) === null), 'une date impossible n’est pas une date');
noter(F.element('page', '2026-12-13', { date: '2026-12-01', texte: 'x' }).date === '2026-12-13' && F.element('page', 'etat', { texte: 'x' }) === null && F.element('autre', 'x', {}) === null && F.element('page', '2026-12-13', 'texte') === null, 'un élément reste rangé sous sa clé');
noter([null, 'x', 4, [], undefined].every(v => pareil(F.etat(v), {})), 'un journal illisible donne un journal vide, sans erreur');
noter(F.cadeau({ t: 's', i: 'sakura', d: 'x'.repeat(50), n: 'abc' }).d.length === 20 && [{ t: 'z', i: 'sakura', n: 'a' }, { t: 's', i: '../x', n: 'a' }, { t: 's', i: 'sakura', n: {} }, null, 'x'].every(c => F.cadeau(c) === null), 'un cadeau a un visuel, un numéro, et un prénom court');
noter(F.photo(new Blob(['x'], { type: 'text/html' })).type === 'image/jpeg' && F.photo(new Blob(['x'], { type: 'image/webp' })).type === 'image/webp', 'une photo reste une photo');

console.log('\nLa connexion');
const boite = s => ({ lire: () => s, ecrire: v => { s = v; }, effacer: () => { s = null; }, get vu() { return s; } });
const j = { access_token: 'a', refresh_token: 'b', expires_in: 3600, user: { id: '00000000-0000-4000-8000-000000000000', email: 'lou@test.invalid' } };
const appels = [], aller = async u => { appels.push(u); return new Response('{}', { status: 200 }); };
const bonne = boite(globalThis.YoriServeur.sessionDepuis(j));
noter(globalThis.YoriServeur.creer({ url: '', cle: '', stockage: bonne, aller }).session.email === 'lou@test.invalid' && !appels.length, 'une connexion faite avec le code est retrouvée');
const { par, ...sansMarque } = bonne.vu, vieille = boite(sansMarque);
noter(globalThis.YoriServeur.creer({ url: '', cle: '', stockage: vieille, aller }).session === null && vieille.vu === null && appels.length === 1 && appels[0].includes('/logout'), 'une connexion d’une ancienne version est rendue : il faut recopier un code');

const page = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
noter(page.indexOf('formats.js') > 0 && page.indexOf('formats.js') < page.indexOf('sauvegarde.js'), 'formats.js est chargé avant la sauvegarde');

console.log(echecs ? `\n${echecs} vérification(s) en échec.` : '\nTout est conforme.');
process.exit(echecs ? 1 : 0);
