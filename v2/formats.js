// Yori · la forme attendue de chaque chose du journal.
//
// Tout ce qui entre dans l'app passe ici avant d'être utilisé : le journal rangé sur le téléphone,
// ce qui revient de la sauvegarde, et les cadeaux reçus par un lien. Un identifiant est un identifiant,
// un nombre est un nombre, une date est une date. Les textes sont gardés tels quels, au caractère près :
// c'est l'affichage qui s'occupe de les écrire comme du texte.
// Un journal normal ressort identique ; seul ce qui n'a pas la bonne forme est remis d'aplomb ou écarté.
// Un champ inconnu (ajouté par une version plus récente de l'app) est gardé, et n'est jamais affiché.
// Le même fichier sert dans l'app et dans les tests (Node).
(function (racine) {
  'use strict';

  /* ---------- LES BRIQUES ---------- */
  const objet = v => (v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null);
  const liste = v => (Array.isArray(v) ? v : []);
  const reserve = k => k in {}; // « constructor », « __proto__ »… ne sont jamais des noms de chez nous
  const motif = re => v => typeof v === 'string' && re.test(v) && !reserve(v);

  const estId = motif(/^[a-z0-9_]{1,40}$/);                      // un visuel, une humeur, une écriture…
  const estClePhoto = motif(/^[a-z0-9]{6,40}$/);                 // même règle que le serveur
  const estCle = motif(/^[A-Za-z0-9_.:-]{1,64}$/);               // même règle que le serveur
  const estMois = motif(/^\d{4}-\d{2}$/);
  const estCouverture = motif(/^(coll:)?[a-z0-9_]{1,40}$/);
  const estSticker = v => typeof v === 'string' && (v === 'texte:bloc' || /^(washi|carte):[a-z0-9_]{1,40}$/.test(v)
    || (/^(photo|perso):/.test(v) && estClePhoto(v.slice(6))) || estId(v));
  const estDate = v => {
    const m = typeof v === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (!m) return false;
    const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3]));
    return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[3];
  };

  const texte = v => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
  const booleen = v => !!v;
  const nombre = (min, max, defaut) => v => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : defaut);
  const entier = v => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1e9, Math.max(0, Math.floor(v))) : v === true ? 1 : 0);
  const ou = (bon, defaut) => v => (bon(v) ? v : defaut);
  const seulement = bon => v => liste(v).filter(bon);

  // Recopie un objet : chaque champ connu passe par son contrôle (« undefined » veut dire : à écarter).
  function fiche(source, champs) {
    const r = {};
    Object.keys(source).forEach(k => {
      if (reserve(k)) return;
      const v = Object.prototype.hasOwnProperty.call(champs, k) ? champs[k](source[k]) : source[k];
      if (v !== undefined) r[k] = v;
    });
    return r;
  }
  // Un dictionnaire dont toutes les clés et toutes les valeurs ont la même forme.
  const dictionnaire = (bonneCle, valeur) => v => {
    const r = {};
    Object.keys(objet(v) || {}).forEach(k => { if (!bonneCle(k)) return; const x = valeur(v[k]); if (x !== undefined) r[k] = x; });
    return r;
  };
  const trace = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h.toString(36); };

  /* ---------- UNE PAGE ---------- */
  const STICKER = {
    x: nombre(-1, 2, .5), y: nombre(-1, 2, .5), s: nombre(.02, 8, 1), r: nombre(-1e6, 1e6, 0),
    t: texte, q: texte, w: nombre(.1, 1.5, .62), k: nombre(.3, 5, 1),
    p: ou(estId, 'caveat'), e: ou(estId, null), f: ou(estId, 'nu'), a: v => (v === 'c' ? 'c' : 'g'), m: v => (v ? 1 : undefined),
  };
  function sticker(s, rang) {
    if (!objet(s) || !estSticker(s.id)) return null;
    const r = { x: .5, y: .5, s: 1, r: 0, ...fiche(s, STICKER) };
    r.uid = estCle(s.uid) ? s.uid : `s${rang}`;
    return r;
  }
  const stickers = v => liste(v).map(sticker).filter(Boolean);
  const PAGE = {
    fond: ou(estId, 'coton'), texte, humeur: ou(estId, null), stickers, police: ou(estId, 'caveat'), encre: ou(estId, null),
    taille: nombre(.5, 2, 1), fit: nombre(.2, 1, 1), projet: ou(estId, undefined), auto: v => (v ? true : undefined), masque: v => (v ? true : undefined),
  };
  // « date » : celle sous laquelle la sauvegarde l'a rangée, si l'on en vient.
  function page(p, date) {
    if (!objet(p)) return null;
    const d = date === undefined ? p.date : date;
    if (!estDate(d)) return null;
    return { texte: '', stickers: [], ...fiche(p, PAGE), date: d };
  }

  /* ---------- UNE LETTRE, UNE VERSION MISE DE CÔTÉ ---------- */
  function lettre(l, cle) {
    if (!objet(l)) return null;
    const id = cle !== undefined ? cle : typeof l.id === 'number' ? String(l.id) : l.id;
    const ecrite = estDate(l.ecrite) ? l.ecrite : estDate(l.arrive) ? l.arrive : '2026-12-01';
    return {
      ...fiche(l, {}), id: estCle(id) ? id : `l${trace(texte(l.texte))}`, ecrite, arrive: estDate(l.arrive) ? l.arrive : ecrite,
      texte: texte(l.texte), ouverte: estDate(l.ouverte) ? l.ouverte : !!l.ouverte,
    };
  }
  function copie(x, cle) {
    if (!objet(x) || (x.de !== 'page' && x.de !== 'lettre')) return null;
    const c = cle !== undefined ? cle : x.cle;
    const ref = texte(x.ref);
    const contenu = x.de === 'page' ? page(x.contenu, ref) : lettre(x.contenu, estCle(ref) ? ref : undefined);
    if (!estCle(c) || !contenu) return null;
    return { cle: c, de: x.de, ref: x.de === 'page' ? ref : contenu.id, le: estDate(x.le) ? x.le : '2026-12-01', contenu };
  }

  /* ---------- LA COLLECTION, LES RÉGLAGES ---------- */
  const tirage = t => (objet(t) && estId(t.id) ? {
    ...fiche(t, {}), type: t.type === 'fond' ? 'fond' : 'sticker', id: t.id,
    rarete: t.rarete === 'rare' || t.rarete === 'legendaire' ? t.rarete : 'commun', nouveau: !!t.nouveau, petales: entier(t.petales),
  } : null);
  const perso = x => (objet(x) && estClePhoto(x.cle) ? fiche(x, { nom: texte, date: ou(estDate, undefined) }) : null);
  function cadeau(c) {
    if (!objet(c) || (c.t !== 's' && c.t !== 'f') || !estId(c.i) || !motif(/^[A-Za-z0-9_-]{1,40}$/)(c.n)) return null;
    return { t: c.t, i: c.i, d: texte(c.d).slice(0, 20), n: c.n };
  }
  const vue = v => (objet(v) ? { n: entier(v.n), le: ou(estDate, null)(v.le) } : undefined);
  const oui = ['onboardingFini', 'premiereOuverte', 'refuse', 'mineure', 'consentHumeur', 'sansSouvenirs', 'sansCartes', 'rappelPropose', 'lettreProposee',
    'sauvegardeProposee', 'sauvegardeProposee2', 'installerPropose', 'navigateurVu', 'copiesAVoir'];
  const PROFIL = {
    ...Object.fromEntries(oui.map(k => [k, booleen])),
    pseudo: texte, etape: ou(estId, null), intention: ou(estId, null), rappel: ou(motif(/^\d{1,2}:\d{2}$/), null), annee: v => (entier(v) || null),
    visite: ou(estDate, undefined), retour: ou(estDate, undefined), pauseVue: ou(estDate, undefined),
    video: ou(motif(/^[a-z0-9_-]{1,40}$/), undefined), listeAttente: ou(estId, undefined), votePlus: ou(estId, undefined),
    vues: dictionnaire(estId, vue),
  };
  const combien = dictionnaire(estId, entier);
  const ETAT = {
    stickers: combien, fonds: combien, inspirations: combien, ateliers: combien,
    petales: entier, plus: booleen,
    derniereEnveloppe: ou(estDate, null),
    dernierTirage: v => liste(v).map(tirage).filter(Boolean),
    pages: v => liste(v).map(p => page(p)).filter(Boolean),
    lettres: v => liste(v).map(l => lettre(l)).filter(Boolean),
    copies: v => liste(v).map(x => copie(x)).filter(Boolean),
    persos: v => liste(v).map(perso).filter(Boolean),
    profil: v => fiche(objet(v) || {}, PROFIL),
    bonus: v => ({ semaine: null, dispo: 0, ...fiche(objet(v) || {}, { semaine: ou(estCle, null), dispo: entier }) }),
    collectionsFinies: seulement(estId),
    cadeauxRecus: seulement(motif(/^[A-Za-z0-9_-]{1,40}$/)),
    cadeauEnAttente: cadeau,
    carteDuJour: v => (objet(v) && estDate(v.date) && estId(v.id) ? { date: v.date, id: v.id } : null),
    decouvertes: dictionnaire(motif(/^(sticker|fond):((perso|carte):)?[a-z0-9_]{1,40}$/), ou(estDate, undefined)),
    carnet: v => fiche(objet(v) || {}, { nom: texte, couv: ou(estCouverture, 'terracotta'), gagnees: seulement(estCouverture) }),
    projet: v => fiche(objet(v) || {}, { etapes: dictionnaire(estId, ou(estDate, undefined)), recompense: booleen, ferme: booleen }),
    rituels: dictionnaire(motif(/^[A-Za-z0-9_]{1,40}$/), v => (estDate(v) || estMois(v) || estId(v) ? v : undefined)),
  };
  // Le journal entier du téléphone, ou l'élément « etat » de la sauvegarde : seuls les champs présents sont revus.
  const etat = e => fiche(objet(e) || {}, ETAT);

  /* ---------- CE QUI REVIENT DE LA SAUVEGARDE ---------- */
  const cleValide = (genre, cle) => (genre === 'page' ? estDate(cle) : genre === 'etat' ? cle === 'etat' : (genre === 'lettre' || genre === 'copie') && estCle(cle));
  // Le contenu d'un élément, remis en forme ; null s'il n'y a rien d'utilisable.
  function element(genre, cle, contenu) {
    if (!cleValide(genre, cle) || !objet(contenu)) return null;
    if (genre === 'page') return page(contenu, cle);
    if (genre === 'lettre') return lettre(contenu, cle);
    if (genre === 'etat') return etat(contenu);
    const x = copie(contenu, cle);
    return x && { de: x.de, ref: x.ref, le: x.le, contenu: x.contenu }; // la clé est rangée à côté, pas dedans
  }

  /* ---------- LES PHOTOS ---------- */
  // Une photo reste une photo : jamais un fichier d'un autre type que le navigateur ouvrirait comme une page.
  const photo = blob => (/^image\/(jpeg|png|webp)$/.test(blob.type) ? blob : new Blob([blob], { type: 'image/jpeg' }));

  racine.YoriFormats = { etat, page, lettre, copie, cadeau, element, cleValide, photo, estDate, estId };
})(typeof window !== 'undefined' ? window : globalThis);
