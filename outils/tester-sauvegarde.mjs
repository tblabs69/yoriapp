// Vérifie la sauvegarde du journal entre deux téléphones, contre le vrai serveur.
// Usage : node outils/tester-sauvegarde.mjs
//
// Deux « téléphones » simulés partagent un même compte de test (anonyme, sans e-mail). On leur fait
// vivre les situations qui pourraient perdre une page : écrire hors connexion, modifier la même page
// des deux côtés, effacer d'un côté pendant qu'on écrit de l'autre… Le compte est supprimé à la fin.
//
// Il faut, le temps du test seulement, activer dans Supabase :
// Authentication > Sign In / Providers > « Allow anonymous sign-ins ». À désactiver juste après.
import { readFileSync } from 'node:fs';
await import('../v2/serveur.js');
await import('../v2/formats.js');
await import('../v2/sauvegarde.js');
const { creer } = globalThis.YoriServeur;
const S = globalThis.YoriSauvegarde;

const source = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
const [, url, cle] = source.match(/const SERVEUR = \{ url: '([^']+)', cle: '([^']+)' \}/);
const memoire = () => { let s = null; return { lire: () => s, ecrire: v => { s = v; }, effacer: () => { s = null; } }; };

let echecs = 0;
const noter = (ok, nom, detail = '') => { if (!ok) echecs++; console.log(`${ok ? 'OK    ' : 'ÉCHEC '} ${nom}${ok || !detail ? '' : ' → ' + detail}`); };
const titre = t => console.log('\n' + t);

const etatInitial = () => ({
  stickers: { sakura: 1, onigiri: 1, joie: 1 }, fonds: { coton: 1, ligne: 1, grid: 1 }, petales: 0, plus: false,
  derniereEnveloppe: null, dernierTirage: [], pages: [],
  profil: { onboardingFini: false, etape: null, premiereOuverte: false, refuse: false, annee: null, mineure: false, pseudo: '', intention: null, rappel: null, consentHumeur: false },
  bonus: { semaine: null, dispo: 0 }, collectionsFinies: [], cadeauxRecus: [], cadeauEnAttente: null,
  inspirations: {}, carteDuJour: null, persos: [], lettres: [], decouvertes: {},
});
const page = (date, texte, plus = {}) => ({ date, fond: 'coton', texte, humeur: null, stickers: [], police: 'caveat', encre: null, taille: 1, fit: 1, ...plus });
const png = n => new Blob([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), c => c.charCodeAt(0)), new Uint8Array([n])], { type: 'image/png' });

function telephone(session) {
  const t = { etat: etatInitial(), meta: null, photos: new Map(), avance: 0, occupes: new Set(), coupe: false };
  const stockage = memoire();
  stockage.ecrire(globalThis.YoriServeur.sessionDepuis(session));
  t.serveur = creer({ url, cle, stockage, aller: (...a) => (t.coupe ? Promise.reject(new TypeError('fetch failed')) : fetch(...a)) });
  const maintenant = () => Date.now() + t.avance;
  t.sauvegarde = S.creer({
    serveur: t.serveur, maintenant,
    lireEtat: () => t.etat,
    appliquer: (c, o) => S.appliquerAuJournal(t.etat, c, { ...o, occupes: t.occupes, maintenant }),
    lireMeta: () => (t.meta ? JSON.parse(t.meta) : null),
    ecrireMeta: m => { t.meta = m ? JSON.stringify(m) : null; },
    lirePhoto: async c => t.photos.get(c) || null,
    ecrirePhoto: async (c, b) => { t.photos.set(c, b); },
    aPhoto: async c => t.photos.has(c),
  });
  t.sync = () => t.sauvegarde.synchroniser();
  t.page = d => t.etat.pages.find(p => p.date === d);
  return t;
}

const jeton = await creer({ url, cle, stockage: memoire() }).requete('/auth/v1/signup', { methode: 'POST', corps: {} }).catch(e => {
  console.error(`Impossible de créer le compte de test (${e.message}).\nActive « Allow anonymous sign-ins » dans Supabase le temps du test.`);
  process.exit(2);
});
const un = telephone(jeton), deux = telephone(jeton);

try {
  titre('Premier téléphone : un journal existe déjà, puis elle crée sa sauvegarde');
  un.etat.profil = { ...un.etat.profil, onboardingFini: true, premiereOuverte: true, pseudo: 'Lou', annee: 2005, consentHumeur: true };
  un.etat.pages.push(page('2026-12-10', 'Premier jour', { humeur: 'joie', stickers: [{ uid: 'a1', id: 'photo:photoaaa01', x: .5, y: .5, s: 1, r: -4 }] }));
  un.etat.pages.push(page('2026-12-11', 'Deuxième jour'));
  un.etat.pages.push(page('2026-12-12', '', { humeur: 'fatigue' })); // une page qui n'a qu'une humeur
  un.etat.lettres.push({ id: 'lt1', ecrite: '2026-12-11', arrive: '2027-06-11', texte: 'Chère moi dans six mois', ouverte: false });
  un.etat.stickers.amanite = 2; un.etat.petales = 30; un.etat.derniereEnveloppe = '2026-12-11';
  un.etat.persos.push({ cle: 'persoaaa01', nom: 'Mon chat', date: '2026-12-11' });
  un.photos.set('photoaaa01', png(1)); un.photos.set('persoaaa01', png(2));
  un.etat.pages.push(page('2026-01-01', 'Déjà là avant de se connecter'));
  noter(!un.sauvegarde.acceptee && await un.sync() === null && !(await un.serveur.lireIndex()).length, 'se connecter ne suffit pas : rien ne part avant d’avoir dit à qui est le journal');
  un.etat.pages.pop();
  const ouverture = await un.sauvegarde.ouvrir({ humeurs: false });
  noter(!ouverture.dejaUnCompte && ouverture.humeurs === false, 'le compte est créé, sans accord pour les humeurs');
  let b = await un.sync();
  noter(!b.erreur && b.envoyes === 4 && b.photosEnvoyees === 2, 'les 2 pages écrites, la lettre, la collection et les 2 photos sont envoyées', JSON.stringify(b));
  const surServeur = await un.serveur.lireContenus('page', ['2026-12-10', '2026-12-12']);
  noter(surServeur.length === 1 && surServeur[0].contenu.humeur === null, 'aucune humeur n’est partie : ni celle de la page écrite, ni la page qui n’a qu’une humeur');
  const etatServeur = (await un.serveur.lireContenus('etat', ['etat']))[0].contenu;
  noter(etatServeur.profil.annee === undefined && etatServeur.profil.consentHumeur === undefined && etatServeur.profil.pseudo === 'Lou', 'l’année de naissance ne part pas non plus');
  b = await un.sync();
  noter(b.envoyes === 0 && b.recus === 0, 'une seconde sauvegarde sans changement n’envoie rien');

  titre('Second téléphone : elle se connecte et retrouve son journal');
  const retour = await deux.sauvegarde.ouvrir({ humeurs: false });
  noter(retour.dejaUnCompte, 'le compte est reconnu');
  b = await deux.sync();
  noter(!b.erreur && deux.etat.pages.length === 2 && deux.page('2026-12-10').texte === 'Premier jour' && deux.page('2026-12-11').texte === 'Deuxième jour', 'les 2 pages sont là', JSON.stringify(b));
  noter(deux.etat.lettres.length === 1 && deux.etat.lettres[0].texte === 'Chère moi dans six mois', 'la lettre aussi');
  noter(deux.etat.stickers.amanite === 2 && deux.etat.petales === 30 && deux.etat.profil.pseudo === 'Lou' && deux.etat.profil.onboardingFini === true, 'la collection, les pétales et le prénom aussi');
  noter(deux.photos.has('photoaaa01') && deux.photos.has('persoaaa01') && deux.photos.get('photoaaa01').size === png(1).size, 'les 2 photos sont téléchargées');
  noter(deux.page('2026-12-10').humeur === null && un.page('2026-12-10').humeur === 'joie' && un.page('2026-12-12').humeur === 'fatigue', 'les humeurs sont restées sur le premier téléphone, intactes');
  noter(deux.etat.profil.annee === null, 'l’année de naissance n’a pas voyagé');

  titre('Aller-retour : écrire d’un côté, lire de l’autre');
  deux.etat.pages.push(page('2026-12-13', 'Écrit sur le second téléphone'));
  deux.etat.lettres[0].ouverte = true;
  await deux.sync(); await un.sync();
  noter(un.page('2026-12-13') && un.page('2026-12-13').texte === 'Écrit sur le second téléphone' && un.etat.lettres[0].ouverte === true, 'le premier téléphone reçoit la nouvelle page et la lettre ouverte');
  noter(un.page('2026-12-12') && un.page('2026-12-12').humeur === 'fatigue', 'la page qui n’a qu’une humeur est toujours là');

  titre('Hors connexion');
  un.coupe = true;
  un.page('2026-12-11').texte = 'Deuxième jour, complété dans le métro';
  b = await un.sync();
  noter(b.erreur && b.erreur.genre === 'reseau' && un.sauvegarde.situation.etat === 'hors-ligne' && un.page('2026-12-11').texte === 'Deuxième jour, complété dans le métro', 'sans réseau, rien n’est perdu et l’app le sait');
  un.coupe = false;
  await un.sync(); await deux.sync();
  noter(deux.page('2026-12-11').texte === 'Deuxième jour, complété dans le métro', 'au retour du réseau, la page part et arrive sur l’autre téléphone');

  titre('La même page modifiée sur les deux téléphones');
  un.page('2026-12-13').texte = 'Version du premier téléphone';
  deux.page('2026-12-13').texte = 'Version du second téléphone';
  await un.sync();
  b = await deux.sync();
  noter(b.misDeCote.length === 1 && deux.page('2026-12-13').texte === 'Version du second téléphone', 'le second garde sa version et est prévenu', JSON.stringify(b));
  noter(deux.etat.copies.length === 1 && deux.etat.copies[0].contenu.texte === 'Version du premier téléphone', 'l’autre version est mise de côté, pas effacée');
  await un.sync();
  noter(un.page('2026-12-13').texte === 'Version du second téléphone' && un.etat.copies.length === 1 && un.etat.copies[0].contenu.texte === 'Version du premier téléphone', 'le premier retrouve les deux versions lui aussi');
  b = await deux.sync(); const b1 = await un.sync();
  noter(b.envoyes + b.recus + b1.envoyes + b1.recus === 0 && b.misDeCote.length === 0, 'puis tout est stable : plus rien ne bouge');

  titre('Une page écrite pendant que la sauvegarde arrive');
  un.page('2026-12-11').texte = 'Modifiée ailleurs';
  await un.sync();
  deux.occupes.add('page|2026-12-11'); // elle est justement en train d'écrire cette page
  b = await deux.sync();
  noter(deux.page('2026-12-11').texte === 'Deuxième jour, complété dans le métro' && b.reste > 0, 'la page ouverte dans l’éditeur n’est pas remplacée sous ses doigts');
  deux.occupes.clear();
  await deux.sync();
  noter(deux.page('2026-12-11').texte === 'Modifiée ailleurs', 'elle l’est une fois l’éditeur fermé');

  titre('Effacer');
  un.etat.pages = un.etat.pages.filter(p => p.date !== '2026-12-10'); // elle vide la page : l'app la retire
  await un.sync(); await deux.sync();
  noter(!deux.page('2026-12-10'), 'une page vidée sur un téléphone disparaît aussi de l’autre');
  un.etat.pages = un.etat.pages.filter(p => p.date !== '2026-12-11');
  deux.page('2026-12-11').texte = 'Je continue à écrire ici';
  await un.sync(); await deux.sync(); await un.sync();
  noter(un.page('2026-12-11') && un.page('2026-12-11').texte === 'Je continue à écrire ici' && deux.page('2026-12-11'), 'vidée d’un côté mais complétée de l’autre : la page écrite gagne');
  un.etat.pages.push(page('2026-12-10', 'Je la réécris'));
  await un.sync(); await deux.sync();
  noter(deux.page('2026-12-10') && deux.page('2026-12-10').texte === 'Je la réécris', 'une page réécrite après avoir été vidée revient partout');
  deux.etat.copies = [];
  await deux.sync(); await un.sync();
  noter(un.etat.copies.length === 0, 'une version mise de côté que l’on supprime disparaît des deux côtés');

  titre('La collection ouverte des deux côtés');
  un.etat.stickers.faon = 1; un.etat.petales = 45; un.etat.derniereEnveloppe = '2026-12-13'; un.etat.dernierTirage = [{ type: 'sticker', id: 'faon' }];
  deux.etat.stickers.vinyle = 1; deux.etat.stickers.amanite = 3; deux.etat.petales = 40; deux.etat.fonds.kraft = 1;
  await un.sync(); await deux.sync(); await un.sync();
  const memes = S.empreinte(S.etatPourServeur(un.etat)) === S.empreinte(S.etatPourServeur(deux.etat));
  noter(memes && un.etat.stickers.faon === 1 && un.etat.stickers.vinyle === 1 && un.etat.stickers.amanite === 3 && un.etat.fonds.kraft === 1 && un.etat.petales === 45 && un.etat.derniereEnveloppe === '2026-12-13', 'rien n’est retiré : chaque téléphone a tous les stickers des deux', JSON.stringify(un.etat.stickers) + ' / ' + JSON.stringify(deux.etat.stickers));

  titre('Les humeurs, seulement avec un accord à part');
  await un.sauvegarde.reglerHumeurs(true);
  const avecHumeur = await un.serveur.lireContenus('page', ['2026-12-12']);
  noter(avecHumeur.length === 1 && avecHumeur[0].contenu.humeur === 'fatigue', 'après accord, les humeurs sont sauvegardées');
  await deux.sauvegarde.ouvrir(); await deux.sync();
  noter(deux.page('2026-12-12') && deux.page('2026-12-12').humeur === 'fatigue', 'et elles arrivent sur l’autre téléphone');
  await un.sauvegarde.reglerHumeurs(false);
  const sansHumeur = await un.serveur.lireIndex();
  const p12 = sansHumeur.find(l => l.genre === 'page' && l.cle === '2026-12-12');
  const reste = (await un.serveur.lireContenus('page', sansHumeur.filter(l => l.genre === 'page' && !l.supprime).map(l => l.cle))).filter(l => l.contenu.humeur);
  noter(p12 && p12.supprime && reste.length === 0 && un.page('2026-12-12').humeur === 'fatigue', 'accord retiré : les humeurs quittent le serveur et restent sur le téléphone');

  deux.page('2026-12-11').humeur = 'joie'; // le second téléphone n'a pas été prévenu du retrait
  await deux.sync();
  const p11 = (await deux.serveur.lireContenus('page', ['2026-12-11']))[0];
  noter(p11.contenu.humeur === null && deux.page('2026-12-11').humeur === 'joie' && deux.sauvegarde.humeurs === false, 'le retrait vaut aussi pour l’autre téléphone : il n’envoie plus d’humeur');

  titre('Une photo retirée du journal');
  un.etat.pages.push(page('2026-12-14', 'Avec photo', { stickers: [{ uid: 'b1', id: 'photo:photobbb02', x: .5, y: .5, s: 1, r: 0 }] }));
  un.photos.set('photobbb02', png(3));
  await un.sync();
  noter((await un.serveur.listerPhotos()).some(p => p.cle === 'photobbb02'), 'la photo d’une nouvelle page est envoyée');
  un.page('2026-12-14').stickers = [];
  un.page('2026-12-14').texte = 'Sans photo finalement';
  await un.sync();
  noter((await un.serveur.listerPhotos()).some(p => p.cle === 'photobbb02'), 'le jour même, elle reste sur le serveur (un autre téléphone peut encore en avoir besoin)');
  un.avance = 2 * 24 * 3600 * 1000; // deux jours plus tard
  b = await un.sync();
  const apresMenage = await un.serveur.listerPhotos();
  noter(b.photosRetirees === 2 && !apresMenage.some(p => p.cle === 'photobbb02' || p.cle === 'photoaaa01') && apresMenage.some(p => p.cle === 'persoaaa01'), 'deux jours plus tard, les photos que plus aucune page ne montre sont retirées du serveur, et seulement elles', JSON.stringify(b) + ' ' + JSON.stringify(apresMenage.map(p => p.cle)));

  titre('Blocs de texte, carnet, premiers souvenirs');
  const bloc = { uid: 't1', id: 'texte:bloc', q: 'Une chanson', t: 'Pomme, en boucle', x: .43, y: .3, s: 1, r: -1.2, w: .66, k: 1, p: 'caveat', e: null, f: 'rose', a: 'g' };
  un.etat.pages.push(page('2026-12-15', '', { projet: 'aime', stickers: [bloc] }));
  un.etat.carnet = { nom: 'Le carnet de Lou', couv: 'rose', gagnees: ['coll:japan'] };
  un.etat.projet = { etapes: { moment: '2026-12-13', aime: '2026-12-15' }, recompense: false, ferme: false };
  un.etat.ateliers = { japan: 3 };
  un.etat.rituels = { dimanche: '2026-12-13' };
  deux.etat.carnet = { nom: '', couv: 'terracotta', gagnees: ['souvenirs'] };
  deux.etat.projet = { etapes: { univers: '2026-12-14' }, recompense: false, ferme: false };
  await un.sync(); b = await deux.sync(); await un.sync();
  const p15 = deux.page('2026-12-15');
  noter(!b.erreur && p15 && S.empreinte(p15.stickers) === S.empreinte([bloc]) && p15.projet === 'aime', 'une page faite seulement de blocs arrive entière', JSON.stringify(p15));
  noter([un, deux].every(t => t.etat.carnet.nom === 'Le carnet de Lou' && t.etat.carnet.couv === 'rose' && t.etat.carnet.gagnees.length === 2), 'le nom du journal et toutes les couvertures gagnées', JSON.stringify([un.etat.carnet, deux.etat.carnet]));
  noter([un, deux].every(t => Object.keys(t.etat.projet.etapes).length === 3 && t.etat.ateliers.japan === 3 && t.etat.rituels.dimanche === '2026-12-13'), 'les étapes faites de chaque côté se complètent', JSON.stringify([un.etat.projet, deux.etat.projet]));
  un.page('2026-12-15').masque = true;
  await un.sync(); await deux.sync();
  noter(deux.page('2026-12-15').masque === true, 'un souvenir écarté l’est sur les deux téléphones');
  b = await un.sync(); const b2 = await deux.sync();
  noter(b.envoyes + b.recus + b2.envoyes + b2.recus === 0, 'puis tout est stable');

  titre('Se déconnecter puis revenir');
  const pagesAvant = deux.etat.pages.length;
  deux.meta = null; // déconnexion : le journal reste sur le téléphone, on oublie ce que l'on savait du serveur
  await deux.sauvegarde.ouvrir(); await un.sync();
  b = await deux.sync();
  noter(!b.erreur && deux.etat.pages.length >= pagesAvant && b.misDeCote.length === 0 && (deux.etat.copies || []).length === 0, 'les pages identiques ne sont ni doublées ni mises de côté', JSON.stringify(b));

  titre('Réunir un journal venu de l’ancienne adresse');
  const ici = etatInitial(), venu = etatInitial();
  ici.pages.push(page('2026-02-01', 'Ici seulement'), page('2026-02-02', 'Version d’ici'), page('2026-02-03', 'Pareille'));
  venu.pages.push(page('2026-02-02', 'Version venue', { humeur: 'super' }), page('2026-02-03', 'Pareille'), page('2026-02-04', 'Venue seulement', { humeur: 'bof' }));
  venu.stickers.amanite = 2; venu.profil.pseudo = 'Lou'; ici.petales = 5; venu.petales = 3;
  const reunir = () => S.appliquerAuJournal(ici, S.changementsPourReunir(ici, venu), { humeurs: true });
  const premier = reunir(), second = reunir();
  noter(!premier.refuses.length && ici.pages.length === 4 && ici.pages.find(p => p.date === '2026-02-04').humeur === 'bof', 'les pages s’ajoutent, avec leurs humeurs');
  noter(ici.pages.find(p => p.date === '2026-02-02').texte === 'Version d’ici' && ici.copies.length === 1 && ici.copies[0].contenu.texte === 'Version venue', 'une page écrite des deux côtés est gardée en deux versions');
  noter(ici.stickers.amanite === 2 && ici.petales === 5 && ici.profil.pseudo === 'Lou', 'la collection se réunit');
  noter(!second.copies && ici.copies.length === 1 && ici.pages.length === 4, 'recommencer ne double rien');
} catch (e) {
  echecs++;
  console.log('ÉCHEC  le test s’est arrêté : ' + (e.stack || e.message));
} finally {
  try { await un.serveur.supprimerCompte(); console.log('\nCompte de test supprimé.'); }
  catch (e) { echecs++; console.log('\nÉCHEC  le compte de test n’a pas pu être supprimé : ' + e.message); }
}

console.log(echecs ? `${echecs} vérification(s) en échec.` : 'Tout est conforme : le journal passe d’un téléphone à l’autre sans rien perdre.');
console.log('Pense à désactiver « Allow anonymous sign-ins ».');
process.exit(echecs ? 1 : 0);
