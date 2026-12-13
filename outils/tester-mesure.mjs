// Vérifie les compteurs anonymes (v2/mesure.js) et le rapprochement des nouveautés entre deux téléphones,
// sans réseau ni serveur. Usage : node outils/tester-mesure.mjs
await import('../v2/mesure.js');
await import('../v2/formats.js');
await import('../v2/sauvegarde.js');
const M = globalThis.YoriMesure, S = globalThis.YoriSauvegarde;
let echecs = 0;
const noter = (ok, nom, detail) => { if (!ok) echecs++; console.log(`${ok ? 'OK    ' : 'ÉCHEC '} ${nom}${ok || detail === undefined ? '' : ' → ' + JSON.stringify(detail)}`); };
const pause = () => new Promise(r => setTimeout(r, 5));

function telephone({ coupe = false } = {}) {
  const t = { garde: null, jour: '2026-12-12', envois: [], coupe };
  t.creer = () => { t.m = M.creer({ lire: () => JSON.parse(t.garde), ecrire: v => { t.garde = JSON.stringify(v); }, aujourdhui: () => t.jour, actif: true,
    envoyer: async (semaine, etapes, profil) => { if (t.coupe) throw new Error('coupé'); etapes.forEach(e => t.envois.push([semaine, e, profil])); } }); return t.m; };
  t.le = async (jour, ...faits) => { t.jour = jour; t.creer(); t.m.ouvrir(); for (const f of faits) t.m.noter(f); await pause(); };
  t.a = e => t.envois.filter(x => x[1] === e).length;
  return t;
}
console.log('Dates');
noter(M.semaineDe('2026-12-12') === '2026-50', 'semaine ordinaire', M.semaineDe('2026-12-12'));
noter(M.semaineDe('2027-01-01') === '2026-53', 'le 1er janvier 2027 est dans la semaine 53 de 2026', M.semaineDe('2027-01-01'));
noter(M.ecart('2027-03-27', '2027-03-29') === 2, 'le changement d’heure ne décale rien');

console.log('\nUne utilisatrice qui écrit');
let t = telephone();
await t.le('2026-12-12', 'collection', 'creation');
noter(t.a('arrivee') === 1 && t.a('creation.s1') === 1, 'arrivée et première création');
await t.le('2026-12-12', 'creation', 'creation');
noter(t.a('arrivee') === 1 && t.a('creation.s1') === 1, 'rien n’est compté deux fois');
await t.le('2026-12-13', 'collection', 'creation');
noter(t.a('visite.j1') === 1, 'retour le lendemain');
await t.le('2026-12-15', 'collection', 'creation');
noter(t.a('creations3.s1') === 1 && t.a('troisjours.s1') === 1, 'trois créations dans la première semaine');
await t.le('2026-12-16', 'collection');
noter(t.a('enveloppes4.s1') === 1 && t.a('lesdeux.s1') === 1, 'quatre enveloppes, et les deux à la fois');
await t.le('2026-12-19');
noter(t.a('visite.j7') === 1 && t.a('visite.s2') === 1, 'septième jour');
noter(t.envois.filter(x => x[1] === 'visite.s2')[0][2] === 'c3e4', 'avec ce qu’elle a fait de sa première semaine');
await t.le('2026-12-29', 'creation');
noter(t.a('retour') === 1 && t.a('retour.creation') === 1, 'revenue après dix jours, et elle crée');
await t.le('2027-01-11');
noter(t.a('visite.j30') === 1 && t.a('visite.m2') === 1, 'trentième jour');
noter(t.envois.every(x => x[0] === '2026-50'), 'toujours rangée dans sa semaine d’arrivée');

console.log('\nUne collectionneuse');
t = telephone();
for (const j of ['12', '13', '14', '15']) await t.le(`2026-12-${j}`, 'collection');
await t.le('2027-01-15');
noter(t.envois.filter(x => x[1] === 'visite.m2')[0][2] === 'e4', 'profil « enveloppes » le deuxième mois');

console.log('\nConfidentialité');
noter(!/Léna|2026-12-1[0-9]/.test(JSON.stringify(t.envois)), 'ni date exacte ni texte dans ce qui part');
t.m.refuser(true); const avant = t.envois.length;
noter(t.garde === '{"refus":1}', 'refuser efface tout ce qui était noté', t.garde);
await t.le('2027-01-20', 'creation');
noter(t.envois.length === avant, 'après un refus, plus rien ne part');
t = telephone(); t.creer(); t.m.ouvrir({ connue: true }); t.m.noter('creation'); await pause();
noter(t.envois.length === 0, 'un journal plus ancien que la mesure n’est pas compté comme nouveau');
t = telephone({ coupe: true }); await t.le('2026-12-12', 'creation');
noter(t.envois.length === 0, 'hors connexion, rien ne se perd…'); t.coupe = false; await t.le('2026-12-12');
noter(t.a('arrivee') === 1 && t.a('creation.s1') === 1, '…et tout part à la prochaine ouverture');

console.log('\nDeux téléphones : les nouveautés se rejoignent');
const base = { stickers: {}, fonds: {}, profil: {}, pages: [] };
let f = S.fusionnerEtat({ ...base, carnet: { nom: '', couv: 'terracotta', gagnees: ['coll:japan'] }, projet: { etapes: { moment: '2026-12-12' } }, ateliers: { japan: 1 }, rituels: { dimanche: '2026-12-13' } },
  { ...base, carnet: { nom: 'Mon carnet', couv: 'rose', gagnees: ['souvenirs'] }, projet: { etapes: { aime: '2026-12-13' }, recompense: true }, ateliers: { japan: 3 }, rituels: { mois: '2026-12', carteMois: 'la_cle' } });
noter(f.carnet.nom === 'Mon carnet' && f.carnet.couv === 'rose' && f.carnet.gagnees.length === 2, 'le carnet nommé l’emporte, les couvertures s’ajoutent', f.carnet);
noter(f.projet.etapes.moment && f.projet.etapes.aime && f.projet.recompense, 'les étapes s’ajoutent, le cadeau ne se prend qu’une fois', f.projet);
noter(f.ateliers.japan === 3 && f.rituels.dimanche && f.rituels.carteMois === 'la_cle', 'collections et rendez-vous', [f.ateliers, f.rituels]);
f = S.fusionnerEtat({ ...base }, { ...base });
noter(f.carnet === undefined, 'un journal d’avant ces nouveautés ne change pas');
const h = x => S.elementsDe({ ...base, ...x }, false);
noter(h({ pages: [{ date: '2026-12-12', texte: '', stickers: [{ id: 'texte:bloc', t: 'Bonjour' }] }] }).has('page|2026-12-12'), 'une page faite d’un seul bloc de texte est sauvegardée');

console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
