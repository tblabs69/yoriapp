// Prouve, depuis l'extérieur et avec la clé publique, que chaque personne ne voit que son journal.
// Usage : node outils/tester-comptes.mjs
//
// Le test crée deux comptes de test « anonymes » (sans e-mail), fait écrire le premier, puis fait
// tout essayer au second. À la fin, il supprime les deux comptes avec le vrai bouton
// « Supprimer mon compte » et vérifie qu'il ne reste rien.
//
// Il faut, le temps du test seulement, activer dans Supabase :
// Authentication > Sign In / Providers > « Allow anonymous sign-ins ». À désactiver juste après.
import { readFileSync } from 'node:fs';
await import('../v2/serveur.js');
const { creer } = globalThis.YoriServeur;

const source = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
const m = source.match(/const SERVEUR = \{ url: '([^']+)', cle: '([^']+)' \}/);
if (!m) { console.error('SERVEUR introuvable dans v2/app.js'); process.exit(2); }
const [, url, cle] = m;

const memoire = () => { let s = null; return { lire: () => s, ecrire: v => { s = v; }, effacer: () => { s = null; } }; };
async function compteDeTest() {
  const stockage = memoire();
  let j;
  try { j = await creer({ url, cle, stockage }).requete('/auth/v1/signup', { methode: 'POST', corps: {} }); }
  catch (e) {
    console.error(`Impossible de créer un compte de test (${e.message}).\nActive « Allow anonymous sign-ins » dans Supabase le temps du test.`);
    process.exit(2);
  }
  stockage.ecrire(globalThis.YoriServeur.sessionDepuis(j));
  const serveur = creer({ url, cle, stockage });
  return { serveur, jeton: j.access_token, id: j.user.id };
}

let echecs = 0;
const noter = (ok, nom, detail = '') => { if (!ok) echecs++; console.log(`${ok ? 'OK    ' : 'ÉCHEC '} ${nom}${ok || !detail ? '' : ' → ' + detail}`); };
// Une tentative qui doit échouer, ou ne rien renvoyer ni modifier.
async function doitEchouer(nom, f, accepteVide = true) {
  try {
    const r = await f();
    const vide = r == null || (Array.isArray(r) && r.length === 0);
    noter(accepteVide && vide, nom, 'a renvoyé : ' + JSON.stringify(r).slice(0, 140));
  } catch (e) { noter(e.genre === 'refus' || e.genre === 'session', nom, `${e.genre} ${e.statut} ${e.message}`); }
}
const brut = (jeton, chemin, options = {}) => creer({ url, cle, stockage: memoire() }).requete(chemin, { ...options, jeton });

const png = new Blob([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), c => c.charCodeAt(0))], { type: 'image/png' });
const page = texte => ({ date: '2026-12-12', fond: 'coton', texte, humeur: null, stickers: [], police: 'caveat', encre: null, taille: 1, fit: 1 });

const A = await compteDeTest();
const B = await compteDeTest();
console.log('Deux comptes de test créés.\n');

console.log('Le compte A écrit son journal');
await A.serveur.ecrireCompte({ accord: 'sauvegarde-v1', humeurs: false });
const ecrit = await A.serveur.pousser([
  { genre: 'page', cle: '2026-12-12', version: 0, contenu: page('Le secret de A') },
  { genre: 'lettre', cle: 'lettre1', version: 0, contenu: { id: 'lettre1', texte: 'Chère moi', ecrite: '2026-12-12', arrive: '2027-06-12', ouverte: false } },
  { genre: 'etat', cle: 'etat', version: 0, contenu: { petales: 12, stickers: { sakura: 1 } } },
]);
noter(ecrit.length === 3 && ecrit.every(r => r.ok && r.version === 1), 'A enregistre une page, une lettre et sa collection');
await A.serveur.envoyerPhoto('phototest01', png);
noter((await A.serveur.listerPhotos()).some(p => p.cle === 'phototest01'), 'A enregistre une photo');
noter((await A.serveur.lireIndex()).length === 3, 'A relit ses 3 éléments');
const relue = await A.serveur.telechargerPhoto('phototest01');
noter(!!relue && relue.size === png.size, 'A retélécharge sa photo, identique');

console.log('\nLe compte B essaie de lire ce qui appartient à A');
noter((await B.serveur.lireIndex()).length === 0, 'B ne voit aucun élément dans sa liste');
noter((await B.serveur.lireContenus('page', ['2026-12-12'])).length === 0, 'B ne peut pas lire la page de A par sa date');
await doitEchouer('B ne peut pas lire les lignes de A en visant son identifiant', () => brut(B.jeton, `/rest/v1/journal_elements?select=*&user_id=eq.${A.id}`));
await doitEchouer('B ne peut pas lire la trace des accords de A', () => brut(B.jeton, `/rest/v1/comptes?select=*&user_id=eq.${A.id}`));
noter((await B.serveur.listerPhotos()).length === 0, 'B ne voit aucune photo dans sa liste');
await doitEchouer('B ne peut pas lister le dossier de photos de A', () => brut(B.jeton, '/storage/v1/object/list/photos', { methode: 'POST', corps: { prefix: `${A.id}/`, limit: 100, offset: 0 } }));
await doitEchouer('B ne peut pas télécharger la photo de A', () => brut(B.jeton, `/storage/v1/object/authenticated/photos/${A.id}/phototest01`, { brut: true }), false);

console.log('\nLe compte B essaie de modifier ou d’effacer ce qui appartient à A');
await doitEchouer('B ne peut pas modifier la page de A', () => brut(B.jeton, `/rest/v1/journal_elements?user_id=eq.${A.id}&genre=eq.page`, { methode: 'PATCH', entetes: { Prefer: 'return=representation' }, corps: { contenu: page('Piraté par B') } }));
await doitEchouer('B ne peut pas effacer les lignes de A', () => brut(B.jeton, `/rest/v1/journal_elements?user_id=eq.${A.id}`, { methode: 'DELETE', entetes: { Prefer: 'return=representation' } }));
await doitEchouer('B ne peut pas écrire une ligne au nom de A', () => brut(B.jeton, '/rest/v1/journal_elements', { methode: 'POST', entetes: { Prefer: 'return=representation' }, corps: { user_id: A.id, genre: 'page', cle: '2026-12-13', contenu: page('Fausse page') } }), false);
await doitEchouer('B ne peut pas déposer une photo dans le dossier de A', () => brut(B.jeton, `/storage/v1/object/photos/${A.id}/photopirate1`, { methode: 'POST', corps: png, entetes: { 'Content-Type': 'image/png' } }), false);
try { await brut(B.jeton, '/storage/v1/object/photos', { methode: 'DELETE', corps: { prefixes: [`${A.id}/phototest01`] } }); } catch { /* refus attendu ou sans effet */ }
noter((await A.serveur.listerPhotos()).some(p => p.cle === 'phototest01'), 'B ne peut pas effacer la photo de A (elle est toujours là)');
const chezB = await B.serveur.pousser([{ genre: 'page', cle: '2026-12-12', version: 0, contenu: page('La page de B, même date') }]);
noter(chezB[0].ok, 'B écrit sa propre page à la même date, sans toucher à celle de A');

console.log('\nSans compte du tout');
await doitEchouer('un visiteur ne peut pas lire le journal', () => brut(null, '/rest/v1/journal_elements?select=*'), false);
await doitEchouer('un visiteur ne peut pas écrire dans le journal', () => brut(null, '/rest/v1/rpc/pousser_journal', { methode: 'POST', corps: { p_elements: [{ genre: 'page', cle: '2026-12-12', version: 0, contenu: page('x') }] } }), false);
await doitEchouer('un visiteur ne peut pas télécharger une photo', () => brut(null, `/storage/v1/object/authenticated/photos/${A.id}/phototest01`, { brut: true }), false);
await doitEchouer('un visiteur ne peut pas supprimer un compte', () => brut(null, '/rest/v1/rpc/supprimer_mon_compte', { methode: 'POST', corps: {} }), false);

console.log('\nLe journal de A est intact');
const apres = await A.serveur.lireContenus('page', ['2026-12-12']);
noter(apres.length === 1 && apres[0].contenu.texte === 'Le secret de A' && apres[0].version === 1, 'la page de A n’a pas changé');

console.log('\nRien ne s’écrase sans prévenir');
const ok2 = await A.serveur.pousser([{ genre: 'page', cle: '2026-12-12', version: 1, contenu: page('Version 2') }]);
noter(ok2[0].ok && ok2[0].version === 2, 'A modifie sa page en connaissant la bonne version');
const perime = await A.serveur.pousser([{ genre: 'page', cle: '2026-12-12', version: 1, contenu: page('Vieille version d’un autre téléphone') }]);
noter(!perime[0].ok && perime[0].version === 2 && perime[0].contenu.texte === 'Version 2', 'un téléphone en retard ne peut pas écraser la page : le serveur renvoie la sienne');
const doublon = await A.serveur.pousser([{ genre: 'page', cle: '2026-12-12', version: 0, contenu: page('Je crois qu’elle n’existe pas') }]);
noter(!doublon[0].ok && doublon[0].contenu.texte === 'Version 2', 'ni la recréer par-dessus');

console.log('\nSupprimer mon compte efface vraiment tout');
await A.serveur.supprimerCompte();
await doitEchouer('après suppression, l’ancienne session de A ne lit plus rien', () => brut(A.jeton, '/rest/v1/journal_elements?select=*'));
// Le réseau de diffusion de Supabase peut garder une copie quelques secondes : on vérifie qu'elle disparaît.
{
  const debut = Date.now();
  let partie = false, trace = '';
  while (!partie && Date.now() - debut < 90000) {
    try {
      const r = await brut(A.jeton, `/storage/v1/object/authenticated/photos/${A.id}/phototest01`, { brut: true });
      trace = `réponse ${r.status}, cache ${r.headers.get('cf-cache-status')}, âge ${r.headers.get('age')}`;
      await new Promise(ok => setTimeout(ok, 5000));
    } catch (e) { partie = e.genre === 'refus'; }
  }
  const delai = Math.round((Date.now() - debut) / 1000);
  noter(partie, `la photo de A n’est plus téléchargeable${partie && delai >= 5 ? ` (une copie en cache a mis ${delai} s à disparaître : ${trace})` : ''}`, 'toujours servie après 90 s : ' + trace);
}
noter((await B.serveur.lireIndex()).length === 1, 'le journal de B, lui, est toujours là');
await B.serveur.supprimerCompte();

console.log(echecs ? `\n${echecs} vérification(s) en échec.` : '\nTout est conforme : chacune ne voit, ne modifie et n’efface que son propre journal.');
console.log('Les deux comptes de test ont été supprimés. Pense à désactiver « Allow anonymous sign-ins ».');
process.exit(echecs ? 1 : 0);
