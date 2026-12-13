// Vérifie que la connexion tient dans la durée : un jeton dure une heure, l'app doit le renouveler seule.
// Usage : node outils/tester-session.mjs
// Comme les autres tests, il lui faut « Allow anonymous sign-ins » activé le temps du test.
import { readFileSync } from 'node:fs';
await import('../v2/serveur.js');
const { creer } = globalThis.YoriServeur;
const [, url, cle] = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8').match(/const SERVEUR = \{ url: '([^']+)', cle: '([^']+)' \}/);
const boite = init => { let s = init; return { lire: () => s, ecrire: v => { s = v; }, effacer: () => { s = null; } }; };
let ok = 0, ko = 0; const noter = (c, n, d = '') => { c ? ok++ : ko++; console.log((c ? 'OK    ' : 'ÉCHEC ') + n + (c || !d ? '' : ' → ' + d)); };
const j = await creer({ url, cle, stockage: boite(null) }).requete('/auth/v1/signup', { methode: 'POST', corps: {} });

// 1. Une session dont le jeton est « expiré » : l'app doit en obtenir un nouveau toute seule.
const stock = boite({ jeton: j.access_token, suite: j.refresh_token, expire: Date.now() - 1000, id: j.user.id, email: '', par: 'code' });
const s = creer({ url, cle, stockage: stock });
const index = await s.lireIndex();
noter(Array.isArray(index) && stock.lire().jeton !== j.access_token && stock.lire().expire > Date.now() + 60000, 'un jeton expiré est renouvelé automatiquement, et la session est gardée');

// 2. Un jeton refusé par le serveur en cours de route (401) : renouvelé, puis l'appel repart.
const stock2 = boite({ ...stock.lire(), jeton: stock.lire().jeton.slice(0, -6) + 'AAAAAA' });
const s2 = creer({ url, cle, stockage: stock2 });
try { const l = await s2.lireIndex(); noter(Array.isArray(l) && stock2.lire().jeton.slice(-6) !== 'AAAAAA', 'un jeton refusé est remplacé et la demande aboutit'); }
catch (e) { noter(false, 'un jeton refusé est remplacé et la demande aboutit', e.genre + ' ' + e.statut + ' ' + e.message); }

// 3. Deux demandes en même temps avec un jeton expiré : un seul renouvellement.
const stock3 = boite({ ...stock2.lire(), expire: Date.now() - 1000 });
let renouvellements = 0;
const s3 = creer({ url, cle, stockage: stock3, aller: (u, o) => { if (String(u).includes('grant_type=refresh_token')) renouvellements++; return fetch(u, o); } });
const [a, b] = await Promise.all([s3.lireIndex(), s3.lireCompte()]);
noter(Array.isArray(a) && b === null && renouvellements === 1, 'deux demandes simultanées ne renouvellent la session qu\u2019une fois', 'renouvellements : ' + renouvellements);

// 4. Une session qui ne peut plus être renouvelée : l'app le sait et oublie la session, sans rien casser.
const stock4 = boite({ ...stock3.lire(), suite: 'jeton-de-suite-invalide', expire: Date.now() - 1000 });
const s4 = creer({ url, cle, stockage: stock4 });
try { await s4.lireIndex(); noter(false, 'une session perdue est signalée'); }
catch (e) { noter(e.genre === 'session' && stock4.lire() === null && s4.session === null, 'une session perdue est signalée comme telle (« sauvegarde en pause »)', e.genre + ' ' + e.message); }

// 5. Hors connexion pendant le renouvellement : la session n'est pas oubliée.
const stock5 = boite({ ...stock3.lire(), expire: Date.now() - 1000 });
const s5 = creer({ url, cle, stockage: stock5, aller: () => Promise.reject(new TypeError('fetch failed')) });
try { await s5.lireIndex(); noter(false, 'hors connexion'); }
catch (e) { noter(e.genre === 'reseau' && stock5.lire() !== null, 'sans réseau, la session est conservée pour plus tard', e.genre); }

// 6. Un code faux est refusé proprement.
try { await creer({ url, cle, stockage: boite(null) }).validerCode('personne@yori-test.invalid', '000000'); noter(false, 'un code faux est refusé'); }
catch (e) { noter(e.genre === 'refus', 'un code faux est refusé (réponse ' + e.statut + ', ' + e.code + ')', e.genre); }

await s3.supprimerCompte();
console.log(`\n${ok} OK, ${ko} échec(s). Compte de test supprimé.`);
process.exit(ko ? 1 : 0);
