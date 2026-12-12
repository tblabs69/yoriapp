// Vérifie les règles d'accès de la liste d'attente et du vote Yori+, depuis l'extérieur, avec la clé publique.
// Usage : node outils/tester-liste-attente.mjs
// Le serveur et la clé publique sont lus dans v2/app.js (constante SERVEUR).
// Le test ajoute UNE adresse de test (…@example.com, vidéo « test-acces »), à retirer ensuite
// dans Supabase avec : delete from public.liste_attente where video = 'test-acces';
// Il ajoute aussi UN vote de test, à retirer avec : delete from public.votes_yori_plus where video = 'test-acces';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
const m = source.match(/const SERVEUR = \{ url: '([^']+)', cle: '([^']+)' \}/);
if (!m || m[1] === 'A_REMPLIR') { console.error('SERVEUR n’est pas encore renseigné dans v2/app.js'); process.exit(2); }
const [, url, cle] = m;
if (/secret|service_role/i.test(cle)) { console.error('La clé de v2/app.js n’est pas une clé publique : à retirer tout de suite.'); process.exit(2); }

const entetes = { apikey: cle, 'Content-Type': 'application/json' };
const rpc = corps => fetch(`${url}/rest/v1/rpc/rejoindre_liste_attente`, { method: 'POST', headers: entetes, body: JSON.stringify(corps) });
const table = (methode, corps, filtre = '') => fetch(`${url}/rest/v1/liste_attente${filtre}`, { method: methode, headers: { ...entetes, Prefer: 'return=representation' }, body: corps ? JSON.stringify(corps) : undefined });

const adresse = `test-acces-${Date.now()}@example.com`;
const bonne = { p_email: adresse, p_origine: 'site', p_video: 'test-acces', p_consentement: 'lancement-v1' };
let echecs = 0;
async function verifier(nom, reponse, attendu) {
  const r = await reponse;
  const texte = await r.text();
  const ok = attendu(r.status, texte);
  if (!ok) echecs++;
  console.log(`${ok ? 'OK    ' : 'ÉCHEC '} ${nom} (réponse ${r.status})${ok ? '' : ' ' + texte.slice(0, 160)}`);
}
const accepte = s => s >= 200 && s < 300;
const refuse = (s, t) => s >= 400 && !t.includes('@');

console.log('Ce qui doit marcher');
await verifier('ajouter une adresse par le formulaire', rpc(bonne), accepte);
await verifier('redonner la même adresse : même réponse, pas de doublon', rpc(bonne), accepte);
await verifier('lien de vidéo mal formé : inscription acceptée quand même', rpc({ ...bonne, p_video: '<script>' }), accepte);

console.log('Ce qui doit être refusé');
await verifier('adresse invalide', rpc({ ...bonne, p_email: 'pas-une-adresse' }), refuse);
await verifier('sans consentement', rpc({ ...bonne, p_email: 'x' + adresse, p_consentement: null }), refuse);
await verifier('origine réservée à l’import', rpc({ ...bonne, p_email: 'y' + adresse, p_origine: 'import' }), refuse);
await verifier('lire la liste', table('GET', null, '?select=*'), refuse);
await verifier('lire une adresse précise', table('GET', null, `?select=email&email=eq.${encodeURIComponent(adresse)}`), refuse);
await verifier('écrire directement dans la table', table('POST', { email: 'z' + adresse, origine: 'site', consentement: 'lancement-v1' }), refuse);
await verifier('modifier une ligne', table('PATCH', { video: 'pirate' }, `?email=eq.${encodeURIComponent(adresse)}`), refuse);
await verifier('supprimer une ligne', table('DELETE', null, `?email=eq.${encodeURIComponent(adresse)}`), refuse);

console.log('L’app (et les téléphones restés sur une ancienne version)');
await verifier('inscription venue de l’app', rpc({ ...bonne, p_email: 'a' + adresse, p_origine: 'app' }), accepte);
await verifier('ancienne version de l’app (« demo ») : acceptée aussi', rpc({ ...bonne, p_email: 'a' + adresse, p_origine: 'demo' }), accepte);

console.log('Le vote Yori+');
const vote = corps => fetch(`${url}/rest/v1/rpc/voter_yori_plus`, { method: 'POST', headers: entetes, body: JSON.stringify(corps) });
const votes = (methode, corps, filtre = '') => fetch(`${url}/rest/v1/votes_yori_plus${filtre}`, { method: methode, headers: { ...entetes, Prefer: 'return=representation' }, body: corps ? JSON.stringify(corps) : undefined });
await verifier('voter pour un avantage', vote({ p_choix: 'polaroids', p_video: 'test-acces' }), accepte);
await verifier('voter pour autre chose que les trois avantages', vote({ p_choix: 'argent', p_video: 'test-acces' }), (st, t) => st >= 400);
await verifier('lire les votes', votes('GET', null, '?select=*'), (st, t) => st >= 400);
await verifier('écrire directement dans la table des votes', votes('POST', { choix: 'collection' }), (st, t) => st >= 400);
await verifier('supprimer des votes', votes('DELETE', null, '?choix=eq.polaroids'), (st, t) => st >= 400);

console.log(echecs ? `\n${echecs} vérification(s) en échec.` : '\nTout est conforme : on peut s’inscrire, personne ne peut lire, modifier ni supprimer.');
console.log(`Adresse de test ajoutée : ${adresse}`);
process.exit(echecs ? 1 : 0);
