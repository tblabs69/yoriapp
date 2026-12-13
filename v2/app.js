(() => {
  'use strict';
  // Un journal intime ne s'affiche jamais à l'intérieur d'une autre page.
  if (window.top !== window.self) {
    document.body.innerHTML = '<p style="padding:24px;text-align:center"><a href="https://getyori.app/app/" target="_blank" rel="noopener">Ouvrir Yori</a></p>';
    return;
  }
  // Juste après une mise à jour, le navigateur peut servir l'ancienne page avec le nouveau script :
  // on recharge une fois la page à jour plutôt que de démarrer à moitié.
  if (!document.getElementById('ecran-lecture') || !(window.YORI_DATA || {}).ateliers || !window.YoriFormats || !window.YoriDemenagement) {
    try {
      if (!sessionStorage.getItem('yori.maj34')) {
        sessionStorage.setItem('yori.maj34', '1');
        fetch(location.href, { cache: 'reload' }).catch(() => {}).finally(() => location.reload());
      }
    } catch { /* rien */ }
    return;
  }
  const D = window.YORI_DATA;
  const F = window.YoriFormats;

  // Yori n'a plus qu'une adresse. À l'ancienne (GitHub), on accompagne le journal vers la nouvelle (voir demenagement.js).
  const DEM = window.YoriDemenagement;
  const ANCIENNE_ADRESSE = location.origin === DEM.ANCIENNE;
  const ADRESSE_APP = ANCIENNE_ADRESSE ? DEM.APP : location.origin + location.pathname; // celle des liens que l'on partage
  const ARRIVEE = !ANCIENNE_ADRESSE && new URLSearchParams(location.search).get('arrivee') === '1';

  // L'adresse ne transporte que la vidéo d'origine (?v=), un cadeau (?cadeau=) et quelques réglages. On se connecte
  // uniquement en recopiant son code dans l'app : tout le reste est effacé de l'adresse, sans être lu.
  function nettoyerAdresse() {
    const q = new URLSearchParams(location.search), gardes = ['v', 'cadeau', 'outils', 'comptes'];
    const enTrop = [...q.keys()].filter(k => !gardes.includes(k));
    if (!enTrop.length && !location.hash && !/#$/.test(location.href)) return;
    enTrop.forEach(k => q.delete(k));
    const reste = q.toString();
    try { history.replaceState(null, '', location.pathname + (reste ? '?' + reste : '')); } catch { /* rien */ }
  }
  nettoyerAdresse();
  window.addEventListener('hashchange', nettoyerAdresse);

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const STOCKAGE = 'yori.v2';
  // Les raccourcis de test (pages d'exemple, rouvrir une enveloppe…) ne sont pas pour les utilisatrices :
  // ils n'apparaissent qu'après avoir ouvert l'app une fois avec ?outils=1 (et disparaissent avec ?outils=0).
  const OUTILS_DE_TEST = (() => {
    try {
      const q = new URLSearchParams(location.search).get('outils');
      if (q === '1') localStorage.setItem('yori.outils', '1');
      if (q === '0') localStorage.removeItem('yori.outils');
      return localStorage.getItem('yori.outils') === '1';
    } catch { return false; }
  })();

  // Le serveur de Yori (Supabase). La clé ci-dessous est la clé publique : elle permet d'ajouter une adresse
  // à la liste d'attente, un vote ou un compteur, jamais de lire quoi que ce soit.
  const SERVEUR = { url: 'https://evjrfgwwmbmaszwdsong.supabase.co', cle: 'sb_publishable_soMdgMRZLMmKKYaq452gGQ_LJMFXKsw' };

  const RARETES = {
    commun: { nom: 'Commun', couleur: 'var(--commun)' },
    rare: { nom: 'Rare', couleur: 'var(--rare)' },
    legendaire: { nom: 'Légendaire', couleur: 'var(--legendaire)' },
  };
  const ORDRE_RARETE = { commun: 0, rare: 1, legendaire: 2 };

  const FLEUR = `<svg viewBox="0 0 24 24">${[0, 72, 144, 216, 288].map(a => `<ellipse cx="12" cy="6.6" rx="3.5" ry="4.9" transform="rotate(${a} 12 12)"/>`).join('')}<circle cx="12" cy="12" r="2.1" fill="#fff" opacity=".55"/></svg>`;
  const PETALE = `<svg viewBox="0 0 24 24"><path d="M12 21.5C6.8 18.6 4 14.6 4 10.4 4 6.3 7.4 3 11 3.6l1 2.2 1-2.2c3.6-.6 7 2.7 7 6.8 0 4.2-2.8 8.2-8 11.1z"/></svg>`;
  const FLECHE = `<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>`;
  const CRAYON = `<svg viewBox="0 0 24 24"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/></svg>`;

  // Un nom de fichier du catalogue : lettres, chiffres et tiret bas, rien d'autre.
  const nomFichier = id => String(id).replace(/[^a-z0-9_]/g, '');
  const imgSticker = id => `assets/stickers/${nomFichier(id)}.webp`;
  const imgFond = id => `assets/fonds/${nomFichier(id)}.webp`;
  const sticker = id => D.stickers.find(s => s.id === id);
  const fond = id => D.fonds.find(f => f.id === id);
  const inspiration = id => D.inspirations.find(c => c.id === id);
  const imgInspiration = id => `assets/cartes/${nomFichier(id)}.svg`;
  const humeur = id => D.humeurs.find(h => h.id === id);
  // Règle de l'app : tout ce qui vient du journal, de la sauvegarde ou d'un lien passe par « echappe » (un texte,
  // un identifiant) ou par « nb » (un nombre) avant d'entrer dans du HTML, même si formats.js l'a déjà contrôlé.
  const nb = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const echappe = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- DATES ---------- */
  const isoDe = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const aujourdhui = () => isoDe(new Date());
  const dateDe = iso => { const [a, m, j] = iso.split('-').map(Number); return new Date(a, m - 1, j); };
  const dateLongue = iso => dateDe(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const dateCourte = iso => dateDe(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  const hachage = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  // La question de la carte tirée aujourd'hui passe devant les amorces habituelles.
  const amorceDu = iso => {
    const c = etat.carteDuJour && etat.carteDuJour.date === iso && inspiration(etat.carteDuJour.id);
    return c ? c.question : D.amorces[hachage(iso) % D.amorces.length];
  };

  /* ---------- ÉTAT ---------- */
  const etatInitial = () => ({
    stickers: { sakura: 1, onigiri: 1, joie: 1 },
    fonds: { coton: 1, ligne: 1, grid: 1 },
    petales: 0,
    plus: false,
    derniereEnveloppe: null,
    dernierTirage: [],
    pages: [],
    profil: profilInitial(),
    bonus: { semaine: null, dispo: 0 },   // enveloppe bonus de la semaine
    collectionsFinies: [],
    cadeauxRecus: [],
    cadeauEnAttente: null,
    inspirations: {},   // cartes d'inspiration : id -> nombre de fois reçue
    carteDuJour: null,  // { date, id } : sa question guide la page du jour
    persos: [],         // stickers créés à partir de photos : { cle, nom, date }
    lettres: [],        // lettres à soi-même : { id, ecrite, arrive, texte, ouverte }
    decouvertes: {},    // 'sticker:id' ou 'fond:id' -> date de la première fois
    copies: [],         // versions mises de côté quand une page a changé sur deux appareils
    carnet: { nom: '', couv: 'terracotta', gagnees: [] },   // le nom et la couverture du journal
    projet: { etapes: {}, recompense: false, ferme: false }, // « Mes premiers souvenirs » : étape -> date de la page
    ateliers: {},       // collection -> nombre de paliers déjà annoncés
    rituels: {},        // { dimanche, mois, bilan } : la dernière fois, pour ne proposer qu'une fois
  });
  function profilInitial() {
    return { onboardingFini: false, etape: null, premiereOuverte: false, refuse: false, annee: null, mineure: false, pseudo: '', intention: null, rappel: null, consentHumeur: false };
  }
  let etat;
  try { etat = Object.assign(etatInitial(), F.etat(JSON.parse(localStorage.getItem(STOCKAGE)))); }
  catch { etat = etatInitial(); }
  etat.profil = Object.assign(profilInitial(), etat.profil || {});
  etat.bonus = Object.assign({ semaine: null, dispo: 0 }, etat.bonus || {});
  etat.collectionsFinies = etat.collectionsFinies || [];
  etat.cadeauxRecus = etat.cadeauxRecus || [];
  etat.lettres = etat.lettres || [];
  etat.inspirations = etat.inspirations || {};
  etat.persos = etat.persos || [];
  etat.decouvertes = etat.decouvertes || {};
  etat.copies = etat.copies || []; // versions mises de côté quand une page a changé sur deux appareils
  function completerEtat() { // les nouveautés arrivent aussi dans les journaux commencés avant elles
    etat.carnet = Object.assign({ nom: '', couv: 'terracotta', gagnees: [] }, etat.carnet || {});
    etat.projet = Object.assign({ etapes: {}, recompense: false, ferme: false }, etat.projet || {});
    etat.ateliers = etat.ateliers || {};
    etat.rituels = etat.rituels || {};
  }
  completerEtat();
  etat.pages = (etat.pages || []).filter(p => (p.texte || '').trim() || (p.stickers || []).length || p.humeur);
  // Un visuel retiré du catalogue ne doit rien casser : on nettoie ce qui y fait encore référence.
  (() => {
    const stickersConnus = new Set(D.stickers.map(x => x.id)), fondsConnus = new Set(D.fonds.map(x => x.id));
    Object.keys(etat.stickers).forEach(id => { if (!stickersConnus.has(id)) delete etat.stickers[id]; });
    Object.keys(etat.fonds).forEach(id => { if (!fondsConnus.has(id)) delete etat.fonds[id]; });
    etat.dernierTirage = (etat.dernierTirage || []).filter(t => (t.type === 'fond' ? fondsConnus : stickersConnus).has(t.id));
    etat.pages.forEach(p => {
      if (!fondsConnus.has(p.fond)) p.fond = 'coton';
      p.stickers = (p.stickers || []).filter(x => (x.id.startsWith('washi:') && D.washis.some(w => 'washi:' + w.id === x.id)) || x.id === 'texte:bloc' || x.id.startsWith('photo:') || x.id.startsWith('perso:') || (x.id.startsWith('carte:') && !!inspiration(x.id.slice(6))) || stickersConnus.has(x.id));
    });
  })();
  const sauverIci = () => { try { localStorage.setItem(STOCKAGE, JSON.stringify(etat)); } catch { /* mode privé : on continue sans */ } };
  // Chaque enregistrement sur le téléphone prévient la sauvegarde en ligne, s'il y en a une (voir plus bas).
  let apresSauver = null;
  const sauver = () => { sauverIci(); if (apresSauver) apresSauver(); };

  /* ---------- CE QU'IL Y A SUR UNE PAGE ---------- */
  // Un bloc de texte est rangé avec les stickers : il se déplace, se tourne et se sauvegarde comme eux.
  // { id: 'texte:bloc', t: texte, q: question au-dessus, w: largeur, k: taille, p: écriture, e: encre, f: papier, a: alignement, m: titre de modèle }
  const estBloc = id => id === 'texte:bloc';
  const blocEcrit = s => !!(s.t || '').trim();
  const blocsDe = p => p.stickers.filter(s => estBloc(s.id));
  const decosDe = p => p.stickers.filter(s => !estBloc(s.id));
  // Tout le texte d'une page, blocs compris, de haut en bas (sans les titres posés par un modèle).
  const texteDe = p => [p.texte, ...blocsDe(p).filter(s => !s.m).sort((a, b) => a.y - b.y).map(s => s.t || '')].map(t => t.trim()).filter(Boolean).join('\n');
  const remplie = p => !!(p.texte.trim() || p.stickers.some(s => !estBloc(s.id) || (blocEcrit(s) && !s.m)));
  // Une vraie création : elle a écrit, décoré ou ajouté quelque chose elle-même. Un collage posé tout seul
  // à la sortie de l'enveloppe (page.auto) reste une page commencée, pas une page créée.
  const creee = p => remplie(p) && !p.auto;
  // Les questions sans réponse et les titres posés sur une page restée vide s'en vont au moment de ranger.
  function nettoyerPage(p) {
    p.stickers = p.stickers.filter(s => !estBloc(s.id) || blocEcrit(s));
    if (!remplie(p)) p.stickers = p.stickers.filter(s => !estBloc(s.id));
    return p;
  }

  /* ---------- PHOTOS ---------- */
  // Les photos vivent à part, dans IndexedDB (le localStorage serait vite plein). Une page ne garde que leur clé.
  const estPhoto = id => id.startsWith('photo:');
  const estPerso = id => id.startsWith('perso:');   // sticker créé par l'utilisatrice
  const estCarte = id => id.startsWith('carte:');   // carte d'inspiration
  const estCatalogue = id => !id.includes(':');     // sticker de la collection
  const clePhoto = id => id.slice(6);               // même longueur pour photo:, perso: et carte:
  const photosURL = new Map();
  const basePhotos = new Promise((ok, ko) => {
    try {
      const req = indexedDB.open('yori-photos', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('photos');
      req.onsuccess = () => ok(req.result);
      req.onerror = () => ko(req.error);
    } catch (e) { ko(e); }
  });
  basePhotos.catch(() => {});
  async function enregistrerPhoto(cle, brut) {
    const blob = F.photo(brut);
    const db = await basePhotos;
    await new Promise((ok, ko) => {
      const tx = db.transaction('photos', 'readwrite');
      tx.objectStore('photos').put(blob, cle);
      tx.oncomplete = ok;
      tx.onerror = () => ko(tx.error);
    });
    photosURL.set(cle, URL.createObjectURL(blob));
  }
  // Au démarrage : on charge les photos des pages, et on oublie celles qu'aucune page n'utilise plus.
  async function chargerPhotos() {
    const utilisees = new Set(etat.pages.flatMap(p => p.stickers.filter(x => estPhoto(x.id) || estPerso(x.id)).map(x => clePhoto(x.id))));
    etat.persos.forEach(x => utilisees.add(x.cle));
    (etat.copies || []).forEach(c => { if (c.de === 'page' && c.contenu) (c.contenu.stickers || []).forEach(x => { if (estPhoto(x.id) || estPerso(x.id)) utilisees.add(clePhoto(x.id)); }); });
    const db = await basePhotos;
    await new Promise(ok => {
      const tx = db.transaction('photos', 'readwrite');
      const req = tx.objectStore('photos').openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (!c) return;
        if (utilisees.has(c.key)) photosURL.set(c.key, URL.createObjectURL(F.photo(c.value)));
        else c.delete();
        c.continue();
      };
      tx.oncomplete = ok;
      tx.onerror = ok;
    });
  }

  /* ---------- COMPTER LES RETOURS ---------- */
  // Des compteurs anonymes, jamais le contenu des pages ni de quoi reconnaître quelqu'un (voir mesure.js).
  // Rien ne part depuis une copie d'essai, avec les outils de test, ou si le navigateur demande de ne pas suivre.
  const MESURE_ICI = ['getyori.app', 'www.getyori.app', 'tblabs69.github.io'].includes(location.hostname)
    && !OUTILS_DE_TEST && !/\/essai\//.test(location.pathname)
    && !navigator.globalPrivacyControl && navigator.doNotTrack !== '1';
  const mesure = window.YoriMesure ? window.YoriMesure.creer({
    lire: () => JSON.parse(localStorage.getItem('yori.mesure')),
    ecrire: v => localStorage.setItem('yori.mesure', JSON.stringify(v)),
    aujourdhui, actif: MESURE_ICI,
    envoyer: (semaine, etapes, profil) => fetch(`${SERVEUR.url}/rest/v1/rpc/compter_etapes`, {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
      headers: { apikey: SERVEUR.cle, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_semaine: semaine, p_etapes: etapes, p_profil: profil }),
    }).then(r => { if (!r.ok) throw new Error('refus ' + r.status); }),
  }) : null;
  // La première fois que quelque chose est essayé (une photo, une lettre, un bloc de texte…).
  const suivre = nom => { try { if (mesure) mesure.essai(nom); } catch { /* rien */ } };
  // Un niveau d'usage du jour : 'collection' (une enveloppe), 'creation' (une page), 'attachement' (relire, une lettre, un récap).
  const noterNiveau = niveau => { try { if (mesure) mesure.noter(niveau); } catch { /* rien */ } };

  /* ---------- PETITS OUTILS UI ---------- */
  let minuterieToast;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('visible');
    clearTimeout(minuterieToast);
    minuterieToast = setTimeout(() => t.classList.remove('visible'), 2200);
  }

  let focusAvantFeuille = null, surFermeture = null;
  const prevenirFermeture = () => { const g = surFermeture; surFermeture = null; if (g) g(); };
  function ouvrirFeuille(html, monter, { fermeture = null } = {}) {
    prevenirFermeture();
    surFermeture = fermeture;
    const f = $('#feuille');
    if (!f.classList.contains('visible')) focusAvantFeuille = document.activeElement;
    $('#feuille-contenu').innerHTML = html;
    $('#voile').classList.add('visible');
    f.classList.add('visible');
    f.inert = false;
    f.scrollTop = 0;
    if (monter) monter($('#feuille-contenu'));
    const premier = f.querySelector('button:not([disabled]), input, [tabindex="0"]');
    if (premier) premier.focus({ preventScroll: true });
  }
  function fermerFeuille() {
    const f = $('#feuille');
    const etaitOuverte = f.classList.contains('visible');
    prevenirFermeture();
    $('#voile').classList.remove('visible');
    f.classList.remove('visible');
    f.inert = true;
    if (etaitOuverte && focusAvantFeuille && document.contains(focusAvantFeuille)) focusAvantFeuille.focus({ preventScroll: true });
    focusAvantFeuille = null;
  }
  $('#feuille').inert = true;
  $('#voile').addEventListener('click', fermerFeuille);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#feuille').classList.contains('visible')) fermerFeuille(); });

  function vibrer(ms) {
    try { if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; navigator.vibrate && navigator.vibrate(ms); } catch { /* rien */ }
  }

  /* ---------- RENDU D'UNE PAGE ---------- */
  function stylePage(el, page) {
    const pol = D.polices.find(p => p.id === page.police) || D.polices[0];
    const enc = D.encres.find(e => e.id === page.encre);
    el.style.setProperty('--police', pol.famille);
    el.style.setProperty('--fac', pol.taille);
    el.style.setProperty('--taille', page.taille || 1);
    el.style.setProperty('--fit', page.fit || 1);
    if (enc) el.style.setProperty('--encre-page', enc.couleur);
    else el.style.removeProperty('--encre-page');
  }

  function rendrePage(page, pw, { editable = false } = {}) {
    const f = fond(page.fond) || D.fonds[0];
    const el = document.createElement('div');
    el.className = 'page' + (f.sombre ? ' sombre' : '') + (f.marge ? ' marge' : ''); // marge : le texte évite la bordure du fond
    el.style.setProperty('--pw', pw + 'px');
    el.style.backgroundImage = `url(${imgFond(f.id)})`;
    stylePage(el, page);
    const h = humeur(page.humeur);
    el.innerHTML = `
      <div class="p-date">${dateLongue(page.date)}</div>
      ${h ? `<div class="p-humeur" style="--c:${h.couleur}">${h.nom}</div>` : ''}
      ${editable
        ? `<textarea class="p-texte" aria-label="Le texte de ma page" placeholder="${echappe(blocsDe(page).length ? '' : amorceDu(page.date))}" spellcheck="false">${echappe(page.texte)}</textarea>`
        : `<div class="p-texte">${echappe(page.texte)}</div>`}
      <div class="p-stickers"></div>`;
    const couche = $('.p-stickers', el);
    page.stickers.forEach(s => { if (editable || !estBloc(s.id) || blocEcrit(s)) couche.appendChild(rendreSticker(s, editable)); });
    return el;
  }

  const estWashi = id => id.startsWith('washi:');
  const visuelWashi = id => `<div class="washi w-${nomFichier(id.replace('washi:', ''))}"></div>`;

  const oracleHTML = c => !c ? '' : `<div class="oracle"><img src="${imgInspiration(c.id)}" alt=""><span${c.nom.length > 13 ? ' class="long"' : ''}>${c.nom}</span></div>`;
  const nomDe = id => {
    if (estBloc(id)) return 'Bloc de texte';
    if (estWashi(id)) return (D.washis.find(w => 'washi:' + w.id === id) || {}).nom;
    if (estPhoto(id)) return 'Photo';
    if (estCarte(id)) return (inspiration(clePhoto(id)) || {}).nom;
    if (estPerso(id)) return (etat.persos.find(x => x.cle === clePhoto(id)) || { nom: 'Mon sticker' }).nom;
    return (sticker(id) || {}).nom;
  };

  // Les papiers d'un bloc de texte, et la couleur du texte quand aucune encre n'est choisie.
  const PAPIERS_BLOC = {
    nu: { nom: 'Sans papier' }, creme: { nom: 'Crème', fond: '#FFFBF4', encre: '#2F2721' }, rose: { nom: 'Rose', fond: '#F8DDE1', encre: '#4A2A31' },
    sauge: { nom: 'Sauge', fond: '#DDE8D8', encre: '#2F3F2C' }, kraft: { nom: 'Kraft', fond: '#D9BC98', encre: '#3A2A1C' }, nuit: { nom: 'Nuit', fond: '#34406A', encre: '#F7EFE4' },
  };
  function reglerBloc(el, s) {
    const pol = D.polices.find(p => p.id === s.p) || D.polices[0], enc = D.encres.find(e => e.id === s.e), pap = PAPIERS_BLOC[s.f] || PAPIERS_BLOC.nu;
    el.style.setProperty('--bw', nb(s.w) || .62);
    const couleur = enc ? enc.couleur : pap.encre;
    return `<div class="bloc${pap.fond ? ' papier' : ''}${s.a === 'c' ? ' centre' : ''}" style="--bp:${pol.famille};--bf:${pol.taille};--bk:${nb(s.k) || 1};${pap.fond ? `background:${pap.fond};` : ''}${couleur ? `color:${couleur}` : ''}">${s.q ? `<div class="bloc-q">${echappe(s.q)}</div>` : ''}<div class="bloc-t${blocEcrit(s) ? '' : ' attente'}">${blocEcrit(s) ? echappe(s.t) : 'Touche pour écrire'}</div></div>`;
  }

  function rendreSticker(s, editable) {
    const el = document.createElement('div');
    el.className = 'p-sticker' + (estBloc(s.id) ? ' p-bloc' : '') + (estWashi(s.id) ? ' p-washi' : '') + (estPhoto(s.id) ? ' p-photo' : '') + (estPerso(s.id) ? ' p-perso' : '') + (estCarte(s.id) ? ' p-carte' : '');
    el.dataset.uid = s.uid;
    if (editable) {
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', `${echappe(nomDe(s.id) || 'Sticker')} : flèches pour déplacer, + et − pour la taille, R pour tourner, Suppr pour retirer`);
    }
    const url = (estPhoto(s.id) || estPerso(s.id)) && photosURL.get(clePhoto(s.id));
    const visuel = estBloc(s.id) ? reglerBloc(el, s)
      : estWashi(s.id) ? visuelWashi(s.id)
      : estPhoto(s.id) ? `<div class="polaroid">${url ? `<img src="${echappe(url)}" alt="">` : '<span class="photo-attente"></span>'}</div>`
      : estPerso(s.id) ? (url ? `<img src="${echappe(url)}" alt="">` : '<span class="photo-attente"></span>')
      : estCarte(s.id) ? oracleHTML(inspiration(clePhoto(s.id)))
      : `<img src="${imgSticker(s.id)}" alt=""${editable ? '' : ' loading="lazy" decoding="async"'}>`;
    el.innerHTML = visuel + (editable ? `
      <button class="poignee suppr" type="button" aria-label="Retirer"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg></button>
      ${estBloc(s.id) ? `<button class="poignee ecrire" type="button" aria-label="Modifier le texte">${CRAYON}</button>` : ''}
      <span class="poignee tourne" aria-label="Tourner et agrandir"><svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v4h-4"/></svg></span>` : '');
    placerSticker(el, s);
    return el;
  }
  function placerSticker(el, s) {
    el.style.left = (s.x * 100) + '%';
    el.style.top = (s.y * 100) + '%';
    el.style.transform = `translate(-50%, -50%) rotate(${s.r}deg) scale(${s.s})`;
    $$('.poignee', el).forEach(p => { p.style.transform = `scale(${1 / s.s})`; });
  }

  /* ---------- NAVIGATION ---------- */
  let ecranCourant = 'accueil';
  const ECRANS_ONBOARDING = ['onboarding', 'ouverture', 'editeur', 'moment', 'recap', 'decoupe', 'lecture'];
  function aller(nom) {
    if (!etat.profil.onboardingFini && !ECRANS_ONBOARDING.includes(nom)) return;
    $$('.ecran').forEach(e => { const actif = e.id === 'ecran-' + nom; e.classList.toggle('actif', actif); e.inert = !actif; });
    $$('.nav').forEach(n => { n.classList.toggle('actif', n.dataset.cible === nom); n.setAttribute('aria-current', n.dataset.cible === nom ? 'page' : 'false'); });
    const navCachee = ECRANS_ONBOARDING.includes(nom);
    $('#barre-nav').classList.toggle('cachee', navCachee);
    $('#barre-nav').inert = navCachee;
    ecranCourant = nom;
    fermerFeuille();
    if (nom === 'accueil') rendreAccueil();
    if (nom === 'journal') rendreJournal();
    if (nom === 'collection') rendreCollection();
    if (nom === 'plus') rendrePlus();
    const e = $('#ecran-' + nom);
    if (e) e.scrollTop = 0;
  }
  $$('.nav').forEach(n => n.addEventListener('click', () => aller(n.dataset.cible)));

  /* ---------- ACCUEIL ---------- */
  function salut() {
    const h = new Date().getHours();
    const nom = etat.profil.pseudo ? ` ${etat.profil.pseudo}` : '';
    if (h < 5 || h >= 23) return `Encore debout${nom} ?`;
    if (h < 12) return `Bonjour${nom}.`;
    if (h < 18) return `Bel après-midi${nom}.`;
    return `Bonsoir${nom}.`;
  }
  // Une phrase sous le bonjour, selon l'heure et ce qui est déjà fait aujourd'hui.
  function petitMot(pageFaite) {
    const h = new Date().getHours();
    if (pageFaite) return h >= 18 || h < 5 ? 'Ta page du jour est faite. Douce soirée.' : 'Ta page du jour est faite. Belle journée à toi.';
    if (h < 5 || h >= 23) return 'Trois lignes avant de dormir ?';
    if (h < 12) return 'Ta page t’attend, quand tu veux.';
    if (h < 18) return 'Un moment à garder aujourd’hui ?';
    return 'Le bon moment pour raconter ta journée.';
  }
  const enveloppeDispo = () => etat.derniereEnveloppe !== aujourdhui();

  /* ---------- ENVELOPPE ---------- */
  // Papier prune, filet doré, cachet à fleur, doublure fleurie. Fermée : le rabat est baissé. Avec la classe
  // « ouvre », le cachet part, le rabat se lève et ce qu'elle contient sort : trois cartes de dos, ou une lettre.
  // Les dégradés et le motif servent à toutes les enveloppes de la page : on les pose une seule fois.
  document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute;stroke:none" aria-hidden="true"><defs>
    <pattern id="yo-fleurs" width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(18)"><rect width="34" height="34" fill="#F6C6CC"/><g fill="#C98A2B"><circle cx="9" cy="5.6" r="3"/><circle cx="12.6" cy="8.3" r="3"/><circle cx="11.2" cy="12.4" r="3"/><circle cx="6.8" cy="12.4" r="3"/><circle cx="5.4" cy="8.3" r="3"/><circle cx="26" cy="25" r="1.6"/></g><circle cx="9" cy="9.3" r="1.9" fill="#F6C6CC"/></pattern>
    <linearGradient id="yo-poche" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8E2F4C"/><stop offset="1" stop-color="#74213C"/></linearGradient>
    <linearGradient id="yo-rabat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A53A5A"/><stop offset="1" stop-color="#8A2B48"/></linearGradient>
    <radialGradient id="yo-or" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#F6D58A"/><stop offset=".55" stop-color="#D9A441"/><stop offset="1" stop-color="#A87420"/></radialGradient>
  </defs></svg>`);
  const PETALES = (rx, ry, d) => [0, 72, 144, 216, 288].map(a => `<ellipse cy="${-d}" rx="${rx}" ry="${ry}" transform="rotate(${a})"/>`).join('');
  const CACHET = (() => { // un bord de cire irrégulier
    const pts = [];
    for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, r = 31 + 1.9 * Math.sin(a * 7) + 1.3 * Math.sin(a * 4 + 1); pts.push(`${(200 + r * Math.cos(a)).toFixed(1)} ${(264 + r * Math.sin(a)).toFixed(1)}`); }
    return `M${pts.join('L')}Z`;
  })();
  function dessinEnveloppe(contenu = 'cartes') {
    const RABAT = 'M50 150H350Q364 152 354 162L214 274Q200 285 186 274L46 162Q36 152 50 150Z';
    const dedans = contenu === 'lettre'
      ? `<g class="env-sort env-feuille"><rect x="72" y="172" width="256" height="170" rx="8" fill="#FFFBF4" stroke="#E9DCC8"/><path d="M98 204h120M98 226h204M98 248h180" stroke="#D8C7B0" stroke-width="5" stroke-linecap="round"/></g>`
      : [0, 1, 2].map(i => `<g class="env-sort c${i}"><rect x="148" y="176" width="104" height="146" rx="11" fill="#FFFBF4" stroke="#E2CDB0"/><rect x="155" y="183" width="90" height="132" rx="7" fill="#F3E0C9"/><circle cx="200" cy="249" r="27" fill="#FFF7EC"/><g transform="translate(200 249)" fill="#E0637A">${PETALES(6, 7.6, 8.6)}</g></g>`).join('');
    return `<div class="enveloppe"><svg class="env" viewBox="0 0 400 400" aria-hidden="true">
      <ellipse cx="200" cy="367" rx="150" ry="12" fill="#2b0d16" opacity=".18"/>
      <rect x="40" y="150" width="320" height="210" rx="12" fill="#57172C"/>
      <g class="env-rabat-leve"><path d="M50 150H350Q364 148 354 138L214 34Q200 24 186 34L46 138Q36 148 50 150Z" fill="#8A2B48"/><path d="M62 150H338L210 50Q200 43 190 50Z" fill="url(#yo-fleurs)"/></g>
      <rect x="52" y="150" width="296" height="90" fill="url(#yo-fleurs)"/>
      ${dedans}
      <path d="M40 162Q40 152 48 158L200 272 40 352Z" fill="#84294A"/><path d="M360 162Q360 152 352 158L200 272 360 352Z" fill="#7A2542"/>
      <path d="M46 354L186 248Q200 238 214 248L354 354Q350 360 342 360H58Q50 360 46 354Z" fill="url(#yo-poche)"/><path d="M48 353L186 249Q200 239 214 249L352 353" fill="none" stroke="#E2B25C" stroke-width="2"/>
      <g class="env-rabat"><path d="${RABAT}" fill="#3a0f1c" opacity=".3" transform="translate(0 6)"/><path d="${RABAT}" fill="url(#yo-rabat)"/><path d="M57 158L190 264Q200 272 210 264L343 158" fill="none" stroke="#E2B25C" stroke-width="2.4"/></g>
      <g class="env-cachet"><path d="${CACHET}" fill="#3a0f1c" opacity=".35" transform="translate(0 5)"/><path d="${CACHET}" fill="url(#yo-or)"/><circle cx="200" cy="264" r="22.500" fill="#C08A2E"/><circle cx="200" cy="265.300" r="22" fill="#DDAA4A"/><g transform="translate(200 264)"><g fill="#A87420" transform="translate(0 1.400)">${PETALES(5.6, 7, 8.4)}</g><g fill="#F9E3AC">${PETALES(5.4, 6.800, 8.4)}</g><circle r="3.400" fill="#A87420"/></g></g>
    </svg></div>`;
  }

  function miniTirage(t) {
    const estFond = t.type === 'fond', r = RARETES[t.rarete] || RARETES.commun;
    return `<div class="mini${estFond ? ' fond' : ''}" style="--c:${r === RARETES.commun ? 'transparent' : r.couleur}">
      <img src="${estFond ? imgFond(t.id) : imgSticker(t.id)}" alt=""></div>`;
  }

  let jourAffiche = null;
  function rendreAccueil() {
    const iso = aujourdhui();
    jourAffiche = iso;
    const page = etat.pages.find(p => p.date === iso && remplie(p));
    $('#accueil-date').textContent = dateLongue(iso);
    $('#accueil-salut').textContent = salut();
    const commencee = page && !creee(page); // un collage posé tout seul, qui attend sa touche
    $('#accueil-mot').textContent = petitMot(!!page && !commencee);
    rendreRetour();

    // 1. L'enveloppe du jour, seulement si elle attend d'être ouverte
    const zoneEnv = $('#accueil-enveloppe');
    if (enveloppeDispo()) {
      zoneEnv.innerHTML = `
        <button class="enveloppe-carte dispo" id="btn-enveloppe" type="button">
          <span class="badge-nouveau">Nouvelle</span>
          <div class="scene-mini">${dessinEnveloppe()}</div>
          <h2 class="titre-2">Ton enveloppe du jour</h2>
          <p class="discret">${D.cartesParEnveloppe} cartes à découvrir. Une nouvelle chaque jour, offerte.</p>
        </button>`;
      $('#btn-enveloppe').addEventListener('click', lancerOuverture);
    } else zoneEnv.innerHTML = '';

    // 2. La page du jour, en grand
    const zonePage = $('#accueil-page');
    if (page) {
      zonePage.innerHTML = `
        <div class="carte page-grande">
          <button class="pg-page" id="btn-page-jour" type="button" aria-label="Continuer ma page du jour"></button>
          <div class="pg-texte">
            <p class="surtitre">Aujourd'hui</p>
            <h2 class="titre-2">${commencee ? 'Ta page est commencée' : 'Ta page du jour'}</h2>
            <p class="discret">${commencee ? 'Il lui manque ta touche : un mot, une photo, un sticker déplacé.' : decosDe(page).length ? pluriel(decosDe(page).length, 'décoration') : 'Rangée dans ton journal'}</p>
            <div class="pg-actions">
              <button class="bouton petit" id="btn-page-continuer" type="button">Continuer</button>
              <button class="partager" id="btn-page-partager" type="button" aria-label="Partager ma page du jour">${ICONE_PARTAGE}</button>
            </div>
          </div>
        </div>`;
      $('#btn-page-jour').appendChild(rendrePage(page, $('#app').clientWidth <= 340 ? 104 : 128)); // même seuil que .pg-page dans styles.css
      $('#btn-page-jour').addEventListener('click', () => ouvrirEditeur(iso));
      $('#btn-page-continuer').addEventListener('click', () => ouvrirEditeur(iso));
      $('#btn-page-partager').addEventListener('click', () => partagerPage(page));
    } else {
      zonePage.innerHTML = `
        <button class="carte page-du-jour" id="btn-page-jour" type="button">
          <div class="page-vide">${CRAYON}</div>
          <div>
            <h2 class="titre-2">Écrire ma page</h2>
            <p class="amorce">${echappe(amorceDu(iso))}</p>
          </div>
          <span class="fleche">${FLECHE}</span>
        </button>`;
      $('#btn-page-jour').addEventListener('click', () => ouvrirEditeur(iso));
    }
    // Après minuit, la journée à raconter est souvent celle d'hier.
    const hier = jourDecale(0, 1), pageHier = pageDu(hier);
    if (new Date().getHours() < 5 && !(pageHier && creee(pageHier))) {
      zonePage.insertAdjacentHTML('beforeend', '<button class="lien raconter-hier" id="btn-hier" type="button">Raconter plutôt la journée d’hier</button>');
      $('#btn-hier').addEventListener('click', () => ouvrirEditeur(hier));
    }

    rendreProjet();
    rendreRituel();
    rendreLettreAccueil();
    rendreSuggestion();
    rendreSouvenir();
    rendreRecapAccueil();
    rendreMois();
    verifierBonusSemaine();
    rendreBonus();
  }

  let moisVu = 0; // 0 : ce mois-ci, -1 : le mois d'avant…
  function rendreMois() {
    const z = $('#accueil-mois');
    z.innerHTML = htmlMois();
    $$('[data-jour]', z).forEach(b => b.addEventListener('click', () => {
      const p = pageDu(b.dataset.jour);
      if (p && remplie(p) && p.date !== aujourdhui()) ouvrirLecture(p); else ouvrirEditeur(b.dataset.jour);
    }));
    $$('[data-mois]', z).forEach(b => b.addEventListener('click', () => {
      moisVu += Number(b.dataset.mois);
      rendreMois();
      const meme = $(`[data-mois="${b.dataset.mois}"]`, z);
      if (meme && !meme.disabled) meme.focus({ preventScroll: true });
    }));
  }

  // Un jour passé resté vide se touche aussi : on peut raconter hier, ou la semaine dernière.
  function htmlMois() {
    const auj = new Date(), iso = aujourdhui();
    const vu = new Date(auj.getFullYear(), auj.getMonth() + moisVu, 1);
    const an = vu.getFullYear(), mois = vu.getMonth();
    const nbJours = new Date(an, mois + 1, 0).getDate();
    const decalage = (vu.getDay() + 6) % 7; // lundi en premier
    const pagesDuMois = etat.pages.filter(p => { const d = dateDe(p.date); return d.getFullYear() === an && d.getMonth() === mois; });
    const parJour = Object.fromEntries(pagesDuMois.map(p => [dateDe(p.date).getDate(), p]));
    const nomMois = vu.toLocaleDateString('fr-FR', an === auj.getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' });
    const premiere = etat.pages.map(p => p.date).sort()[0] || iso;
    const peutReculer = isoDe(vu).slice(0, 7) > premiere.slice(0, 7);

    let cases = '';
    ['L', 'M', 'M', 'J', 'V', 'S', 'D'].forEach(l => { cases += `<div class="jour" style="background:none;color:var(--encre-3)">${l}</div>`; });
    for (let i = 0; i < decalage; i++) cases += '<div></div>';
    for (let j = 1; j <= nbJours; j++) {
      const p = parJour[j], jour = isoDe(new Date(an, mois, j));
      const h = p && humeur(p.humeur);
      const classes = ['jour'];
      if (p) classes.push('ecrit');
      if (jour > iso) classes.push('futur');
      if (jour === iso) classes.push('aujourdhui');
      if (p && !h) classes.push('sans-humeur');
      cases += jour <= iso
        ? `<button type="button" class="${classes.join(' ')}" data-jour="${jour}" style="${h ? `background:${h.couleur}` : ''}" aria-label="${p ? 'Ouvrir' : 'Écrire'} la page du ${dateLongue(jour)}">${j}</button>`
        : `<div class="${classes.join(' ')}">${j}</div>`;
    }
    const n = pagesDuMois.filter(remplie).length;
    const carte = etat.rituels.mois === isoDe(vu).slice(0, 7) && inspiration(etat.rituels.carteMois);
    const legende = pagesDuMois.some(p => p.humeur) ? `<div class="legende-humeurs">${D.humeurs.map(h => `<span style="--c:${h.couleur}">${h.nom}</span>`).join('')}</div>` : '';
    return `
      <div class="carte">
        <div class="mois-entete">
          <button type="button" class="mois-fleche prec" data-mois="-1" aria-label="Mois précédent" ${peutReculer ? '' : 'disabled'}>${FLECHE}</button>
          <div><h2 class="titre-2" style="text-transform:capitalize">${nomMois}</h2>
          <span class="discret">${n === 0 ? (moisVu ? 'Pas de page ce mois-là' : 'Ton mois commence ici') : n === 1 ? '1 page' : n + ' pages'}</span></div>
          <button type="button" class="mois-fleche" data-mois="1" aria-label="Mois suivant" ${moisVu < 0 ? '' : 'disabled'}>${FLECHE}</button>
        </div>
        <div class="mois-grille">${cases}</div>
        ${legende}
        ${carte ? `<p class="discret carte-du-mois">Ta carte du mois : <b>${carte.nom}</b>. ${carte.question}</p>` : ''}
        <p class="discret mois-aide">Un jour manqué ? Touche-le pour le raconter.</p>
      </div>`;
  }

  // Passé minuit (ou au retour sur l'app), l'accueil se met à jour tout seul.
  function verifierJour() {
    if (jourVisite && jourVisite !== aujourdhui()) noterVisite();
    if (ecranCourant === 'accueil' && jourAffiche !== aujourdhui()) rendreAccueil();
  }
  setInterval(verifierJour, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) verifierJour(); });
  window.addEventListener('pageshow', verifierJour);

  /* ---------- TIRAGE ---------- */
  function tirerRarete() {
    const x = Math.random() * 100;
    if (x < D.chances.legendaire) return 'legendaire';
    if (x < D.chances.legendaire + D.chances.rare) return 'rare';
    return 'commun';
  }
  // Dans une rareté, ce qui manque a 3 fois plus de chances de sortir (annoncé dans « Voir les chances »).
  // opts.nouveautes : uniquement ce qui manque (première enveloppe).
  function tirer(opts = {}) {
    const res = [];
    const dejaVus = { stickers: { ...etat.stickers }, fonds: { ...etat.fonds } };
    const choisir = (pool, vus) => {
      const manquants = pool.filter(x => !vus[x.id]);
      if (opts.nouveautes && manquants.length) pool = manquants;
      const poids = pool.map(x => (vus[x.id] ? 1 : 3));
      let r = Math.random() * poids.reduce((a, b) => a + b, 0);
      for (let k = 0; k < pool.length; k++) { r -= poids[k]; if (r < 0) return pool[k]; }
      return pool[pool.length - 1];
    };
    for (let i = 0; i < D.cartesParEnveloppe; i++) {
      const rarete = tirerRarete();
      const type = Math.random() < 0.75 ? 'sticker' : 'fond';
      const pool = (type === 'sticker' ? D.stickers : D.fonds).filter(x => x.rarete === rarete);
      const choix = choisir(pool, type === 'sticker' ? dejaVus.stickers : dejaVus.fonds);
      const cle = type === 'sticker' ? 'stickers' : 'fonds';
      const nouveau = !dejaVus[cle][choix.id];
      dejaVus[cle][choix.id] = (dejaVus[cle][choix.id] || 0) + 1;
      res.push({ type, id: choix.id, rarete, nouveau, petales: nouveau ? 0 : D.petalesParDoublon[rarete] });
    }
    return res.sort((a, b) => ORDRE_RARETE[a.rarete] - ORDRE_RARETE[b.rarete]); // le meilleur en dernier
  }
  const noterDecouverte = (type, id) => { const k = `${type}:${id}`; if (!etat.decouvertes[k]) etat.decouvertes[k] = aujourdhui(); };
  function appliquerTirage(res, bonus) {
    res.forEach(t => {
      const cle = t.type === 'sticker' ? 'stickers' : 'fonds';
      if (!etat[cle][t.id]) noterDecouverte(t.type, t.id);
      etat[cle][t.id] = (etat[cle][t.id] || 0) + 1;
      etat.petales += t.petales;
    });
    if (bonus) etat.bonus.dispo = Math.max(0, etat.bonus.dispo - 1);
    else { etat.derniereEnveloppe = aujourdhui(); etat.dernierTirage = res; }
    sauver();
  }

  /* ---------- OUVERTURE ---------- */
  let ouverture = null;

  // Première enveloppe : au moins une carte rare, annoncée à l'écran.
  function tirerPremiere() {
    const res = tirer({ nouveautes: true });
    if (res.some(t => t.rarete !== 'commun')) return res;
    const deja = new Set(res.map(t => t.id));
    let rares = D.stickers.filter(s => s.rarete === 'rare' && !etat.stickers[s.id] && !deja.has(s.id));
    if (!rares.length) rares = D.stickers.filter(s => s.rarete === 'rare');
    const choix = rares[Math.floor(Math.random() * rares.length)];
    const nouveau = !etat.stickers[choix.id];
    res[res.length - 1] = { type: 'sticker', id: choix.id, rarete: 'rare', nouveau, petales: nouveau ? 0 : D.petalesParDoublon.rare };
    return res.sort((a, b) => ORDRE_RARETE[a.rarete] - ORDRE_RARETE[b.rarete]);
  }

  function lancerOuverture(options = {}) {
    if (ouverture) clearTimeout(ouverture.minuterie);
    const res = options.premiere ? tirerPremiere() : tirer();
    if (options.premiere) { etat.profil.premiereOuverte = true; }
    appliquerTirage(res, options.bonus); // acquis même si on ferme en cours de route
    noterNiveau('collection');
    const collectionsFinies = verifierCollections(), paliers = verifierPaliers();
    const carte = options.premiere ? null : tirerInspiration();
    res.forEach(t => { const i = new Image(); i.src = t.type === 'fond' ? imgFond(t.id) : imgSticker(t.id); });
    ouverture = { res, carte, index: 0, phase: 'enveloppe', onboarding: !!options.onboarding, collections: collectionsFinies, paliers };
    $('#ouverture-fermer').hidden = !!options.onboarding;

    const ecran = $('#ecran-ouverture');
    ecran.classList.remove('halo');
    $('#ouverture-scene').innerHTML = `<div class="rayons" id="rayons"></div>${dessinEnveloppe()}`;
    $('#ouverture-plateau').innerHTML = res.map(() => '<div class="emplacement"></div>').join('');
    $('#ouverture-plateau').classList.remove('discret-plateau');
    $('#ouverture-bas').innerHTML = `<button class="lien" id="btn-chances-ouv" type="button">Voir les chances</button>`;
    $('#btn-chances-ouv').addEventListener('click', montrerChances);
    consigne(options.bonus ? 'Ton enveloppe bonus' : 'Touche l’enveloppe', options.premiere ? `${D.cartesParEnveloppe} cartes, dont une rare offerte` : `${D.cartesParEnveloppe} cartes à l'intérieur`);
    aller('ouverture');

    const env = $('#ouverture-scene .enveloppe');
    rendreActivable(env, 'Ouvrir l\u2019enveloppe');
    setTimeout(() => env.focus({ preventScroll: true }), 300);
    env.addEventListener('click', () => {
      if (ouverture.phase !== 'enveloppe') return;
      ouverture.phase = 'anim';
      env.classList.add('ouvre');
      vibrer(15);
      consigne('');
      setTimeout(() => env.classList.add('part'), 1450);
      setTimeout(() => { env.remove(); montrerPile(); }, 1880);
    });
  }

  function consigne(texte, petit) {
    const c = $('#ouverture-consigne');
    c.innerHTML = texte ? `${texte}${petit ? `<small>${petit}</small>` : ''}` : '';
  }

  function montrerPile() {
    const pile = document.createElement('div');
    pile.className = 'pile';
    // on empile à l'envers : la carte 0 est au-dessus
    for (let i = ouverture.res.length - 1; i >= 0; i--) {
      const t = ouverture.res[i];
      const place = document.createElement('div');
      place.className = 'place-carte';
      place.style.cssText = `position:absolute;inset:0;transform:rotate(${(i % 2 ? 1 : -1) * i * 2.2}deg) translateY(${i * 6}px)`;
      place.innerHTML = carteHTML(t);
      const carte = $('.tirage', place);
      carte.classList.add('entre');
      carte.style.animationDelay = (ouverture.res.length - 1 - i) * 90 + 'ms';
      // l'animation d'entrée garderait la main sur transform et bloquerait le retournement
      carte.addEventListener('animationend', ev => {
        if (ev.animationName === 'entre') { carte.classList.remove('entre'); carte.style.animationDelay = ''; }
        if (ev.animationName === 'tremble') carte.classList.remove('tremble');
      });
      carte.addEventListener('click', () => toucherCarte(i, place));
      rendreActivable(carte, 'Retourner la carte');
      pile.appendChild(place);
    }
    $('#ouverture-scene').appendChild(pile);
    focusCarteDuDessus();
    ouverture.phase = 'cartes';
    consigne(ouverture.onboarding ? 'Touche une carte pour la retourner' : 'Touche pour retourner', `1 / ${ouverture.res.length}`);
  }

  // Un élément qui se touche doit aussi s'activer au clavier (Entrée / Espace).
  function rendreActivable(el, label) {
    el.setAttribute('role', 'button');
    el.tabIndex = 0;
    el.setAttribute('aria-label', label);
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
  }
  function focusCarteDuDessus() {
    const p = $$('#ouverture-scene .place-carte');
    const c = p.length && $('.tirage', p[p.length - 1]);
    if (c) setTimeout(() => c.focus({ preventScroll: true }), 50);
  }

  function carteHTML(t) {
    const info = t.type === 'sticker' ? sticker(t.id) : fond(t.id);
    const r = RARETES[t.rarete];
    const statut = t.nouveau ? '<div class="statut nouveau">Nouveau</div>' : `<div class="statut">Déjà à toi · +${nb(t.petales)} pétales</div>`;
    return `
      <div class="tirage">
        <div class="dos-carte">${FLEUR}<span class="marque">YORI</span></div>
        <div class="face${t.type === 'fond' ? ' fond' : ''}">
          <div class="visuel"><img src="${t.type === 'fond' ? imgFond(t.id) : imgSticker(t.id)}" alt=""></div>
          <div class="legende">
            <span class="etiquette ${t.rarete}" style="--c:${r.couleur}">${r.nom} · ${t.type === 'fond' ? 'Fond' : 'Sticker'}</span>
            <div class="nom">${info.nom}</div>
            ${statut}
          </div>
        </div>
      </div>`;
  }

  // Un toucher par carte : elle se retourne, se laisse admirer, puis se range toute seule.
  // Toucher pendant la pause la range tout de suite.
  const PAUSE_CARTE = { commun: 1100, rare: 1600, legendaire: 2300 };
  const EXPLICATION = {
    commun: ['Un commun', 'Les plus fréquents, et déjà bien jolis.'],
    rare: ['Une rare !', 'Environ une carte sur cinq.'],
    legendaire: ['Légendaire !', 'La plus précieuse : une carte sur vingt.'],
  };
  function toucherCarte(i, place) {
    if (!ouverture || i !== ouverture.index) return;
    if (ouverture.phase === 'vue') { ranger(i, place); return; }
    const t = ouverture.res[i];
    const carte = $('.tirage', place);
    if (ouverture.phase !== 'cartes' || carte.classList.contains('retournee')) return;
    ouverture.phase = 'anim';
    const retourner = () => {
      carte.classList.add('retournee', 'r-' + t.rarete);
      effets(t.rarete);
      const [titre, detail] = EXPLICATION[t.rarete];
      if (ouverture.onboarding) consigne(titre, detail);
      else consigne(RARETES[t.rarete].nom, `${i + 1} / ${ouverture.res.length}`);
      setTimeout(() => { if (ouverture && ouverture.index === i && ouverture.phase === 'anim') ouverture.phase = 'vue'; }, 350);
      ouverture.minuterie = setTimeout(() => ranger(i, place), PAUSE_CARTE[t.rarete] + (ouverture.onboarding ? 700 : 0));
    };
    if (t.rarete === 'legendaire') {
      carte.classList.add('tremble');
      vibrer([20, 40, 20]);
      setTimeout(retourner, 520);
    } else retourner();
  }

  function ranger(i, place) {
    if (!ouverture || ouverture.index !== i || ouverture.rangee === i || !place.isConnected) return;
    ouverture.rangee = i;
    clearTimeout(ouverture.minuterie);
    ouverture.phase = 'anim';
    const t = ouverture.res[i];
    $('.tirage', place).classList.add('vers-plateau');
    $('#ecran-ouverture').classList.remove('halo');
    $('#rayons').classList.remove('visible');
    setTimeout(() => {
      place.remove();
      const emp = $$('#ouverture-plateau > *')[i];
      const tmp = document.createElement('div');
      tmp.innerHTML = miniTirage(t);
      if (emp) emp.replaceWith(tmp.firstElementChild);
      ouverture.index++;
      if (ouverture.index >= ouverture.res.length) { if (ouverture.carte) montrerInspiration(); else montrerBilan(); }
      else {
        ouverture.phase = 'cartes';
        consigne('Touche pour retourner', `${ouverture.index + 1} / ${ouverture.res.length}`);
        focusCarteDuDessus();
      }
    }, 380);
  }

  function effets(rarete) {
    if (rarete === 'commun') { particules(10, ['#EBA9B3', '#F6D3D8', '#FFF']); return; }
    const ecran = $('#ecran-ouverture');
    if (rarete === 'rare') {
      ecran.style.setProperty('--halo', 'rgba(120, 190, 240, .45)');
      ecran.classList.add('halo');
      particules(22, ['#9CCBE8', '#D7EEFA', '#FFF', '#EBA9B3']);
      vibrer(30);
    } else {
      ecran.style.setProperty('--halo', 'rgba(255, 205, 110, .6)');
      ecran.classList.add('halo');
      $('#rayons').classList.add('visible');
      particules(40, ['#F4D27A', '#E1B04A', '#FFF3D0', '#EBA9B3']);
      setTimeout(() => particules(20, ['#F4D27A', '#FFF3D0']), 350);
      vibrer([40, 60, 80]);
    }
  }

  function particules(n, couleurs) {
    const scene = $('#ouverture-scene');
    for (let k = 0; k < n; k++) {
      const p = document.createElement('i');
      p.className = 'particule';
      const angle = Math.random() * Math.PI * 2;
      const dist = 120 + Math.random() * 160;
      p.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
      p.style.setProperty('--dy', Math.sin(angle) * dist + 'px');
      p.style.setProperty('--rot', (Math.random() * 540 - 270) + 'deg');
      p.style.setProperty('--pc', couleurs[k % couleurs.length]);
      p.style.animationDelay = Math.random() * 120 + 'ms';
      const taille = 7 + Math.random() * 8;
      p.style.width = taille + 'px';
      p.style.height = taille * .8 + 'px';
      scene.appendChild(p);
      setTimeout(() => p.remove(), 1600);
    }
  }

  /* ---------- CARTES D'INSPIRATION ---------- */
  // Une enveloppe sur trois en contient une (la toute première arrive avec la deuxième enveloppe).
  // Ce qui manque sort d'abord ; une fois les douze réunies, une carte revient avec sa question.
  function tirerInspiration() {
    if (etat.profil.sansCartes) return null;
    const aucune = !Object.keys(etat.inspirations).length;
    if (!aucune && Math.random() >= D.chanceInspiration) return null;
    const manquantes = D.inspirations.filter(c => !etat.inspirations[c.id]);
    const choix = manquantes.length ? manquantes : D.inspirations;
    const c = choix[Math.floor(Math.random() * choix.length)];
    const nouvelle = !etat.inspirations[c.id];
    if (nouvelle) noterDecouverte('sticker', `carte:${c.id}`);
    etat.inspirations[c.id] = (etat.inspirations[c.id] || 0) + 1;
    etat.carteDuJour = { date: aujourdhui(), id: c.id };
    sauver();
    [imgInspiration(c.id), imgInspiration('dos')].forEach(src => { const i = new Image(); i.src = src; });
    return { ...c, nouvelle };
  }

  function montrerInspiration() {
    const c = ouverture.carte;
    ouverture.phase = 'inspiration';
    $('#ouverture-plateau').classList.add('discret-plateau');
    $('#ouverture-bas').innerHTML = '';
    consigne('Et une carte d’inspiration', 'Touche pour la découvrir');
    const scene = document.createElement('div');
    scene.className = 'inspi';
    scene.innerHTML = `<div class="inspi-carte"><div class="inspi-dos"><img src="${imgInspiration('dos')}" alt=""></div><div class="inspi-face">${oracleHTML(c)}</div></div>
      <p class="inspi-question">${c.question}</p>`;
    $('#ouverture-scene').appendChild(scene);
    const carte = $('.inspi-carte', scene);
    rendreActivable(carte, 'Découvrir la carte d’inspiration');
    setTimeout(() => carte.focus({ preventScroll: true }), 300);
    carte.addEventListener('click', () => {
      if (scene.classList.contains('visible')) return;
      scene.classList.add('visible');
      carte.setAttribute('aria-label', `${c.nom} : ${c.question}`);
      vibrer(20);
      consigne('');
      particules(24, ['#E9C77B', '#FBF0DC', '#EBA9B3']);
      suivre('carte_decouverte', { nouvelle: c.nouvelle ? 'oui' : 'non' });
      setTimeout(() => {
        $('#ouverture-bas').innerHTML = `
          <button class="bouton terracotta plein" id="in-ecrire" type="button">Y répondre dans ma page</button>
          <button class="lien" id="in-plus-tard" type="button">La garder pour plus tard</button>`;
        $('#in-ecrire').addEventListener('click', () => ecrireAvecCarte(c.id));
        $('#in-plus-tard').addEventListener('click', () => { scene.remove(); $('#ouverture-plateau').classList.remove('discret-plateau'); montrerBilan(); });
      }, 900);
    });
  }

  // La carte se colle dans la page du jour et sa question s'ajoute au texte.
  function ecrireAvecCarte(id) {
    const c = inspiration(id);
    const page = etat.pages.find(p => p.date === aujourdhui());
    const dejaLa = page && page.stickers.some(x => x.id === `carte:${id}`);
    ouvrirEditeur(aujourdhui(), dejaLa ? [] : `carte:${id}`);
    const ta = $('textarea', edition.el);
    if (!ta.value.includes(c.question)) {
      ta.value = (ta.value.trim() ? ta.value.replace(/\s*$/, '') + '\n\n' : '') + c.question + '\n';
      edition.page.texte = ta.value;
      marquerCreation();
      ajusterTexte();
      modifie();
    }
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }

  function detailInspiration(id) {
    const c = inspiration(id), n = etat.inspirations[id];
    ouvrirFeuille(`<div class="detail">
        <div class="detail-oracle">${n ? oracleHTML(c) : `<div class="oracle"><img src="${imgInspiration('dos')}" alt=""></div>`}</div>
        <span class="etiquette" style="--c:#C4934A">Carte d'inspiration</span>
        <h3 style="margin-top:6px">${n ? c.nom : 'Encore à découvrir'}</h3>
        ${n ? `<p class="inspi-question sombre">${c.question}</p>${histoire('sticker', `carte:${id}`, 1)}`
            : '<p class="discret">Une enveloppe sur trois contient une carte d’inspiration. Celles qui te manquent sortent en premier.</p>'}
        ${n ? '<div class="actions"><button class="bouton terracotta plein" id="d-ecrire" type="button">Y répondre dans ma page</button></div>' : ''}
      </div>`, el => {
      remplirSouvenirs(el, 'sticker', `carte:${id}`);
      const b = $('#d-ecrire', el);
      if (b) b.addEventListener('click', () => ecrireAvecCarte(id));
    });
  }

  function montrerBilan() {
    ouverture.phase = 'fini';
    consigne('');
    $('#ouverture-plateau').innerHTML = '';
    const res = ouverture.res;
    const petales = res.reduce((s, t) => s + t.petales, 0);
    const stickersTires = res.filter(t => t.type === 'sticker').map(t => t.id);
    const fondTire = [...res].reverse().find(t => t.type === 'fond');
    const bilan = document.createElement('div');
    bilan.className = 'bilan';
    bilan.innerHTML = `
      <h2>Dans ton enveloppe</h2>
      <div class="cartes">${res.map((t, k) => {
        const info = t.type === 'sticker' ? sticker(t.id) : fond(t.id);
        return `<div class="petite-carte${t.type === 'fond' ? ' fond' : ''}" style="--c:${t.rarete === 'commun' ? 'transparent' : RARETES[t.rarete].couleur};animation-delay:${k * 80}ms">
          <div class="img"><img src="${t.type === 'fond' ? imgFond(t.id) : imgSticker(t.id)}" alt=""></div>
          <div class="n">${info.nom}</div>
          <span class="etiquette ${t.rarete}" style="--c:${RARETES[t.rarete].couleur};font-size:10px">${RARETES[t.rarete].nom}</span>
        </div>`;
      }).join('')}</div>
      ${petales ? `<div class="petales-gagnes">${PETALE} +${petales} pétales avec tes doublons</div>` : ''}
      ${ouverture.collections.map(n => `<div class="petales-gagnes">${PETALE} Collection ${n} terminée ! +${PETALES_COLLECTION} pétales</div>`).join('')}
      ${ouverture.onboarding ? '' : ouverture.paliers.slice(0, 2).map(x => `<button type="button" class="palier-gagne" data-coll="${x.c.id}">${textePalier(x)}${FLECHE}</button>`).join('')}`;
    $$('[data-coll]', bilan).forEach(b => b.addEventListener('click', () => feuilleAtelier(b.dataset.coll)));
    $('#ouverture-scene').appendChild(bilan);
    if (ouverture.onboarding) {
      $('#ouverture-bas').innerHTML = '<button class="bouton terracotta plein" id="btn-suite-ob" type="button">Écrire ma première page</button>';
      $('#btn-suite-ob').addEventListener('click', () => onboarding.apresEnveloppe(res));
      return;
    }
    $('#ouverture-bas').innerHTML = `
      <button class="bouton terracotta plein" id="btn-utiliser" type="button">Les coller dans ma page</button>
      <button class="lien" id="btn-voir-coll" type="button">Voir ma collection</button>`;
    $('#btn-utiliser').addEventListener('click', () => {
      const dejaEcrite = etat.pages.some(p => p.date === aujourdhui());
      ouvrirEditeur(aujourdhui(), stickersTires, { auto: true });
      // nouveau fond seulement si la page du jour n'existait pas encore
      if (fondTire && !dejaEcrite) { edition.page.fond = fondTire.id; monterPageEditeur(); modifie(); }
    });
    $('#btn-voir-coll').addEventListener('click', () => aller('collection'));
  }

  $('#ouverture-fermer').addEventListener('click', () => { if (ouverture) { clearTimeout(ouverture.minuterie); ouverture = null; } aller('accueil'); });

  function montrerChances() {
    const c = D.chances;
    ouvrirFeuille(`
      <h3>Les chances de l'enveloppe</h3>
      <p class="discret">Pour chaque carte. Avec ou sans Yori+, tout le monde a les mêmes.</p>
      <table class="table-chances">
        <tr><td><span class="etiquette" style="--c:var(--commun)">Commun</span></td><td>${c.commun} %</td></tr>
        <tr><td><span class="etiquette" style="--c:var(--rare)">Rare</span></td><td>${c.rare} %</td></tr>
        <tr><td><span class="etiquette legendaire">Légendaire</span></td><td>${c.legendaire} %</td></tr>
      </table>
      <p class="discret">Dans chaque rareté, ce qui te manque a trois fois plus de chances de sortir. Une carte sur quatre est un fond, les autres sont des stickers. Si tu tombes sur un doublon, il devient des pétales, et avec les pétales tu choisis ce qui te manque.</p>
      <p class="discret">En plus de ces cartes, une enveloppe sur trois contient une carte d'inspiration, avec une question pour ta page.</p>
      <button class="bouton plein" type="button" id="ok-chances">Compris</button>`,
      el => $('#ok-chances', el).addEventListener('click', fermerFeuille));
  }

  /* ---------- ÉDITEUR ---------- */
  let edition = null; // { page, el, choisi, historique }

  function ouvrirEditeur(iso, aAjouter, opts = {}) {
    const stickersAAjouter = [].concat(aAjouter || []);
    let page = etat.pages.find(p => p.date === iso);
    if (!page) {
      page = { date: iso, fond: 'coton', texte: '', humeur: null, stickers: [], police: 'caveat', encre: null, taille: 1, fit: 1 };
      if (opts.auto) page.auto = true; // collage posé tout seul : voir « creee »
      etat.pages.push(page);
    }
    if (opts.fond && !remplie(page)) page.fond = opts.fond;
    edition = { page, choisi: null, historique: [], onboarding: !!opts.onboarding, amorce: opts.amorce || null };
    $('#editeur-retour').style.visibility = edition.onboarding ? 'hidden' : '';
    if (edition.onboarding) { astuce = 'ecrire'; montrerAstuce('Écris quelques mots. Besoin d’une idée ? Touche Idée, en bas.'); }
    else cacherAstuce();
    $('#editeur-date').textContent = iso === aujourdhui() ? 'Aujourd’hui' : dateCourte(iso);
    aller('editeur');
    monterPageEditeur();
    memoriser();
    const pageCible = page, dejaPoses = page.stickers.length;
    stickersAAjouter.forEach((id, k) => setTimeout(() => {
      if (edition && edition.page === pageCible) ajouterSticker(id, dejaPoses + k);
    }, 250 + k * 140));
    sauver();
  }

  /* historique pour « annuler » */
  function memoriser() {
    const h = edition.historique;
    const instantane = JSON.stringify(edition.page);
    if (h[h.length - 1] === instantane) return;
    h.push(instantane);
    if (h.length > 80) h.shift();
    majAnnuler();
  }
  function majAnnuler() { $('#editeur-annuler').disabled = !edition || edition.historique.length < 2; }
  function annuler() {
    if (minuterieSauvegarde) { // du texte attend encore d'être mémorisé
      clearTimeout(minuterieSauvegarde);
      minuterieSauvegarde = null;
      const ta = $('textarea', edition.el);
      if (ta) edition.page.texte = ta.value;
      memoriser();
    }
    const h = edition.historique;
    if (h.length < 2) return;
    h.pop();
    const precedent = JSON.parse(h[h.length - 1]);
    Object.keys(edition.page).forEach(k => delete edition.page[k]);
    Object.assign(edition.page, precedent);
    edition.choisi = null;
    monterPageEditeur();
    sauver();
    majAnnuler();
  }
  $('#editeur-annuler').addEventListener('click', annuler);

  let minuterieStatut;
  function signalerEnregistre() {
    const s = $('#editeur-statut');
    s.classList.add('visible');
    clearTimeout(minuterieStatut);
    minuterieStatut = setTimeout(() => s.classList.remove('visible'), 1300);
  }
  function modifie() { sauver(); memoriser(); signalerEnregistre(); }
  // Dès le premier geste personnel, la page n'est plus un simple collage automatique.
  function marquerCreation() { if (edition && edition.page.auto) delete edition.page.auto; }

  let minuterieSauvegarde;
  const sauverPlusTard = () => {
    clearTimeout(minuterieSauvegarde);
    minuterieSauvegarde = setTimeout(() => { if (edition) modifie(); else sauver(); }, 600);
  };

  function tailleEditeur() {
    const zone = $('#editeur-zone');
    const w = zone.clientWidth - 28, h = zone.clientHeight - 8;
    return Math.max(160, Math.floor(Math.min(w, h * 9 / 16)));
  }

  function monterPageEditeur() {
    const ancienne = $('#editeur-zone .page');
    const el = rendrePage(edition.page, tailleEditeur(), { editable: true });
    el.id = 'editeur-page';
    ancienne.replaceWith(el);
    edition.el = el;
    const ta = $('textarea', el);
    if (edition.amorce) ta.placeholder = edition.amorce;
    ta.addEventListener('input', () => { edition.page.texte = ta.value; marquerCreation(); ajusterTexte(); sauverPlusTard(); astuceEvenement('texte'); });
    ta.addEventListener('focus', () => choisir(null));
    brancherGestes(el);
    requestAnimationFrame(ajusterTexte);
    if (edition.choisi) choisir(edition.choisi);
  }

  // Le texte se resserre quand il remplit la page, au lieu d'être coupé.
  function ajusterTexte() {
    if (!edition) return;
    const ta = $('textarea', edition.el);
    let fit = 1;
    edition.el.style.setProperty('--fit', fit);
    while (ta.scrollHeight > ta.clientHeight + 2 && fit > 0.7) { // en dessous, on fait défiler le texte
      fit = Math.round((fit - 0.06) * 100) / 100;
      edition.el.style.setProperty('--fit', fit);
    }
    edition.page.fit = fit;
  }
  if (document.fonts) document.fonts.ready.then(() => { if (ecranCourant === 'editeur') ajusterTexte(); });

  window.addEventListener('resize', () => {
    if (ecranCourant !== 'editeur' || !edition) return;
    if (document.activeElement && document.activeElement.tagName === 'TEXTAREA') return; // clavier ouvert : on ne rétrécit pas la page
    edition.el.style.setProperty('--pw', tailleEditeur() + 'px');
  });

  function choisir(uid) {
    edition.choisi = uid;
    $$('.p-sticker', edition.el).forEach(s => s.classList.toggle('choisi', s.dataset.uid === uid));
  }

  // Plusieurs stickers d'un coup (après l'enveloppe) : répartis sur la page au lieu d'être empilés.
  const EMPLACEMENTS = [{ x: .27, y: .6 }, { x: .72, y: .7 }, { x: .4, y: .84 }, { x: .76, y: .42 }, { x: .22, y: .32 }, { x: .62, y: .88 }];
  function ajouterSticker(id, rang) {
    if (rang === undefined) marquerCreation();
    const washi = estWashi(id);
    const place = rang === undefined ? null : EMPLACEMENTS[rang % EMPLACEMENTS.length];
    const s = {
      uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      id,
      x: place ? place.x : 0.35 + Math.random() * 0.3,
      y: place ? place.y : (washi ? 0.2 + Math.random() * 0.6 : 0.45 + Math.random() * 0.25),
      s: place ? 0.85 : 1,
      r: washi ? Math.round(Math.random() * 50 - 25) : Math.round(Math.random() * 16 - 8),
    };
    edition.page.stickers.push(s);
    const el = rendreSticker(s, true);
    el.animate([{ opacity: 0, scale: '1.4' }, { opacity: 1, scale: '1' }], { duration: 260, easing: 'cubic-bezier(.3,1.4,.5,1)' });
    $('.p-stickers', edition.el).appendChild(el);
    choisir(s.uid);
    modifie();
  }

  function brancherGestes(pageEl) {
    const points = new Map();
    let mode = null, depart = null;

    const stickerDe = uid => edition.page.stickers.find(s => s.uid === uid);
    const elDe = uid => $(`.p-sticker[data-uid="${CSS.escape(uid)}"]`, pageEl);
    const centre = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

    function premierPlan(uid) { // passe le sticker au-dessus des autres
      const arr = edition.page.stickers;
      const i = arr.findIndex(s => s.uid === uid);
      if (i < 0 || i === arr.length - 1) return;
      arr.push(arr.splice(i, 1)[0]);
      $('.p-stickers', pageEl).appendChild(elDe(uid));
    }

    function initPincement() {
      const [a, b] = [...points.values()];
      const s = stickerDe(edition.choisi);
      depart = { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), s: s.s, r: s.r };
      mode = 'pincement';
    }

    pageEl.addEventListener('pointerdown', e => {
      if (e.target.closest('.poignee.suppr') || e.target.closest('.poignee.ecrire')) return;
      if (e.target.tagName === 'TEXTAREA' && !edition.choisi) return;

      if (points.size >= 2) return; // un troisième doigt est ignoré
      const poignee = e.target.closest('.poignee.tourne');
      const stEl = e.target.closest('.p-sticker');
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (poignee && stEl) {
        e.preventDefault();
        pageEl.setPointerCapture(e.pointerId);
        const s = stickerDe(stEl.dataset.uid);
        const c = centre(stEl);
        depart = { c, d: Math.hypot(e.clientX - c.x, e.clientY - c.y), a: Math.atan2(e.clientY - c.y, e.clientX - c.x), s: s.s, r: s.r };
        mode = 'tourne';
        return;
      }
      if (points.size === 2 && edition.choisi) {
        e.preventDefault();
        pageEl.setPointerCapture(e.pointerId);
        initPincement();
        return;
      }
      if (stEl) {
        e.preventDefault();
        pageEl.setPointerCapture(e.pointerId);
        if (document.activeElement) document.activeElement.blur();
        const dejaChoisi = edition.choisi === stEl.dataset.uid;
        choisir(stEl.dataset.uid);
        premierPlan(stEl.dataset.uid);
        const s = stickerDe(stEl.dataset.uid);
        const r = pageEl.getBoundingClientRect();
        depart = { px: e.clientX, py: e.clientY, x: s.x, y: s.y, w: r.width, h: r.height, ouvrir: estBloc(s.id) && (dejaChoisi || !blocEcrit(s)) ? s.uid : null };
        mode = 'glisse';
        return;
      }
      // touche dans le vide
      if (edition.choisi) { choisir(null); if (e.target.tagName === 'TEXTAREA') e.preventDefault(); }
      points.delete(e.pointerId);
    });

    pageEl.addEventListener('pointermove', e => {
      if (!points.has(e.pointerId) || !mode) return;
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const s = stickerDe(edition.choisi);
      if (!s) return;
      if (mode === 'glisse') {
        if (Math.hypot(e.clientX - depart.px, e.clientY - depart.py) > 6) { depart.bouge = true; marquerCreation(); }
        s.x = Math.min(1.05, Math.max(-0.05, depart.x + (e.clientX - depart.px) / depart.w));
        s.y = Math.min(1.05, Math.max(-0.05, depart.y + (e.clientY - depart.py) / depart.h));
      } else if (mode === 'tourne') {
        marquerCreation();
        const d = Math.hypot(e.clientX - depart.c.x, e.clientY - depart.c.y);
        const a = Math.atan2(e.clientY - depart.c.y, e.clientX - depart.c.x);
        s.s = Math.min(3, Math.max(0.35, depart.s * d / depart.d));
        s.r = depart.r + (a - depart.a) * 180 / Math.PI;
      } else if (mode === 'pincement' && points.size >= 2) {
        marquerCreation();
        const [a, b] = [...points.values()];
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        s.s = Math.min(3, Math.max(0.35, depart.s * d / depart.d));
        s.r = depart.r + (ang - depart.a) * 180 / Math.PI;
      }
      placerSticker(elDe(s.uid), s);
    });

    const fin = e => {
      if (!points.has(e.pointerId)) return;
      points.delete(e.pointerId);
      if (mode === 'pincement' && points.size === 1 && edition.choisi && stickerDe(edition.choisi)) {
        // un doigt reste : on repart en glisse
        const [p] = [...points.values()];
        const s = stickerDe(edition.choisi);
        const r = pageEl.getBoundingClientRect();
        depart = { px: p.x, py: p.y, x: s.x, y: s.y, w: r.width, h: r.height };
        mode = 'glisse';
        return;
      }
      if (points.size === 0) {
        // Un bloc déjà choisi (ou encore vide) que l'on touche sans le déplacer : on l'écrit.
        const aOuvrir = mode === 'glisse' && depart && !depart.bouge && e.type === 'pointerup' ? depart.ouvrir : null;
        if (mode) astuceEvenement('sticker');
        mode = null;
        modifie();
        if (aOuvrir) feuilleBloc(aOuvrir);
      }
    };
    pageEl.addEventListener('pointerup', fin);
    pageEl.addEventListener('pointercancel', fin);

    pageEl.addEventListener('click', e => {
      const ecrire = e.target.closest('.poignee.ecrire');
      if (ecrire) { feuilleBloc(ecrire.closest('.p-sticker').dataset.uid); return; }
      const suppr = e.target.closest('.poignee.suppr');
      if (!suppr) return;
      const uid = suppr.closest('.p-sticker').dataset.uid;
      edition.page.stickers = edition.page.stickers.filter(s => s.uid !== uid);
      marquerCreation();
      suppr.closest('.p-sticker').remove();
      edition.choisi = null;
      modifie();
    });

    // Clavier : flèches pour déplacer, + / − pour la taille, R pour tourner, Suppr pour retirer
    pageEl.addEventListener('focusin', e => { const st = e.target.closest('.p-sticker'); if (st) choisir(st.dataset.uid); });
    pageEl.addEventListener('keydown', e => {
      const st = e.target.closest('.p-sticker');
      const s = st && stickerDe(st.dataset.uid);
      if (!s) return;
      const pas = e.shiftKey ? 0.05 : 0.015;
      const actions = {
        ArrowLeft: () => { s.x = Math.max(-0.05, s.x - pas); }, ArrowRight: () => { s.x = Math.min(1.05, s.x + pas); },
        ArrowUp: () => { s.y = Math.max(-0.05, s.y - pas); }, ArrowDown: () => { s.y = Math.min(1.05, s.y + pas); },
        '+': () => { s.s = Math.min(3, s.s * 1.08); }, '=': () => { s.s = Math.min(3, s.s * 1.08); }, '-': () => { s.s = Math.max(0.35, s.s / 1.08); },
        r: () => { s.r += 8; }, R: () => { s.r -= 8; },
      };
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); $('.poignee.suppr', st).click(); return; }
      if (e.key === 'Enter' && estBloc(s.id) && e.target === st) { e.preventDefault(); feuilleBloc(s.uid); return; }
      if (e.key === 'Escape') { choisir(null); st.blur(); return; }
      if (!actions[e.key]) return;
      e.preventDefault();
      marquerCreation();
      actions[e.key]();
      placerSticker(st, s);
      sauverPlusTard();
    });

    // molette sur ordinateur : agrandir (ou tourner avec Maj) le sticker choisi
    pageEl.addEventListener('wheel', e => {
      const s = edition.choisi && stickerDe(edition.choisi);
      if (!s) return;
      e.preventDefault();
      if (e.shiftKey) s.r += e.deltaY > 0 ? 4 : -4;
      else s.s = Math.min(3, Math.max(0.35, s.s * (e.deltaY > 0 ? 0.94 : 1.06)));
      placerSticker(elDe(s.uid), s);
      sauverPlusTard();
    }, { passive: false });
  }

  function quitterEditeur(versJournal) {
    clearTimeout(minuterieSauvegarde);
    const p = edition.page;
    nettoyerPage(p);
    if (!remplie(p) && !p.humeur) {
      etat.pages = etat.pages.filter(x => x !== p); // page vide : on ne la garde pas
    }
    sauver();
    edition = null;
    if (creee(p)) apresCreation(p);
    const bonus = verifierBonusSemaine();
    aller(versJournal ? 'journal' : 'accueil');
    if (bonus) setTimeout(() => toast('Trois pages : une enveloppe bonus t’attend'), 700);
  }
  $('#editeur-retour').addEventListener('click', () => quitterEditeur(false));
  $('#editeur-fini').addEventListener('click', () => {
    const page = edition.page;
    const vide = !remplie(page) && !page.humeur;
    const premiere = edition.onboarding;
    if (vide) {
      if (premiere) { toast('Écris quelques mots pour ta première page'); return; }
      quitterEditeur(false);
      return;
    }
    // Un collage encore intact : on l'invite une fois à y mettre sa touche, sans l'obliger.
    if (premiere && page.auto && !edition.invitee) {
      edition.invitee = true;
      montrerAstuce('Ajoute ta touche : un mot, un sticker déplacé. Ou touche encore Terminé, c’est joli aussi.');
      return;
    }
    clearTimeout(minuterieSauvegarde);
    nettoyerPage(page);
    sauver();
    edition = null;
    cacherAstuce();
    if (creee(page)) apresCreation(page);
    montrerMoment(page, { premiere });
  });

  /* ---------- LE MOMENT « PAGE TERMINÉE » ---------- */
  // La page s'affiche en grand ; « Ranger » referme le carnet dessus, avec son sceau.
  function montrerMoment(page, { premiere = false } = {}) {
    aller('moment');
    const ecran = $('#ecran-moment');
    ecran.classList.remove('ferme', 'scelle');
    const H = ecran.clientHeight || innerHeight, W = ecran.clientWidth || innerWidth;
    const pw = Math.floor(Math.max(140, Math.min(W * 0.66, 340, (H - 320) * 9 / 16)));
    $('#moment-scene').innerHTML = `<div class="carnet" style="--pw:${pw}px">
        <div class="carnet-page"></div>
        <div class="carnet-couverture" aria-hidden="true" style="${varsCouverture(etat.carnet.couv)}"><div class="cc-etiquette"><span class="cc-sceau">${marque(Math.round(pw * 0.2))}</span><span class="cc-titre">${premiere ? echappe(nomCarnet()) : echappe(dateLongue(page.date))}</span></div></div>
      </div>`;
    $('.carnet-page', ecran).appendChild(rendrePage(page, pw));
    $('#moment-texte').innerHTML = premiere
      ? '<p class="surtitre">Ta première page</p><h1 class="ob-titre">Regarde ce que tu as créé.</h1>'
      : `<p class="surtitre">${dateLongue(page.date)}</p><h1 class="ob-titre">Ta page est prête.</h1>`;
    $('#moment-bas').innerHTML = `
      <button class="bouton terracotta plein" id="moment-ranger" type="button">Ranger dans mon journal</button>
      <button class="bouton contour plein" id="moment-partager" type="button">Partager en image</button>`;
    petalesMoment(premiere ? 26 : 12);
    $('#moment-partager').addEventListener('click', () => partagerPage(page));
    $('#moment-ranger').addEventListener('click', () => {
      $('#moment-bas').innerHTML = '';
      ecran.classList.add('ferme');
      vibrer(12);
      setTimeout(() => { ecran.classList.add('scelle'); vibrer(25); }, 950);
      setTimeout(() => { $('#moment-texte').innerHTML = `<p class="surtitre">${premiere ? 'Ton journal commence aujourd’hui' : 'C’est fait'}</p><h1 class="ob-titre">Rangée dans ton journal.</h1>`; }, 1000);
      setTimeout(() => {
        if (premiere) { onboarding.apresPage(); return; }
        aller('journal');
        if (verifierBonusSemaine()) setTimeout(() => toast('Trois pages : une enveloppe bonus t’attend'), 600);
      }, 2300);
    });
    setTimeout(() => { const b = $('#moment-ranger'); if (b) b.focus({ preventScroll: true }); }, 400);
  }
  function petalesMoment(n) {
    const ecran = $('#ecran-moment');
    $$('.petale-moment', ecran).forEach(x => x.remove());
    for (let k = 0; k < n; k++) {
      const p = document.createElement('i');
      p.className = 'petale-moment';
      p.style.left = Math.random() * 100 + '%';
      p.style.animationDelay = (Math.random() * 1.4).toFixed(2) + 's';
      p.style.animationDuration = (3.2 + Math.random() * 2.4).toFixed(2) + 's';
      p.style.setProperty('--d', (Math.random() * 80 - 40).toFixed(0) + 'px');
      p.style.setProperty('--t', (6 + Math.random() * 7).toFixed(0) + 'px');
      ecran.appendChild(p);
    }
  }

  $$('.outil').forEach(b => b.addEventListener('click', () => {
    choisir(null);
    const o = b.dataset.outil;
    if (o === 'stickers') feuilleStickers();
    if (o === 'fonds') feuilleFonds();
    if (o === 'ecriture') feuilleEcriture();
    if (o === 'humeur') feuilleHumeur();
    if (o === 'amorce') ajouterAmorce();
    if (o === 'photo') choisirPhoto();
  }));

  // Une photo gratuite par page. Si la page en a déjà une, on propose de la remplacer.
  let photoARemplacer = null;
  const CISEAUX = '<svg viewBox="0 0 24 24"><circle cx="6.5" cy="6.5" r="2.7"/><circle cx="6.5" cy="17.5" r="2.7"/><path d="M8.8 8.1L20 17M8.8 15.9L20 7"/></svg>';
  function choisirPhoto() {
    const deja = edition.page.stickers.find(x => estPhoto(x.id));
    photoARemplacer = null;
    ouvrirFeuille(`<h3>Ajouter une photo</h3>
      <div class="choix-photo">
        <button type="button" class="choix" id="ph-decoupe"><i class="cp-icone">${CISEAUX}</i><span>En faire un sticker<small>Un ticket, une fleur, ton chat : tu l'entoures, il se découpe.</small></span>${FLECHE}</button>
        <button type="button" class="choix" id="ph-polaroid"><i class="cp-icone"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="7" y="7" width="10" height="8" rx="1"/></svg></i><span>${deja ? 'Remplacer mon Polaroïd' : 'La coller en Polaroïd'}<small>${deja ? 'Chaque page garde un Polaroïd.' : 'Dans son cadre blanc, un par page.'}</small></span>${FLECHE}</button>
      </div>`, el => {
      $('#ph-decoupe', el).addEventListener('click', () => { fermerFeuille(); choisirPourDecoupe('editeur'); });
      $('#ph-polaroid', el).addEventListener('click', () => { photoARemplacer = deja ? deja.uid : null; fermerFeuille(); $('#editeur-photo').click(); });
    });
  }
  async function reduirePhoto(fichier) {
    const url = URL.createObjectURL(fichier);
    try {
      const img = await chargerImage(url);
      const k = Math.min(1, 1100 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((ok, ko) => c.toBlob(b => (b ? ok(b) : ko(new Error('photo'))), 'image/jpeg', 0.84));
    } finally { URL.revokeObjectURL(url); }
  }
  $('#editeur-photo').addEventListener('change', async e => {
    const fichier = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!fichier || !edition) return;
    const page = edition.page;
    try {
      const blob = await reduirePhoto(fichier);
      const cle = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      await enregistrerPhoto(cle, blob);
      if (!edition || edition.page !== page) return;
      const existante = photoARemplacer && page.stickers.find(x => x.uid === photoARemplacer);
      if (existante) { existante.id = 'photo:' + cle; monterPageEditeur(); modifie(); }
      else { ajouterSticker('photo:' + cle); const st = page.stickers[page.stickers.length - 1]; st.r = -4; st.s = 1; placerSticker($(`.p-sticker[data-uid="${CSS.escape(st.uid)}"]`, edition.el), st); modifie(); }
      suivre('photo_ajoutee');
    } catch {
      toast('Cette photo n’a pas pu être ajoutée');
    }
    photoARemplacer = null;
  });

  function feuilleStickers() {
    const washis = `<div class="titre-groupe">Masking tape</div>
      <div class="grille-choix washis">${D.washis.map(w => `<button type="button" data-id="washi:${w.id}" aria-label="${echappe(w.nom)}">${visuelWashi('washi:' + w.id)}</button>`).join('')}</div>`;
    const html = D.collections.map(c => {
      const possedes = D.stickers.filter(s => s.collection === c.id && etat.stickers[s.id]);
      if (!possedes.length) return '';
      return `<div class="titre-groupe">${c.nom}</div>
        <div class="grille-choix">${possedes.map(s => `<button type="button" data-id="${s.id}" aria-label="${echappe(s.nom)}"><img src="${imgSticker(s.id)}" alt=""></button>`).join('')}</div>`;
    }).join('');
    const persos = `<div class="titre-groupe">Mes souvenirs</div>
      <div class="grille-choix"><button type="button" class="tuile-creer" id="st-creer">${CISEAUX}<small>Créer</small></button>${[...etat.persos].reverse().map(x => `<button type="button" data-id="perso:${echappe(x.cle)}" aria-label="${echappe(x.nom)}"><img src="${echappe(photosURL.get(x.cle) || '')}" alt=""></button>`).join('')}</div>`;
    const mesCartes = D.inspirations.filter(c => etat.inspirations[c.id]);
    const cartes = mesCartes.length ? `<div class="titre-groupe">Cartes d'inspiration</div>
      <div class="grille-choix cartes">${mesCartes.map(c => `<button type="button" data-id="carte:${c.id}" aria-label="${c.nom}"><img src="${imgInspiration(c.id)}" alt=""></button>`).join('')}</div>` : '';
    ouvrirFeuille(`<h3>Stickers</h3><p class="discret">Touche pour coller, puis fais glisser. La poignée ronde sert à tourner et agrandir.</p>${persos}${washis}${cartes}${html}`, el => {
      $('#st-creer', el).addEventListener('click', () => { fermerFeuille(); choisirPourDecoupe('editeur'); });
      $$('[data-id]', el).forEach(b => b.addEventListener('click', () => { fermerFeuille(); ajouterSticker(b.dataset.id); }));
    });
  }

  function feuilleFonds() {
    const possedes = D.fonds.filter(f => etat.fonds[f.id]);
    ouvrirFeuille(`<h3>Fond de page</h3><p class="discret">${possedes.length} fonds sur ${D.fonds.length} dans ta collection.</p>
      <div class="grille-choix fonds">${possedes.map(f => `<button type="button" data-id="${f.id}" class="${edition.page.fond === f.id ? 'actif' : ''}" aria-label="${echappe(f.nom)}"><img src="${imgFond(f.id)}" alt=""></button>`).join('')}</div>`, el => {
      $$('[data-id]', el).forEach(b => b.addEventListener('click', () => {
        edition.page.fond = b.dataset.id;
        marquerCreation();
        monterPageEditeur();
        modifie();
        $$('[data-id]', el).forEach(x => x.classList.toggle('actif', x === b));
      }));
    });
  }

  function feuilleEcriture() {
    const p = edition.page;
    const taille = p.taille || 1;
    ouvrirFeuille(`<h3>Texte</h3>
      <button type="button" class="choix ajouter-bloc" id="ec-bloc"><i class="cp-icone"><svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="3"/><path d="M8 10h8M8 14h5"/></svg></i><span>Ajouter un bloc de texte<small>Un mot dans un coin, une liste, une légende : tu le places où tu veux.</small></span>${FLECHE}</button>
      <div class="titre-groupe">L'écriture de ma page</div>
      <div class="polices">${D.polices.map(x => `<button type="button" class="police${(p.police || 'caveat') === x.id ? ' actif' : ''}" data-p="${x.id}"><span style="font-family:${x.famille};font-size:${30 * x.taille}px">Aa</span><small>${x.nom}</small></button>`).join('')}</div>
      <div class="titre-groupe">Encre</div>
      <div class="encres">
        <button type="button" class="encre auto${p.encre ? '' : ' actif'}" data-e="">Auto</button>
        ${D.encres.map(x => `<button type="button" class="encre${p.encre === x.id ? ' actif' : ''}" data-e="${x.id}" style="--c:${x.couleur}" aria-label="${x.id}"></button>`).join('')}
      </div>
      <div class="titre-groupe">Taille</div>
      <div class="tailles">
        <button type="button" data-t="-1" ${taille <= 0.8 ? 'disabled' : ''} aria-label="Plus petit">A<sup>−</sup></button>
        <span>${Math.round(taille * 100)} %</span>
        <button type="button" data-t="1" ${taille >= 1.3 ? 'disabled' : ''} aria-label="Plus grand">A<sup>+</sup></button>
      </div>
      <p class="discret" style="margin-top:12px;font-size:13px">Quand la page se remplit, le texte se resserre tout seul.</p>`, el => {
      const appliquer = () => {
        marquerCreation(); stylePage(edition.el, p); ajusterTexte(); modifie(); feuilleEcriture();
        const pol = D.polices.find(x => x.id === (p.police || 'caveat'));
        if (document.fonts && pol) document.fonts.load(`20px ${pol.famille}`).then(() => { if (edition && edition.page === p) { ajusterTexte(); sauver(); } });
      };
      $('#ec-bloc', el).addEventListener('click', () => feuilleBloc(null));
      $$('[data-p]', el).forEach(b => b.addEventListener('click', () => { p.police = b.dataset.p; appliquer(); }));
      $$('[data-e]', el).forEach(b => b.addEventListener('click', () => { p.encre = b.dataset.e || null; appliquer(); }));
      $$('[data-t]', el).forEach(b => b.addEventListener('click', () => {
        p.taille = Math.min(1.3, Math.max(0.8, Math.round(((p.taille || 1) + Number(b.dataset.t) * 0.1) * 10) / 10));
        appliquer();
      }));
    });
  }

  /* ---------- BLOCS DE TEXTE ---------- */
  const LARGEURS_BLOC = [[.4, 'Étroit'], [.62, 'Moyen'], [.86, 'Large']];
  // Le texte s'écrit dans la feuille du bas ; la page suit en direct. Rien à valider : fermer garde tout.
  function feuilleBloc(uid) {
    if (!edition) return;
    const page = edition.page, couche = $('.p-stickers', edition.el);
    let s = uid && page.stickers.find(x => x.uid === uid);
    const neuf = !s;
    if (neuf) {
      const n = blocsDe(page).length;
      s = { uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), id: 'texte:bloc', t: '', x: .5, y: Math.min(.86, .34 + (n % 5) * .13), s: 1, r: 0, w: .62, k: 1, p: page.police || 'caveat', e: page.encre || null, f: 'nu', a: 'g' };
      page.stickers.push(s);
      couche.appendChild(rendreSticker(s, true));
    }
    choisir(null);
    const elBloc = () => $(`.p-sticker[data-uid="${CSS.escape(s.uid)}"]`, couche);
    const actualiser = () => {
      const avant = elBloc(), h1 = avant.offsetHeight, apres = rendreSticker(s, true);
      avant.replaceWith(apres);
      // Le bloc grandit vers le bas : son premier mot reste là où elle l'a posé.
      s.y = Math.min(1, s.y + (apres.offsetHeight - h1) * s.s / 2 / edition.el.clientHeight);
      placerSticker(apres, s);
    };
    const fermeture = () => {
      if (!edition || edition.page !== page) return;
      if (!blocEcrit(s) && !s.q) { page.stickers = page.stickers.filter(x => x !== s); const e = elBloc(); if (e) e.remove(); }
      modifie();
      const ta = $('textarea', edition.el);
      if (ta) ta.placeholder = blocsDe(page).length ? '' : (edition.amorce || amorceDu(page.date));
    };
    const pol = () => D.polices.find(x => x.id === s.p) || D.polices[0];
    ouvrirFeuille(`<h3>${s.q ? echappe(s.q) : 'Mon bloc de texte'}</h3>
      <label class="invisible" for="bl-texte">Mon texte</label>
      <textarea class="lettre-champ bloc-champ" id="bl-texte" maxlength="800" placeholder="Écris ici">${echappe(s.t)}</textarea>
      <div class="titre-groupe">Papier</div>
      <div class="papiers-bloc" role="radiogroup" aria-label="Papier du bloc">${Object.entries(PAPIERS_BLOC).map(([id, x]) => `<button type="button" role="radio" aria-checked="${(s.f || 'nu') === id}" data-f="${id}" style="${x.fond ? `background:${x.fond};color:${x.encre}` : ''}" aria-label="${x.nom}">Aa</button>`).join('')}</div>
      <div class="titre-groupe">Écriture</div>
      <div class="polices">${D.polices.map(x => `<button type="button" class="police" data-p="${x.id}"><span style="font-family:${x.famille};font-size:${26 * x.taille}px">Aa</span><small>${x.nom}</small></button>`).join('')}</div>
      <div class="encres"><button type="button" class="encre auto" data-e="">Auto</button>${D.encres.map(x => `<button type="button" class="encre" data-e="${x.id}" style="--c:${x.couleur}" aria-label="Encre ${x.id}"></button>`).join('')}</div>
      <div class="titre-groupe">Mise en page</div>
      <div class="choix-ligne" role="group" aria-label="Largeur">${LARGEURS_BLOC.map(([v, n]) => `<button type="button" data-w="${v}">${n}</button>`).join('')}</div>
      <div class="bloc-reglages">
        <div class="choix-ligne" role="group" aria-label="Alignement"><button type="button" data-a="g">À gauche</button><button type="button" data-a="c">Centré</button></div>
        <div class="tailles"><button type="button" data-t="-1" aria-label="Plus petit">A<sup>−</sup></button><button type="button" data-t="1" aria-label="Plus grand">A<sup>+</sup></button></div>
      </div>
      <button class="bouton terracotta plein" id="bl-ok" type="button">C'est bon</button>
      <button class="lien" id="bl-retirer" type="button">Retirer ce bloc</button>`, el => {
      const champ = $('#bl-texte', el);
      const marquer = () => {
        champ.style.fontFamily = pol().famille;
        $$('[data-f]', el).forEach(b => b.setAttribute('aria-checked', String(b.dataset.f === (s.f || 'nu'))));
        $$('[data-p]', el).forEach(b => b.classList.toggle('actif', b.dataset.p === (s.p || 'caveat')));
        $$('[data-e]', el).forEach(b => b.classList.toggle('actif', b.dataset.e === (s.e || '')));
        $$('[data-w]', el).forEach(b => b.classList.toggle('actif', Number(b.dataset.w) === (s.w || .62)));
        $$('[data-a]', el).forEach(b => b.classList.toggle('actif', b.dataset.a === (s.a || 'g')));
        $$('[data-t]', el).forEach(b => { b.disabled = Number(b.dataset.t) < 0 ? (s.k || 1) <= .7 : (s.k || 1) >= 2.2; });
      };
      const change = () => { marquerCreation(); actualiser(); marquer(); sauver(); };
      champ.addEventListener('input', () => { s.t = champ.value; delete s.m; marquerCreation(); actualiser(); sauver(); });
      $$('[data-f]', el).forEach(b => b.addEventListener('click', () => { s.f = b.dataset.f; change(); }));
      $$('[data-p]', el).forEach(b => b.addEventListener('click', () => { s.p = b.dataset.p; change(); if (document.fonts) document.fonts.load(`20px ${pol().famille}`).then(() => { if (elBloc()) actualiser(); }); }));
      $$('[data-e]', el).forEach(b => b.addEventListener('click', () => { s.e = b.dataset.e || null; change(); }));
      $$('[data-w]', el).forEach(b => b.addEventListener('click', () => { s.w = Number(b.dataset.w); change(); }));
      $$('[data-a]', el).forEach(b => b.addEventListener('click', () => { s.a = b.dataset.a; change(); }));
      $$('[data-t]', el).forEach(b => b.addEventListener('click', () => { s.k = Math.min(2.2, Math.max(.7, Math.round(((s.k || 1) + Number(b.dataset.t) * .15) * 100) / 100)); change(); }));
      $('#bl-ok', el).addEventListener('click', () => { fermerFeuille(); if (neuf && blocEcrit(s)) { suivre('bloc_texte'); astuceEvenement('sticker'); } });
      $('#bl-retirer', el).addEventListener('click', () => {
        page.stickers = page.stickers.filter(x => x !== s);
        const e = elBloc(); if (e) e.remove();
        fermerFeuille();
      });
      marquer();
      if (!blocEcrit(s)) champ.focus({ preventScroll: true });
    }, { fermeture });
    if (!blocEcrit(s)) { const c = $('#bl-texte'); if (c) c.focus({ preventScroll: true }); }
  }

  /* ---------- MODÈLES DE PAGES ---------- */
  const modele = id => D.modeles.find(m => m.id === id);
  // Pose un titre et des questions sur la page ouverte. Les questions sans réponse partiront au rangement.
  function poserModele({ nom, questions }) {
    const page = edition.page, papiers = ['creme', 'rose', 'sauge', 'creme'];
    const bloc = plus => ({ uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), id: 'texte:bloc', t: '', x: .5, y: .5, s: 1, r: 0, w: .66, k: 1, p: page.police || 'caveat', e: null, f: 'nu', a: 'g', ...plus });
    const marge = (fond(page.fond) || {}).marge;
    page.stickers.push(bloc({ t: nom, m: 1, k: 1.4, w: marge ? .74 : .86, y: marge ? .2 : .165, a: 'g' }));
    const haut = marge ? .33 : .3, pas = (marge ? .54 : .62) / questions.length;
    questions.forEach((q, i) => page.stickers.push(bloc({ q, f: papiers[i % papiers.length], x: i % 2 ? .57 : .43, y: haut + pas * i + .02, r: i % 2 ? 1.2 : -1.2 })));
    edition.choisi = null;
    monterPageEditeur();
    memoriser();
    sauver();
  }
  // Ouvre la page du jour avec un modèle. Si elle est déjà bien entamée, on demande avant d'y toucher.
  function commencerPage({ nom, questions, papier = null, stickers = [], projet = null }) {
    const iso = aujourdhui(), page = pageDu(iso);
    const go = () => {
      fermerFeuille();
      ouvrirEditeur(iso, [], { auto: stickers.length > 0 });
      if (papier && etat.fonds[papier] && !remplie(edition.page)) edition.page.fond = papier;
      const vierge = !remplie(edition.page);
      poserModele({ nom, questions });
      if (vierge) { // deux stickers en bas de page, sous les questions : ils ne cachent rien
        stickers.forEach((id, k) => ajouterSticker(id, k));
        edition.page.stickers.filter(x => stickers.includes(x.id)).forEach((x, k) => Object.assign(x, { x: k ? .74 : .27, y: .895, s: .72, r: k ? 7 : -7 }));
        monterPageEditeur();
      }
      choisir(null);
      if (projet) edition.page.projet = projet;
      sauver();
      suivre('modele');
    };
    if (!page || !remplie(page)) { go(); return; }
    ouvrirFeuille(`<h3>Ta page du jour est déjà commencée</h3>
      <p class="discret">« ${echappe(nom)} » peut s'y ajouter, ou attendre une page toute neuve demain.</p>
      <div class="actions"><button class="bouton terracotta plein" id="cp-ajouter" type="button">L'ajouter à ma page</button>
      <button class="bouton contour plein" id="cp-demain" type="button">La garder pour demain</button></div>`, el => {
      $('#cp-ajouter', el).addEventListener('click', go);
      $('#cp-demain', el).addEventListener('click', fermerFeuille);
    });
  }
  function feuilleModeles() {
    ouvrirFeuille(`<h3>Des pages à remplir</h3>
      <p class="discret">Un titre, quelques questions, et tu réponds à celles qui te parlent. Les autres disparaissent.</p>
      <div class="modeles">${D.modeles.map(m => `<button type="button" class="modele" data-m="${m.id}"><b>${m.nom}</b><small>${m.sous}</small></button>`).join('')}</div>`, el => {
      $$('[data-m]', el).forEach(b => b.addEventListener('click', () => {
        fermerFeuille();
        poserModele(modele(b.dataset.m));
        suivre('modele');
      }));
    });
  }

  function feuilleHumeur() {
    ouvrirFeuille(`<h3>Comment tu te sens ?</h3><p class="discret">La couleur s'affiche sur ce jour dans ton calendrier.</p>
      ${blocConsentement()}
      <div class="humeurs">${D.humeurs.map(h => `<button type="button" class="humeur${edition.page.humeur === h.id ? ' actif' : ''}" data-id="${h.id}" style="--c:${h.couleur}">${h.nom}</button>`).join('')}</div>
      ${edition.page.humeur ? '<button class="lien" id="sans-humeur" type="button" style="margin-top:14px">Retirer l’humeur</button>' : ''}`, el => {
      brancherConsentement(el, ok => $$('[data-id]', el).forEach(b => { b.disabled = !ok; }));
      $$('[data-id]', el).forEach(b => b.addEventListener('click', () => {
        edition.page.humeur = b.dataset.id; monterPageEditeur(); modifie(); fermerFeuille();
      }));
      const sans = $('#sans-humeur', el);
      if (sans) sans.addEventListener('click', () => { edition.page.humeur = null; monterPageEditeur(); modifie(); fermerFeuille(); });
    });
  }

  // Le bouton Idée propose plusieurs amorces : on choisit celle qui parle, ou on en demande d'autres.
  const IDEES = [...new Set([...D.amorces, 'Ce que j’ai envie de raconter aujourd’hui :', 'Aujourd’hui, j’ai envie de créer…', 'Une chose que je ne veux pas oublier :', 'Ma petite fierté du jour :'])];
  function ajouterAmorce() {
    const ta = $('textarea', edition.el);
    const restantes = IDEES.filter(a => !ta.value.includes(a));
    const lot = [...(restantes.length >= 4 ? restantes : IDEES)].sort(() => Math.random() - 0.5).slice(0, 4);
    ouvrirFeuille(`<h3>Une idée pour commencer</h3>
      <p class="discret">Touche celle qui te parle : elle s'ajoute à ta page.</p>
      <div class="idees">${lot.map((a, i) => `<button type="button" class="idee" data-i="${i}">${echappe(a)}</button>`).join('')}</div>
      <button class="lien" id="idees-autres" type="button">D'autres idées</button>
      <button type="button" class="choix ajouter-bloc" id="idees-modeles"><i class="cp-icone"><svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/></svg></i><span>Une page à remplir<small>Un rêve, tes envies du mois, ces derniers jours…</small></span>${FLECHE}</button>`, el => {
      $('#idees-modeles', el).addEventListener('click', feuilleModeles);
      $$('[data-i]', el).forEach(b => b.addEventListener('click', () => {
        const a = lot[Number(b.dataset.i)];
        fermerFeuille();
        ta.value = ta.value.trim() ? ta.value.replace(/\s*$/, '') + '\n\n' + a + ' ' : a + ' ';
        edition.page.texte = ta.value;
        marquerCreation();
        ajusterTexte();
        modifie();
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
        astuceEvenement('texte');
      }));
      $('#idees-autres', el).addEventListener('click', ajouterAmorce);
    });
  }

  /* ---------- ATELIER : un souvenir devient un sticker ---------- */
  let decoupeRetour = 'editeur';
  function choisirPourDecoupe(retour) { decoupeRetour = retour; $('#decoupe-photo').click(); }
  $('#decoupe-photo').addEventListener('change', async e => {
    const fichier = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!fichier) return;
    const url = URL.createObjectURL(fichier);
    try {
      const img = await chargerImage(url);
      aller('decoupe');
      window.YORI_DECOUPE.ouvrir(img, {
        nom: `Souvenir du ${dateDe(aujourdhui()).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`,
        annuler: () => aller(decoupeRetour === 'editeur' && edition ? 'editeur' : 'collection'),
        garder: async (blob, infos) => {
          const cle = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
          await enregistrerPhoto(cle, blob);
          etat.persos.push({ cle, nom: infos.nom, date: aujourdhui() });
          noterDecouverte('sticker', `perso:${cle}`);
          sauver();
          suivre('sticker_cree', { forme: infos.forme, bord: infos.bord });
          if (decoupeRetour === 'editeur' && edition) {
            aller('editeur');
            ajouterSticker(`perso:${cle}`);
            const st = edition.page.stickers[edition.page.stickers.length - 1];
            if (infos.ratio > 1.3) { st.s = 1.3 / infos.ratio; placerSticker($(`.p-sticker[data-uid="${CSS.escape(st.uid)}"]`, edition.el), st); modifie(); }
            astuceEvenement('sticker');
          } else {
            aller('collection');
            toast('Ton sticker rejoint tes souvenirs');
          }
        },
      });
    } catch { toast('Cette photo n’a pas pu être ouverte'); }
    finally { URL.revokeObjectURL(url); }
  });

  /* ---------- JOURNAL ---------- */
  const ICONE_PARTAGE = '<svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>';
  $('#journal-recap').addEventListener('click', choisirRecap);
  // Tous les mois déjà racontés, du plus récent au plus ancien.
  function choisirRecap() {
    const mois = [...new Set(etat.pages.filter(remplie).map(p => p.date.slice(0, 7)))].sort().reverse();
    const ouvrir = m => feuilleRecap(Number(m.slice(0, 4)), Number(m.slice(5)) - 1);
    if (mois.length < 2) { if (mois.length) ouvrir(mois[0]); else toast('Écris une première page pour voir ton récap'); return; }
    ouvrirFeuille(`<h3>Mes récaps</h3><p class="discret">Quel mois veux-tu revoir ?</p>
      <div class="modeles">${mois.map(m => { const n = etat.pages.filter(p => remplie(p) && p.date.startsWith(m)).length;
        return `<button type="button" class="modele" data-mois="${echappe(m)}"><b style="text-transform:capitalize">${dateDe(m + '-01').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</b><small>${n} page${n > 1 ? 's' : ''}</small></button>`; }).join('')}</div>`, el =>
      $$('[data-mois]', el).forEach(b => b.addEventListener('click', () => ouvrir(b.dataset.mois))));
  }
  function rendreJournal() {
    const pages = [...etat.pages].sort((a, b) => b.date.localeCompare(a.date));
    rendreCarnet();
    $('#journal-compte').textContent = 'Journal';
    const g = $('#journal-grille');
    if (!pages.length) {
      g.style.display = 'block';
      g.innerHTML = `<div class="vide">
        <div class="illu"><img src="${imgSticker('amour')}" alt=""></div>
        <h2 class="titre-2">Ton journal commence ici</h2>
        <p class="discret" style="margin:6px 0 20px">Deux lignes et un sticker, et c'est déjà une jolie page.</p>
        <button class="bouton terracotta" id="btn-premiere" type="button">Écrire aujourd'hui</button></div>`;
      $('#btn-premiere').addEventListener('click', () => ouvrirEditeur(aujourdhui()));
      return;
    }
    g.style.display = '';
    g.innerHTML = '';
    const colonnes = getComputedStyle(g).gridTemplateColumns.split(' ').length || 2;
    const largeur = Math.floor(((g.clientWidth || 350) - 14 * (colonnes - 1)) / colonnes);
    pages.forEach(p => {
      const quand = p.date === aujourdhui() ? 'Aujourd’hui' : dateCourte(p.date);
      const item = document.createElement('div');
      item.className = 'item';
      const ouvrir = document.createElement('button');
      ouvrir.type = 'button';
      ouvrir.className = 'item-page';
      ouvrir.setAttribute('aria-label', `Ouvrir la page du ${dateLongue(p.date)}`);
      ouvrir.appendChild(rendrePage(p, largeur));
      ouvrir.addEventListener('click', () => (p.date === aujourdhui() ? ouvrirEditeur(p.date) : ouvrirLecture(p)));
      const pied = document.createElement('div');
      pied.className = 'item-pied';
      pied.innerHTML = `<span class="quand">${quand}</span><button type="button" class="partager" aria-label="Partager la page du ${dateLongue(p.date)}">${ICONE_PARTAGE}</button>`;
      $('.partager', pied).addEventListener('click', () => partagerPage(p));
      item.append(ouvrir, pied);
      g.appendChild(item);
    });
  }
  let minuterieJournal;
  window.addEventListener('resize', () => {
    clearTimeout(minuterieJournal);
    minuterieJournal = setTimeout(() => { if (ecranCourant === 'journal') rendreJournal(); }, 200);
  });

  /* ---------- COLLECTION ---------- */
  let onglet = 'stickers';
  $$('.segment').forEach(b => b.addEventListener('click', () => {
    onglet = b.dataset.onglet;
    $$('.segment').forEach(x => { x.classList.toggle('actif', x === b); x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
    rendreCollection();
  }));
  $('#collection-petales').addEventListener('click', () => ouvrirFeuille(`
    <h3>Les pétales</h3>
    <p class="discret">Chaque doublon de ton enveloppe se transforme en pétales : ${D.petalesParDoublon.commun} pour un commun, ${D.petalesParDoublon.rare} pour un rare, ${D.petalesParDoublon.legendaire} pour un légendaire.</p>
    <p class="discret">Avec tes pétales, tu choisis directement le visuel qui te manque : ${D.coutEchange.commun} pour un commun, ${D.coutEchange.rare} pour un rare, ${D.coutEchange.legendaire} pour un légendaire. Les pétales se gagnent uniquement avec tes doublons.</p>
    <button class="bouton plein" type="button" id="ok-p">Compris</button>`, el => $('#ok-p', el).addEventListener('click', fermerFeuille)));

  function rendreCollection() {
    const nbS = D.stickers.filter(s => etat.stickers[s.id]).length;
    const nbF = D.fonds.filter(f => etat.fonds[f.id]).length;
    $('#collection-compte').textContent = `${nbS + nbF} / ${D.stickers.length + D.fonds.length} trésors`;
    $('#collection-petales').innerHTML = `${PETALE}${nb(etat.petales)}`;
    const zone = $('#collection-contenu');

    const caseHTML = (x, type) => {
      const n = type === 'sticker' ? etat.stickers[x.id] : etat.fonds[x.id];
      return `<button type="button" class="case r-${x.rarete}${n ? '' : ' manque'}" data-id="${x.id}" data-type="${type}" aria-label="${echappe(x.nom)}">
        <img src="${type === 'sticker' ? imgSticker(x.id) : imgFond(x.id)}" alt="" loading="lazy">
        <span class="rond" style="--c:${RARETES[x.rarete].couleur}"></span>
        ${n > 1 ? `<span class="nb">×${nb(n)}</span>` : ''}</button>`;
    };

    if (onglet === 'stickers') {
      zone.innerHTML = D.collections.map(c => {
        const items = D.stickers.filter(s => s.collection === c.id).sort((a, b) => ORDRE_RARETE[a.rarete] - ORDRE_RARETE[b.rarete]);
        const eus = items.filter(s => etat.stickers[s.id]).length;
        return `<div class="serie">
          <div class="serie-entete"><div><h2 class="titre-2">${c.nom}</h2><p class="discret">${c.sousTitre}</p></div><span class="serie-compte">${eus === items.length ? '<em class="terminee">Terminée</em>' : `${eus} / ${items.length}`}</span></div>
          <div class="progression"><i style="width:${eus / items.length * 100}%"></i></div>
          ${ligneAtelier(c)}
          <div class="grille-collection">${items.map(s => caseHTML(s, 'sticker')).join('')}</div></div>`;
      }).join('');
      $$('[data-atelier]', zone).forEach(b => b.addEventListener('click', () => feuilleAtelier(b.dataset.atelier)));
    } else if (onglet === 'cartes') {
      const n = D.inspirations.filter(c => etat.inspirations[c.id]).length;
      zone.innerHTML = `<div class="serie">
        <div class="serie-entete"><div><h2 class="titre-2">Cartes d'inspiration</h2><p class="discret">Une image, une question, et ta page commence.</p></div><span class="serie-compte">${n === D.inspirations.length ? '<em class="terminee">Terminée</em>' : `${n} / ${D.inspirations.length}`}</span></div>
        <div class="progression"><i style="width:${n / D.inspirations.length * 100}%"></i></div>
        <div class="grille-oracles">${D.inspirations.map(c => `<button type="button" class="case-oracle" data-c="${c.id}" aria-label="${etat.inspirations[c.id] ? c.nom : 'Carte à découvrir'}">${etat.inspirations[c.id] ? oracleHTML(c) : `<div class="oracle cachee"><img src="${imgInspiration('dos')}" alt=""></div>`}</button>`).join('')}</div></div>`;
      $$('[data-c]', zone).forEach(b => b.addEventListener('click', () => detailInspiration(b.dataset.c)));
    } else if (onglet === 'persos') {
      zone.innerHTML = `<div class="serie">
        <div class="serie-entete"><div><h2 class="titre-2">Mes souvenirs</h2><p class="discret">Un ticket, une fleur, un petit mot, ton chat : prends-le en photo, entoure-le du doigt, il devient un sticker.</p></div></div>
        <div class="grille-collection persos"><button type="button" class="case tuile-creer" id="co-creer">${CISEAUX}<small>Créer</small></button>${[...etat.persos].reverse().map(x => `<button type="button" class="case case-perso" data-p="${echappe(x.cle)}" aria-label="${echappe(x.nom)}"><img src="${echappe(photosURL.get(x.cle) || '')}" alt=""></button>`).join('')}</div></div>`;
      $('#co-creer', zone).addEventListener('click', () => choisirPourDecoupe('collection'));
      $$('[data-p]', zone).forEach(b => b.addEventListener('click', () => detailPerso(b.dataset.p)));
    } else {
      const items = [...D.fonds].sort((a, b) => ORDRE_RARETE[a.rarete] - ORDRE_RARETE[b.rarete]);
      zone.innerHTML = `<div class="serie">
        <div class="serie-entete"><div><h2 class="titre-2">Fonds de page</h2></div><span class="serie-compte">${nbF} / ${items.length}</span></div>
        <div class="progression"><i style="width:${nbF / items.length * 100}%"></i></div>
        <div class="grille-collection fonds">${items.map(f => caseHTML(f, 'fond')).join('')}</div></div>`;
    }
    $$('.case[data-type]', zone).forEach(b => b.addEventListener('click', () => detail(b.dataset.type, b.dataset.id)));
  }

  // Les pages où un visuel a servi, de la plus récente à la plus ancienne.
  const pagesAvec = (type, id) => etat.pages
    .filter(p => (type === 'fond' ? p.fond === id : p.stickers.some(s => s.id === id)) && remplie(p))
    .sort((a, b) => b.date.localeCompare(a.date));
  function histoire(type, id, n) {
    const pages = pagesAvec(type, id);
    const quand = etat.decouvertes[`${type}:${id}`] || (pages.length ? pages[pages.length - 1].date : null);
    const lignes = [
      quand ? `Découvert le ${dateDe(quand).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Dans ta collection depuis tes débuts',
      pages.length ? `Dans ${pages.length} souvenir${pages.length > 1 ? 's' : ''}` : 'Pas encore sur une page',
    ];
    if (n > 1) lignes.push(`${nb(n)} exemplaires`);
    return `<p class="discret histoire">${lignes.join(' · ')}</p>
      ${pages.length ? `<div class="titre-groupe" style="text-align:left">Revoir ces moments</div><div class="detail-souvenirs" id="d-souvenirs"></div>` : ''}`;
  }

  function remplirSouvenirs(el, type, id) {
    const souvenirs = $('#d-souvenirs', el);
    if (souvenirs) pagesAvec(type, id).forEach(p => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `Ouvrir la page du ${dateLongue(p.date)}`);
      b.innerHTML = `<span class="ds-date">${dateCourte(p.date)}</span>`;
      b.prepend(rendrePage(p, 66));
      b.addEventListener('click', () => ouvrirLecture(p));
      souvenirs.appendChild(b);
    });
  }

  function detailPerso(cle) {
    const x = etat.persos.find(y => y.cle === cle), id = `perso:${cle}`;
    if (!x) return;
    ouvrirFeuille(`<div class="detail">
        <div class="grand"><img src="${echappe(photosURL.get(cle) || '')}" alt=""></div>
        <span class="etiquette" style="--c:var(--terracotta)">Mon souvenir</span>
        <h3 style="margin-top:6px">${echappe(x.nom)}</h3>
        ${histoire('sticker', id, 1).replace('Découvert le', 'Créé le')}
        <div class="actions">
          <button class="bouton terracotta plein" id="d-coller" type="button">Coller dans ma page</button>
          <button class="lien" id="d-retirer" type="button">Retirer de mes souvenirs</button>
        </div></div>`, el => {
      remplirSouvenirs(el, 'sticker', id);
      $('#d-coller', el).addEventListener('click', () => ouvrirEditeur(aujourdhui(), id));
      const b = $('#d-retirer', el);
      b.addEventListener('click', () => {
        if (!b.dataset.sur) { b.dataset.sur = '1'; b.textContent = 'Touche encore pour le retirer. Tes pages, elles, le gardent.'; return; }
        etat.persos = etat.persos.filter(y => y.cle !== cle);
        sauver(); fermerFeuille(); rendreCollection();
      });
    });
  }

  function detail(type, id) {
    const x = type === 'sticker' ? sticker(id) : fond(id);
    const n = type === 'sticker' ? etat.stickers[id] : etat.fonds[id];
    const r = RARETES[x.rarete];
    const cout = D.coutEchange[x.rarete];
    const src = type === 'sticker' ? imgSticker(id) : imgFond(id);
    ouvrirFeuille(`<div class="detail">
        <div class="grand${type === 'fond' ? ' fond' : ''}"><img src="${src}" alt="" style="${n ? '' : 'filter:brightness(0) opacity(.12)'}"></div>
        <span class="etiquette ${x.rarete}" style="--c:${r.couleur}">${r.nom} · ${type === 'fond' ? 'Fond' : 'Sticker'}</span>
        <h3 style="margin-top:6px">${n ? x.nom : 'Pas encore dans ta collection'}</h3>
        ${n ? histoire(type, id, n) : '<p class="discret">Il peut tomber dans ton enveloppe. Sinon, tu peux le prendre avec tes pétales.</p>'}
        <div class="actions">
          ${n ? `<button class="bouton terracotta plein" id="d-utiliser" type="button">${type === 'fond' ? 'Mettre en fond de ma page' : 'Coller dans ma page'}</button>
                 ${n > 1 ? '<button class="bouton contour plein" id="d-offrir" type="button">Offrir un exemplaire à une amie</button>' : ''}`
              : `<button class="bouton plein" id="d-echanger" type="button" ${etat.petales < cout ? 'disabled' : ''}>Choisir pour ${cout} pétales</button>
                 <p class="discret" style="font-size:13px">Tu as ${nb(etat.petales)} pétales.</p>`}
        </div></div>`, el => {
      remplirSouvenirs(el, type, id);
      const u = $('#d-utiliser', el);
      if (u) u.addEventListener('click', () => {
        if (type === 'fond') {
          ouvrirEditeur(aujourdhui());
          edition.page.fond = id; monterPageEditeur(); modifie();
        } else ouvrirEditeur(aujourdhui(), id);
      });
      const off = $('#d-offrir', el);
      if (off) off.addEventListener('click', () => offrir(type, id));
      const ech = $('#d-echanger', el);
      if (ech) ech.addEventListener('click', () => {
        const dejaLa = type === 'sticker' ? etat.stickers[id] : etat.fonds[id];
        if (etat.petales < cout || dejaLa) return;
        ech.disabled = true;
        etat.petales -= cout;
        if (type === 'sticker') etat.stickers[id] = 1; else etat.fonds[id] = 1;
        noterDecouverte(type, id);
        sauver();
        fermerFeuille();
        rendreCollection();
        toast(`${x.nom} rejoint ta collection`);
        setTimeout(annoncerProgres, 2400);
      });
    });
  }

  /* ---------- PARTAGE EN IMAGE ---------- */
  const chargerImage = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });

  // Découpe un texte en lignes comme le ferait la page (retours à la ligne, mots trop longs).
  function lignesTexte(ctx, texte, largeur) {
    const lignes = [];
    String(texte || '').split('\n').forEach(par => {
      if (!par) { lignes.push(''); return; }
      let ligne = '';
      par.split(/(\s+)/).forEach(mot => {
        if (ctx.measureText(ligne + mot).width <= largeur) { ligne += mot; return; }
        if (ligne.trim()) lignes.push(ligne.trimEnd());
        ligne = mot.trimStart();
        while (ligne.length > 1 && ctx.measureText(ligne).width > largeur) {
          let k = ligne.length - 1;
          while (k > 1 && ctx.measureText(ligne.slice(0, k)).width > largeur) k--;
          lignes.push(ligne.slice(0, k));
          ligne = ligne.slice(k);
        }
      });
      lignes.push(ligne.trimEnd());
    });
    return lignes;
  }

  function rectArrondi(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // Les masking tapes sont dessinés en CSS dans l'app : on les redessine ici pour l'image.
  function dessinerWashi(ctx, id, w, h, pw) {
    const u = pw * 0.028;
    const zig = [[0, 0], [1, 0], [.97, .14], [1, .28], [.97, .42], [1, .57], [.97, .71], [1, .86], [.98, 1], [0, 1], [.03, .86], [0, .71], [.03, .57], [0, .42], [.03, .28], [0, .14]];
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    zig.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
    ctx.closePath();
    ctx.clip();
    const fond = c => { ctx.fillStyle = c; ctx.fillRect(0, 0, w, h); };
    if (id === 'rayures') {
      fond('#FBE2E7'); ctx.strokeStyle = '#F2AEBC'; ctx.lineWidth = u;
      for (let x = -h; x < w + h; x += u * 2 * 1.414) { ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + h, 0); ctx.stroke(); }
    } else if (id === 'pois') {
      fond('#F1D27E'); ctx.fillStyle = '#FFFDF8';
      for (let x = u * .8; x < w; x += u * 1.6) for (let y = u * .8; y < h; y += u * 1.6) { ctx.beginPath(); ctx.arc(x, y, u * .32, 0, 7); ctx.fill(); }
    } else if (id === 'carreaux') {
      fond('#EEF4FA'); ctx.fillStyle = 'rgba(104, 154, 200, .45)';
      for (let x = 0; x < w; x += u * 1.6) ctx.fillRect(x, 0, u * .8, h);
      for (let y = 0; y < h; y += u * 1.6) ctx.fillRect(0, y, w, u * .8);
    } else if (id === 'kraft') {
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#C9A47C'); g.addColorStop(1, '#BF9870'); fond(g);
      ctx.fillStyle = 'rgba(255, 255, 255, .08)';
      for (let x = 0; x < w; x += u * .5) ctx.fillRect(x, 0, 1.5, h);
    } else if (id === 'menthe') {
      fond('#A9D8C2'); ctx.fillStyle = 'rgba(255, 255, 255, .65)';
      for (let y = u * .7; y < h; y += u) ctx.fillRect(0, y, w, u * .3);
    } else {
      fond('#34406A');
      for (let x = 0, i = 0; x < w; x += u, i++) for (let y = (i % 2) * u; y < h; y += u * 2) {
        ctx.fillStyle = i % 2 ? '#FFFFFF' : '#F4D27A';
        ctx.beginPath(); ctx.arc(x, y, u * (i % 2 ? .1 : .16), 0, 7); ctx.fill();
      }
    }
    ctx.restore();
  }

  // Le texte devient illisible : on écrit à part, on réduit deux fois puis on agrandit, il ne reste qu'un voile d'encre.
  function ecrireFlou(ctx, w, h, ecrire) {
    const calque = document.createElement('canvas');
    calque.width = Math.max(1, Math.round(w)); calque.height = Math.max(1, Math.round(h));
    ecrire(calque.getContext('2d'));
    let source = calque;
    for (const k of [5, 4]) {
      const petit = document.createElement('canvas');
      petit.width = Math.max(1, Math.round(source.width / k)); petit.height = Math.max(1, Math.round(source.height / k));
      const pc = petit.getContext('2d');
      pc.imageSmoothingEnabled = true; pc.imageSmoothingQuality = 'high';
      pc.drawImage(source, 0, 0, petit.width, petit.height);
      source = petit;
    }
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 0.9;
    ctx.drawImage(source, 0, 0, w, h);
    ctx.restore();
  }
  // Un bloc de texte, avec les mêmes mesures que .bloc dans styles.css. Le contexte est déjà centré sur le bloc.
  function dessinerBloc(ctx, s, W, couleurPage, flou) {
    const pol = D.polices.find(p => p.id === s.p) || D.polices[0], enc = D.encres.find(e => e.id === s.e), pap = PAPIERS_BLOC[s.f] || PAPIERS_BLOC.nu;
    const w = W * (s.w || .62), pad = pap.fond ? W * .03 : 0, taille = W * .06 * pol.taille * (s.k || 1), hl = taille * 1.25;
    const tq = W * .034, hq = s.q ? tq * 1.3 + W * .006 : 0, police = `500 ${taille}px ${pol.famille}`;
    ctx.font = police;
    const lignes = lignesTexte(ctx, s.t.trim(), w - pad * 2), h = pad * 2 + hq + lignes.length * hl;
    ctx.translate(-w / 2, -h / 2);
    if (pap.fond) {
      ctx.shadowColor = 'rgba(40, 25, 15, .18)'; ctx.shadowBlur = W * .01; ctx.shadowOffsetY = W * .005;
      ctx.fillStyle = pap.fond; rectArrondi(ctx, 0, 0, w, h, W * .02); ctx.fill();
      ctx.shadowColor = 'transparent';
    }
    const ecrire = cx => {
      const x = s.a === 'c' ? w / 2 : pad;
      cx.fillStyle = enc ? enc.couleur : pap.encre || couleurPage;
      cx.textAlign = s.a === 'c' ? 'center' : 'left'; cx.textBaseline = 'top';
      if (s.q) { cx.globalAlpha = .65; cx.font = `800 ${tq}px 'Nunito', sans-serif`; cx.fillText(s.q, x, pad + tq * .15); cx.globalAlpha = 1; }
      cx.font = police;
      lignes.forEach((l, i) => cx.fillText(l, x, pad + hq + i * hl + (hl - taille) / 2));
    };
    if (flou) ecrireFlou(ctx, w, h, ecrire); else ecrire(ctx);
    ctx.textAlign = 'left';
  }

  // Dessine une page de journal dans une image, à l'identique de ce qu'on voit dans l'app.
  // opts.flou : le texte devient illisible (un voile d'encre) ; opts.humeur : afficher l'étiquette d'humeur.
  async function imageDePage(page, W = 1080, signature = true, opts = {}) {
    const H = Math.round(W * 16 / 9);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const f = fond(page.fond) || D.fonds[0];
    const pol = D.polices.find(p => p.id === page.police) || D.polices[0];
    const enc = D.encres.find(e => e.id === page.encre);
    const couleur = enc ? enc.couleur : (f.sombre ? '#F7EFE4' : '#2F2721');
    if (document.fonts) {
      await Promise.all([...blocsDe(page).map(s => `500 40px ${(D.polices.find(p => p.id === s.p) || D.polices[0]).famille}`), `600 40px ${pol.famille}`, `500 40px ${pol.famille}`, "800 30px 'Nunito'", "700 30px 'Fraunces'"].map(x => document.fonts.load(x))).catch(() => {});
    }
    const bg = await chargerImage(imgFond(f.id));
    const k = Math.max(W / bg.width, H / bg.height);
    ctx.drawImage(bg, (W - bg.width * k) / 2, (H - bg.height * k) / 2, bg.width * k, bg.height * k);

    ctx.fillStyle = couleur;
    ctx.textBaseline = 'top';
    ctx.font = `600 ${W * 0.085 * pol.taille}px ${pol.famille}`;
    const gauche = W * (f.marge ? 0.125 : 0.07), haut = f.marge ? 0.035 : 0; // mêmes marges que .page.marge
    ctx.fillText(dateLongue(page.date), gauche, H * (0.045 + haut));

    const ecrire = cx => {
      const taille = W * 0.068 * pol.taille * (page.taille || 1) * (page.fit || 1);
      cx.fillStyle = couleur;
      cx.textBaseline = 'top';
      cx.font = `500 ${taille}px ${pol.famille}`;
      const hl = taille * 1.3, bas = H * (f.marge ? 0.875 : 0.89);
      let y = H * (0.13 + haut);
      for (const l of lignesTexte(cx, page.texte, W - gauche * 2)) {
        if (y + hl > bas + 2) break;
        cx.fillText(l, gauche, y + (hl - taille) / 2);
        y += hl;
      }
    };
    if (opts.flou && page.texte.trim()) ecrireFlou(ctx, W, H, ecrire); else ecrire(ctx);

    const hum = opts.humeur === false ? null : humeur(page.humeur);
    if (hum) {
      const fs = W * 0.038;
      ctx.font = `800 ${fs}px 'Nunito', sans-serif`;
      const tw = ctx.measureText(hum.nom).width, padX = fs * 0.8, pastille = fs * 0.75, ecart = fs * 0.35;
      const bw = padX * 2 + pastille + ecart + tw, bh = fs * 2.2, bx = W * 0.06, by = H * (1 - 0.034) - bh;
      ctx.fillStyle = 'rgba(255, 251, 244, .82)'; rectArrondi(ctx, bx, by, bw, bh, bh / 2); ctx.fill();
      ctx.fillStyle = hum.couleur; ctx.beginPath(); ctx.arc(bx + padX + pastille / 2, by + bh / 2, pastille / 2, 0, 7); ctx.fill();
      ctx.fillStyle = '#2F2721'; ctx.textBaseline = 'middle'; ctx.fillText(hum.nom, bx + padX + pastille + ecart, by + bh / 2 + fs * 0.04);
      ctx.textBaseline = 'top';
    }

    for (const s of page.stickers) {
      ctx.save();
      ctx.translate(s.x * W, s.y * H);
      ctx.rotate(s.r * Math.PI / 180);
      ctx.scale(s.s, s.s);
      if (estBloc(s.id)) {
        if (blocEcrit(s)) dessinerBloc(ctx, s, W, couleur, opts.flou);
      } else if (estWashi(s.id)) {
        const w = W * 0.5, h = W * 0.1;
        ctx.translate(-w / 2, -h / 2);
        dessinerWashi(ctx, s.id.replace('washi:', ''), w, h, W);
      } else if (estPhoto(s.id)) {
        const url = photosURL.get(clePhoto(s.id));
        const im = url ? await chargerImage(url).catch(() => null) : null;
        const w = W * 0.38, pad = w * 0.05, cote = w - pad * 2, h = pad + cote + w * 0.16;
        ctx.shadowColor = 'rgba(40, 25, 15, .3)'; ctx.shadowBlur = W * 0.014; ctx.shadowOffsetY = W * 0.008;
        ctx.fillStyle = '#FFFDF8';
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.shadowColor = 'transparent';
        if (im) {
          let source = im;
          if (opts.flouPhotos) { // une mosaïque très grossière : on devine des couleurs, rien de plus
            const petit = document.createElement('canvas');
            petit.width = 10; petit.height = 10;
            const pc = petit.getContext('2d');
            const kk = Math.max(10 / im.width, 10 / im.height);
            pc.drawImage(im, (10 - im.width * kk) / 2, (10 - im.height * kk) / 2, im.width * kk, im.height * kk);
            source = petit;
          }
          const k = Math.max(cote / source.width, cote / source.height);
          ctx.save();
          ctx.beginPath(); ctx.rect(-w / 2 + pad, -h / 2 + pad, cote, cote); ctx.clip();
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(source, -source.width * k / 2, -h / 2 + pad + cote / 2 - source.height * k / 2, source.width * k, source.height * k);
          ctx.restore();
        }
      } else if (estCarte(s.id)) {
        const c = inspiration(clePhoto(s.id));
        const im = c && await chargerImage(imgInspiration(c.id)).catch(() => null);
        if (im) {
          const w = W * 0.3, h = w * 1.6;
          ctx.shadowColor = 'rgba(40, 25, 15, .3)'; ctx.shadowBlur = W * 0.014; ctx.shadowOffsetY = W * 0.008;
          ctx.drawImage(im, -w / 2, -h / 2, w, h);
          ctx.shadowColor = 'transparent';
          ctx.fillStyle = '#F3DDA6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.font = `700 ${w * (c.nom.length > 13 ? 0.066 : 0.083)}px 'Fraunces', serif`;
          ctx.fillText(c.nom, 0, -h / 2 + h * 0.882);
          ctx.textAlign = 'left';
        }
      } else if (estPerso(s.id)) {
        const url = photosURL.get(clePhoto(s.id));
        let im = url ? await chargerImage(url).catch(() => null) : null;
        if (im) {
          const w = W * 0.36, h = w * im.height / im.width;
          if (opts.flouPhotos) { // la silhouette reste, l'intérieur devient une tache de couleurs
            const petit = document.createElement('canvas'), net = document.createElement('canvas');
            petit.width = 8; petit.height = Math.max(4, Math.round(8 * im.height / im.width));
            petit.getContext('2d').drawImage(im, 0, 0, petit.width, petit.height);
            net.width = im.width; net.height = im.height;
            const nc = net.getContext('2d');
            nc.drawImage(im, 0, 0);
            nc.globalCompositeOperation = 'source-in';
            nc.imageSmoothingEnabled = true;
            nc.drawImage(petit, 0, 0, net.width, net.height);
            im = net;
          }
          ctx.shadowColor = 'rgba(40, 25, 15, .28)'; ctx.shadowBlur = W * 0.012; ctx.shadowOffsetY = W * 0.008;
          ctx.drawImage(im, -w / 2, -h / 2, w, h);
        }
      } else {
        const im = await chargerImage(imgSticker(s.id)).catch(() => null);
        if (im) {
          const w = W * 0.32, h = w * im.height / im.width;
          ctx.shadowColor = 'rgba(40, 25, 15, .28)'; ctx.shadowBlur = W * 0.012; ctx.shadowOffsetY = W * 0.008;
          ctx.drawImage(im, -w / 2, -h / 2, w, h);
        }
      }
      ctx.restore();
    }

    if (signature) {
      ctx.globalAlpha = 0.72;
      dessinerLogo(ctx, W * 0.95, H * 0.978, W * 0.04, f.sombre ? '#F7EFE4' : '#2F2721', 1);
      ctx.globalAlpha = 1;
    }
    return c;
  }

  // Partage natif quand le téléphone le permet, sinon l'image est enregistrée.
  async function partagerCanvas(canvas, nomFichier, texte) {
    const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
    const fichier = new File([blob], nomFichier, { type: 'image/png' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
        await navigator.share({ files: [fichier], title: 'Yori', text: texte });
        return 'partage';
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return 'annule';
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nomFichier;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return 'enregistre';
  }

  // Avant de partager : on voit l'image exacte, et le texte est flouté tant qu'on ne choisit pas de le montrer.
  const peutPartagerFichier = () => {
    try { return !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'yori.png', { type: 'image/png' })] })); } catch { return false; }
  };
  function partagerPage(page) {
    const choix = { flou: true, humeur: false, flouPhotos: false };
    const aPhoto = page.stickers.some(x => estPhoto(x.id) || estPerso(x.id));
    ouvrirFeuille(`<h3>Partager ma page</h3>
      <p class="discret">Voici l'image telle qu'elle partira.</p>
      <div class="apercu-partage"><img id="ap-img" alt="Aperçu de l'image partagée"></div>
      <label class="reglage interrupteur">
        <span>Flouter mon texte<small>Ta page reste jolie, tes mots restent à toi.</small></span>
        <input type="checkbox" id="ap-flou" checked>
      </label>
      ${aPhoto ? `<label class="reglage interrupteur"><span>Flouter mes photos<small>Utile s'il y a des visages ou des lieux.</small></span><input type="checkbox" id="ap-photos"></label>` : ''}
      ${page.humeur ? `<label class="reglage interrupteur"><span>Montrer mon humeur<small>La couleur du jour s'affiche en bas de la page.</small></span><input type="checkbox" id="ap-humeur"></label>` : ''}
      <button class="bouton terracotta plein" id="ap-go" type="button">${peutPartagerFichier() ? 'Partager' : 'Enregistrer l’image'}</button>`, async el => {
      const img = $('#ap-img', el);
      const apercu = async () => {
        img.classList.add('charge');
        try {
          const c = await imageDePage(page, 540, true, choix);
          img.src = c.toDataURL('image/jpeg', 0.86);
        } catch { /* l'aperçu peut manquer, le partage reste possible */ }
        img.classList.remove('charge');
      };
      $('#ap-flou', el).addEventListener('change', e => { choix.flou = e.target.checked; apercu(); });
      const ph = $('#ap-photos', el);
      if (ph) ph.addEventListener('change', e => { choix.flouPhotos = e.target.checked; apercu(); });
      const h = $('#ap-humeur', el);
      if (h) h.addEventListener('change', e => { choix.humeur = e.target.checked; apercu(); });
      $('#ap-go', el).addEventListener('click', async () => {
        const b = $('#ap-go', el);
        b.disabled = true;
        try {
          const c = await imageDePage(page, 1080, true, choix);
          const r = await partagerCanvas(c, `yori-${page.date}.png`, 'Ma page du jour');
          suivre('page_partagee', { texte: choix.flou ? 'flou' : 'visible' });
          if (r === 'enregistre') toast('Image enregistrée');
          if (r !== 'annule') fermerFeuille();
        } catch {
          toast('Un petit souci, réessaie dans un instant');
        }
        b.disabled = false;
      });
      apercu();
    });
  }

  /* ---------- SOUVENIRS ---------- */
  const jourDecale = (mois, jours) => { const d = new Date(); return isoDe(new Date(d.getFullYear(), d.getMonth() - mois, d.getDate() - jours)); };
  const pageDu = iso => etat.pages.find(p => p.date === iso);

  // Le souvenir du jour : un anniversaire d'abord, sinon une page récente ou plus ancienne, dès le deuxième jour.
  // Une page mise de côté par « Ne plus me la montrer » et les collages automatiques ne remontent jamais.
  const ageDe = iso => Math.round((dateDe(aujourdhui()) - dateDe(iso)) / 86400000);
  const ilYaJours = n => (n === 1 ? 'Hier' : n < 14 ? `Il y a ${n === 7 ? 'une semaine' : `${n} jours`}` : 'Un souvenir');
  const pagesSouvenirs = () => etat.pages.filter(p => creee(p) && !p.masque && p.date < aujourdhui());
  function souvenirDuJour() {
    if (etat.profil.sansSouvenirs) return null;
    const pages = pagesSouvenirs();
    for (const [mois, titre] of [[12, 'Il y a un an'], [6, 'Il y a six mois'], [3, 'Il y a trois mois'], [1, 'Il y a un mois']]) {
      const p = pages.find(x => x.date === jourDecale(mois, 0));
      if (p) return { page: p, titre };
    }
    const p7 = pages.find(p => p.date === jourDecale(0, 7));
    if (p7) return { page: p7, titre: 'Il y a une semaine' };
    const anciennes = pages.filter(p => p.date <= jourDecale(0, 14));
    const choix = (anciennes.length ? anciennes : pages).sort((a, b) => a.date.localeCompare(b.date));
    if (!choix.length) return null;
    const page = choix[hachage(aujourdhui()) % choix.length]; // la même toute la journée
    return { page, titre: ilYaJours(ageDe(page.date)) };
  }

  function rendreSouvenir() {
    const z = $('#accueil-souvenir');
    const s = souvenirDuJour();
    if (!s) { z.innerHTML = ''; return; }
    const extrait = texteDe(s.page).replace(/\s+/g, ' ');
    z.innerHTML = `
      <button class="carte page-du-jour souvenir" id="btn-souvenir" type="button">
        <div class="vignette-cadre"></div>
        <div>
          <p class="surtitre">${s.titre}</p>
          <h2 class="titre-2" style="font-size:18px">${dateLongue(s.page.date)}</h2>
          ${extrait ? `<p class="amorce" style="font-size:19px">${echappe(extrait.slice(0, 54))}${extrait.length > 54 ? '…' : ''}</p>` : ''}
        </div>
      </button>`;
    $('.vignette-cadre', z).appendChild(rendrePage(s.page, 74));
    $('#btn-souvenir').addEventListener('click', () => ouvrirLecture(s.page, { titre: s.titre }));
  }

  /* ---------- LIRE UNE PAGE ---------- */
  // Une page rangée s'ouvre pour être relue, en grand, sans les outils. « Modifier » ramène à l'éditeur.
  let lecture = null; // { pages, i, titre, retour }
  function ouvrirLecture(page, { titre = '' } = {}) {
    if (!remplie(page)) { ouvrirEditeur(page.date); return; }
    const pages = etat.pages.filter(remplie).sort((a, b) => a.date.localeCompare(b.date));
    lecture = { pages, i: pages.indexOf(page), titre, de: page, retour: ['accueil', 'journal', 'collection', 'plus'].includes(ecranCourant) ? ecranCourant : 'accueil' };
    aller('lecture');
    montrerLecture();
    if (page.date < aujourdhui()) noterNiveau('attachement');
    suivre('relecture');
  }
  function montrerLecture() {
    const z = $('#lecture-zone'), p = lecture.pages[lecture.i];
    const pw = Math.floor(Math.min(z.clientWidth - 40, (z.clientHeight - 16) * 9 / 16));
    z.innerHTML = '';
    z.appendChild(rendrePage(p, pw));
    $('#lecture-titre').textContent = p === lecture.de && lecture.titre ? lecture.titre : p.date === aujourdhui() ? 'Aujourd’hui' : dateCourte(p.date);
    $('#lecture-prec').disabled = lecture.i === 0;
    $('#lecture-suiv').disabled = lecture.i === lecture.pages.length - 1;
    $('#lecture-masquer').textContent = p.masque ? 'Remettre dans mes souvenirs' : 'Ne plus me la montrer';
    $('#lecture-masquer').hidden = p.date === aujourdhui();
  }
  const tournerPage = n => { const i = lecture.i + n; if (i >= 0 && i < lecture.pages.length) { lecture.i = i; montrerLecture(); } };
  const quitterLecture = () => { const r = lecture ? lecture.retour : 'accueil'; lecture = null; aller(r); };
  $('#lecture-retour').addEventListener('click', quitterLecture);
  $('#lecture-prec').addEventListener('click', () => tournerPage(-1));
  $('#lecture-suiv').addEventListener('click', () => tournerPage(1));
  $('#lecture-modifier').addEventListener('click', () => ouvrirEditeur(lecture.pages[lecture.i].date));
  $('#lecture-partager').addEventListener('click', () => partagerPage(lecture.pages[lecture.i]));
  $('#lecture-masquer').addEventListener('click', () => {
    const p = lecture.pages[lecture.i];
    if (p.masque) delete p.masque; else p.masque = true;
    sauver();
    montrerLecture();
    toast(p.masque ? 'Elle reste dans ton journal, sans revenir sur l’accueil' : 'Elle pourra revenir sur l’accueil');
  });
  (() => { // tourner les pages du doigt
    let x0 = null, y0 = 0;
    const z = $('#lecture-zone');
    z.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; });
    z.addEventListener('pointerup', e => {
      if (x0 === null || !lecture) return;
      const dx = e.clientX - x0;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(e.clientY - y0) * 1.5) tournerPage(dx < 0 ? 1 : -1);
      x0 = null;
    });
    z.addEventListener('pointercancel', () => { x0 = null; });
    document.addEventListener('keydown', e => {
      if (!lecture || ecranCourant !== 'lecture' || $('#feuille').classList.contains('visible')) return;
      if (e.key === 'ArrowRight') tournerPage(1);
      if (e.key === 'ArrowLeft') tournerPage(-1);
      if (e.key === 'Escape') quitterLecture();
    });
    window.addEventListener('resize', () => { if (lecture && ecranCourant === 'lecture') montrerLecture(); });
  })();

  /* ---------- RÉCAP DU MOIS ---------- */
  function statsMois(an, mois) {
    const pages = etat.pages.filter(p => { const d = dateDe(p.date); return d.getFullYear() === an && d.getMonth() === mois; })
      .sort((a, b) => a.date.localeCompare(b.date));
    const mots = pages.reduce((n, p) => { const t = texteDe(p); return n + (t ? t.split(/\s+/).length : 0); }, 0);
    const humeurs = {}, stickers = {};
    pages.forEach(p => {
      if (p.humeur) humeurs[p.humeur] = (humeurs[p.humeur] || 0) + 1;
      p.stickers.forEach(s => { if (estCatalogue(s.id)) stickers[s.id] = (stickers[s.id] || 0) + 1; });
    });
    const top = Object.entries(stickers).sort((a, b) => b[1] - a[1]).map(([id]) => id).filter(sticker).slice(0, 3);
    const nom = new Date(an, mois, 1).toLocaleDateString('fr-FR', { month: 'long' });
    const racontes = pages.filter(p => texteDe(p)).length;
    return { an, mois, nom, pages, mots, racontes, humeurs, top };
  }
  const barreHumeurs = st => {
    const total = Object.values(st.humeurs).reduce((a, b) => a + b, 0);
    if (!total) return '';
    return `<div class="barre-humeurs">${D.humeurs.filter(h => st.humeurs[h.id]).map(h => `<i style="flex:${st.humeurs[h.id]};background:${h.couleur}" title="${h.nom}"></i>`).join('')}</div>
      <div class="legende-humeurs">${D.humeurs.filter(h => st.humeurs[h.id]).map(h => `<span style="--c:${h.couleur}">${h.nom} · ${st.humeurs[h.id]}</span>`).join('')}</div>`;
  };

  /* ---------- RÉCAP DU MOIS, EN HISTOIRE ---------- */
  // Cinq écrans qui défilent seuls (ou d'un toucher) : la couverture du mois, sa palette,
  // les stickers préférés, trois pages à redécouvrir, puis le partage sans les textes.
  let recap = null;
  const DUREE_DIAPO = 6000;
  const capitale = t => t.charAt(0).toUpperCase() + t.slice(1);

  function troisPages(pages) {
    const deco = [...pages].sort((a, b) => decosDe(b).length - decosDe(a).length)[0];
    const choix = [];
    const ajouter = (p, titre) => { if (p && !choix.some(c => c.p === p)) choix.push({ p, titre }); };
    ajouter(pages[0], 'La première');
    ajouter(deco, 'La plus décorée');
    ajouter(pages[pages.length - 1], 'La dernière');
    pages.forEach(p => { if (choix.length < 3) ajouter(p, dateCourte(p.date)); });
    return choix.slice(0, 3);
  }

  function feuilleRecap(an, mois) {
    const st = statsMois(an, mois);
    if (!st.pages.length) { toast('Écris une première page pour voir ton récap'); return; }
    suivre('recap_ouvert');
    noterNiveau('attachement');
    etat.rituels.recap = [st.an, String(st.mois + 1).padStart(2, '0')].join('-') > (etat.rituels.recap || '') ? [st.an, String(st.mois + 1).padStart(2, '0')].join('-') : etat.rituels.recap;
    sauver();
    const nom = capitale(st.nom);
    const fonds = {};
    st.pages.forEach(p => { fonds[p.fond] = (fonds[p.fond] || 0) + 1; });
    const fondsTries = Object.entries(fonds).sort((a, b) => b[1] - a[1]).map(([id]) => id).filter(id => fond(id));
    const comptes = {};
    st.pages.forEach(p => p.stickers.forEach(x => { if (estCatalogue(x.id)) comptes[x.id] = (comptes[x.id] || 0) + 1; }));
    const collage = Object.keys(comptes).filter(sticker).sort((a, b) => comptes[b] - comptes[a]).slice(0, 5);
    const totalHumeurs = Object.values(st.humeurs).reduce((a, b) => a + b, 0);
    const POSES = [[50, 46, 34, -6], [22, 30, 24, -14], [78, 28, 24, 12], [24, 74, 22, 9], [76, 72, 22, -10]];

    const diapos = [{
      classe: 'rc-couv',
      html: `<div class="rc-couv-fond" style="background-image:url(${imgFond(fondsTries[0] || 'coton')})"></div>
        <div class="rc-contenu">
          <p class="surtitre">Ton mois de</p>
          <h1 class="rc-grand">${nom}</h1>
          <div class="rc-collage">${collage.map((id, k) => `<img src="${imgSticker(id)}" alt="" style="left:${POSES[k][0]}%;top:${POSES[k][1]}%;width:${POSES[k][2]}%;rotate:${POSES[k][3]}deg;animation-delay:${200 + k * 120}ms">`).join('')}</div>
          <p class="rc-sous">${st.pages.length} page${st.pages.length > 1 ? 's' : ''}${st.racontes ? ` · ${st.racontes} jour${st.racontes > 1 ? 's' : ''} raconté${st.racontes > 1 ? 's' : ''} · ${st.mots} mot${st.mots > 1 ? 's' : ''}` : ''}</p>
        </div>`,
    }, totalHumeurs ? {
      classe: 'rc-palette',
      html: `<div class="rc-contenu">
          <p class="surtitre">Ta palette du mois</p>
          <h2 class="rc-titre">Les couleurs de tes journées</h2>
          <div class="rc-bulles">${D.humeurs.filter(h => st.humeurs[h.id]).sort((a, b) => st.humeurs[b.id] - st.humeurs[a.id]).map((h, k) => {
            const t = Math.round(70 + 110 * Math.sqrt(st.humeurs[h.id] / totalHumeurs));
            return `<div class="rc-bulle" style="--c:${h.couleur};--t:${t}px;animation-delay:${k * 140}ms"><b>${st.humeurs[h.id]}</b><span>${h.nom}</span></div>`;
          }).join('')}</div>
        </div>`,
    } : {
      classe: 'rc-palette',
      html: `<div class="rc-contenu">
          <p class="surtitre">Tes papiers du mois</p>
          <h2 class="rc-titre">Les couleurs de tes pages</h2>
          <div class="rc-papiers">${fondsTries.slice(0, 4).map((id, k) => `<span style="background-image:url(${imgFond(id)});rotate:${[-6, 4, -3, 7][k]}deg;animation-delay:${k * 120}ms"></span>`).join('')}</div>
          <p class="rc-sous">${(fond(fondsTries[0]) || D.fonds[0]).nom}, ton papier préféré.</p>
        </div>`,
    }];
    if (st.top.length) diapos.push({
      classe: 'rc-stickers',
      html: `<div class="rc-contenu">
          <p class="surtitre">Tes stickers préférés</p>
          <h2 class="rc-titre">Ceux que tu as le plus collés</h2>
          <div class="rc-podium">${st.top.map((id, k) => `<figure style="animation-delay:${k * 160}ms"><img src="${imgSticker(id)}" alt=""><figcaption><b>${echappe(sticker(id).nom)}</b><span>${nb(comptes[id])} page${comptes[id] > 1 ? 's' : ''}</span></figcaption></figure>`).join('')}</div>
        </div>`,
    });
    const choisies = troisPages(st.pages.filter(p => remplie(p) && !p.masque)); // pas celles qu'elle a écartées
    if (choisies.length) diapos.push({
      classe: 'rc-pages',
      html: `<div class="rc-contenu">
          <p class="surtitre">${choisies.length > 1 ? `${choisies.length} pages à redécouvrir` : 'Une page à redécouvrir'}</p>
          <h2 class="rc-titre">Tu te souviens ?</h2>
          <div class="rc-eventail" id="rc-eventail"></div>
        </div>`,
      monter: z => {
        const ev = $('#rc-eventail', z);
        choisies.forEach(({ p, titre }, k) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'rc-page';
          b.style.setProperty('--r', `${(k - (choisies.length - 1) / 2) * 7}deg`);
          b.style.animationDelay = `${k * 140}ms`;
          b.setAttribute('aria-label', `Ouvrir la page du ${dateLongue(p.date)}`);
          b.appendChild(rendrePage(p, 104));
          b.insertAdjacentHTML('beforeend', `<span>${titre}</span>`);
          b.addEventListener('click', e => { e.stopPropagation(); fermerRecap(); ouvrirLecture(p, { titre }); });
          ev.appendChild(b);
        });
      },
    });
    diapos.push({
      classe: 'rc-fin',
      html: `<div class="rc-contenu">
          <div class="rc-sceau">${marque(86)}</div>
          <h2 class="rc-titre">C'était ton mois de ${st.nom}</h2>
          <p class="rc-sous">${st.pages.length} page${st.pages.length > 1 ? 's' : ''} pour t'en souvenir.</p>
          <div class="rc-actions">
            <button class="bouton terracotta plein" id="rc-partager" type="button">Partager mon mois</button>
            <p class="rc-note">L'image ne montre pas tes textes : ils restent à toi.</p>
            <button class="bouton contour plein" id="rc-ok" type="button">Fermer</button>
          </div>
        </div>`,
      monter: z => {
        $('#rc-partager', z).addEventListener('click', () => partagerRecap(st));
        $('#rc-ok', z).addEventListener('click', fermerRecap);
      },
    });

    recap = { diapos, i: 0, minuterie: null, retour: ecranCourant };
    aller('recap');
    $('#rc-barres').innerHTML = diapos.map(() => '<i><b></b></i>').join('');
    montrerDiapo(0);
  }

  function montrerDiapo(i) {
    if (!recap) return;
    clearTimeout(recap.minuterie);
    recap.i = Math.max(0, Math.min(i, recap.diapos.length - 1));
    const d = recap.diapos[recap.i];
    const z = $('#rc-diapo');
    z.className = `rc-diapo ${d.classe}`;
    z.innerHTML = d.html;
    if (d.monter) d.monter(z);
    const derniere = recap.i === recap.diapos.length - 1;
    $$('#rc-barres i').forEach((b, k) => { b.className = k < recap.i || (derniere && k === recap.i) ? 'vu' : k === recap.i ? 'encours' : ''; });
    $('#ecran-recap').classList.toggle('derniere', derniere);
    if (!derniere) recap.minuterie = setTimeout(() => montrerDiapo(recap.i + 1), DUREE_DIAPO);
  }
  function fermerRecap() {
    if (!recap) return;
    clearTimeout(recap.minuterie);
    const retour = recap.retour;
    recap = null;
    aller(['accueil', 'journal', 'collection', 'plus'].includes(retour) ? retour : 'accueil');
  }
  $('#rc-fermer').addEventListener('click', fermerRecap);
  $('#rc-prec').addEventListener('click', () => recap && montrerDiapo(recap.i - 1));
  $('#rc-suiv').addEventListener('click', () => recap && montrerDiapo(recap.i + 1));
  document.addEventListener('keydown', e => {
    if (!recap || ecranCourant !== 'recap') return;
    if (e.key === 'ArrowRight') montrerDiapo(recap.i + 1);
    if (e.key === 'ArrowLeft') montrerDiapo(recap.i - 1);
    if (e.key === 'Escape') fermerRecap();
  });

  async function partagerRecap(st) {
    toast('Ton image se prépare…');
    try {
      const W = 1080, H = 1920;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      if (document.fonts) await Promise.all(["700 60px 'Fraunces'", "800 40px 'Nunito'", "600 40px 'Nunito'"].map(x => document.fonts.load(x))).catch(() => {});
      ctx.fillStyle = '#F5EEE3'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.fillStyle = '#776A5B';
      ctx.font = "800 34px 'Nunito', sans-serif";
      ctx.fillText('MON MOIS DANS YORI', W / 2, 150);
      ctx.fillStyle = '#2F2721';
      ctx.font = "700 110px 'Fraunces', serif";
      ctx.fillText(st.nom.charAt(0).toUpperCase() + st.nom.slice(1), W / 2, 280);

      // chiffres
      const chiffres = [[st.pages.length, st.pages.length > 1 ? 'pages' : 'page'], [st.mots, st.mots > 1 ? 'mots' : 'mot']];
      chiffres.forEach(([n, l], i) => {
        const x = W / 2 + (i ? 200 : -200);
        ctx.fillStyle = '#B45B39'; ctx.font = "700 120px 'Fraunces', serif"; ctx.fillText(String(n), x, 480);
        ctx.fillStyle = '#6E6157'; ctx.font = "800 36px 'Nunito', sans-serif"; ctx.fillText(l, x, 535);
      });

      // humeurs
      let y = 610;
      const total = Object.values(st.humeurs).reduce((a, b) => a + b, 0);
      if (total) {
        let x = 140; const larg = W - 280;
        ctx.save(); rectArrondi(ctx, 140, y, larg, 44, 22); ctx.clip();
        D.humeurs.filter(h => st.humeurs[h.id]).forEach(h => { const w = larg * st.humeurs[h.id] / total; ctx.fillStyle = h.couleur; ctx.fillRect(x, y, w + 1, 44); x += w; });
        ctx.restore();
        y += 110;
      }

      // pages (jusqu'à 3, les plus récentes)
      const dernieres = st.pages.slice(-3);
      const pw = 280, ph = Math.round(pw * 16 / 9), ecart = 36;
      let x0 = (W - (dernieres.length * pw + (dernieres.length - 1) * ecart)) / 2;
      for (let i = 0; i < dernieres.length; i++) {
        const img = await imageDePage(dernieres[i], 540, false, { flou: true, humeur: false, flouPhotos: true });
        ctx.save();
        ctx.translate(x0 + pw / 2, y + ph / 2 + 20);
        ctx.rotate((i - (dernieres.length - 1) / 2) * 0.05);
        ctx.shadowColor = 'rgba(60, 40, 20, .22)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
        rectArrondi(ctx, -pw / 2, -ph / 2, pw, ph, 18); ctx.fillStyle = '#FFFBF4'; ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.save(); rectArrondi(ctx, -pw / 2, -ph / 2, pw, ph, 18); ctx.clip(); ctx.drawImage(img, -pw / 2, -ph / 2, pw, ph); ctx.restore();
        ctx.restore();
        x0 += pw + ecart;
      }
      y += ph + 110;

      // stickers du mois
      if (st.top.length) {
        ctx.fillStyle = '#776A5B'; ctx.font = "800 32px 'Nunito', sans-serif"; ctx.fillText('MES STICKERS DU MOIS', W / 2, y);
        const taille = 190;
        let xs = (W - st.top.length * taille - (st.top.length - 1) * 30) / 2;
        for (const id of st.top) {
          const im = await chargerImage(imgSticker(id)).catch(() => null);
          if (im) { const k = Math.min(taille / im.width, taille / im.height); ctx.drawImage(im, xs + (taille - im.width * k) / 2, y + 40 + (taille - im.height * k) / 2, im.width * k, im.height * k); }
          xs += taille + 30;
        }
      }
      dessinerLogo(ctx, W / 2, H - 66, 58, '#2F2721', .5);
      const r = await partagerCanvas(c, `yori-recap-${st.an}-${String(st.mois + 1).padStart(2, '0')}.png`, `Mon mois de ${st.nom}`);
      suivre('recap_partage');
      if (r === 'enregistre') toast('Image enregistrée');
    } catch {
      toast('Un petit souci, réessaie dans un instant');
    }
  }

  // Sur l'accueil : le récap du mois passé apparaît pendant la première semaine du mois.
  function rendreRecapAccueil() {
    const z = $('#accueil-recap');
    const d = new Date();
    const prec = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    const st = statsMois(prec.getFullYear(), prec.getMonth());
    // Il reste là jusqu'à ce qu'elle l'ouvre, au plus tard le 20. Ensuite, tous les mois sont dans « Récap ».
    const cle = `${st.an}-${String(st.mois + 1).padStart(2, '0')}`;
    if (!st.pages.length || d.getDate() > 20 || (d.getDate() > 7 && (etat.rituels.recap || '') >= cle)) { z.innerHTML = ''; return; }
    z.innerHTML = `<button class="carte carte-recap" id="btn-recap-accueil" type="button">
        <div><p class="surtitre">Ton récap est prêt</p>
        <h2 class="titre-2" style="text-transform:capitalize">${st.nom}</h2>
        <p class="discret">${st.pages.length} page${st.pages.length > 1 ? 's' : ''}, ${st.mots} mot${st.mots > 1 ? 's' : ''}</p></div>
        <span class="fleche">${FLECHE}</span></button>`;
    $('#btn-recap-accueil').addEventListener('click', () => feuilleRecap(st.an, st.mois));
  }

  /* ---------- ENVELOPPE BONUS DE LA SEMAINE ---------- */
  // 3 pages créées en 7 jours = une enveloppe bonus. On compte en jours glissants : commencer un samedi ne
  // fait rien perdre le lundi. Une page posée automatiquement ne compte pas, une page déjà récompensée non plus.
  // bonus.semaine garde la date de la dernière enveloppe bonus gagnée.
  const PAGES_POUR_BONUS = 3;
  const pagesPourBonus = () => etat.pages.filter(p => creee(p) && p.date > jourDecale(0, 7) && p.date <= aujourdhui() && p.date > (etat.bonus.semaine || '')).length;
  function verifierBonusSemaine() {
    if (pagesPourBonus() < PAGES_POUR_BONUS) return false;
    etat.bonus.semaine = aujourdhui();
    etat.bonus.dispo++;
    sauver();
    return true;
  }
  function rendreBonus() {
    const z = $('#accueil-bonus');
    const n = Math.min(pagesPourBonus(), PAGES_POUR_BONUS);
    if (etat.bonus.dispo > 0) {
      z.innerHTML = `<button class="carte carte-bonus dispo" id="btn-bonus" type="button">
          <div class="mini-enveloppe">${dessinEnveloppe()}</div>
          <div><p class="surtitre">Cadeau</p><h2 class="titre-2">Une enveloppe bonus t'attend</h2>
          <p class="discret">Pour tes ${PAGES_POUR_BONUS} dernières pages.</p></div></button>`;
      $('#btn-bonus').addEventListener('click', () => lancerOuverture({ bonus: true }));
      return;
    }
    const ouverte = !enveloppeDispo() && etat.dernierTirage.length;
    z.innerHTML = `<div class="carte carte-enveloppes">
        ${ouverte ? `<div class="ce-ligne"><div class="recap-tirage">${etat.dernierTirage.map(miniTirage).join('')}</div>
          <p class="discret">Ta prochaine enveloppe arrive demain matin.</p></div>` : ''}
        <div class="ce-ligne bonus">
          <div class="points-semaine" aria-hidden="true">${[0, 1, 2].map(i => `<i class="${i < n ? 'plein' : ''}"></i>`).join('')}</div>
          <p class="discret">${n === 0 ? `${PAGES_POUR_BONUS} pages en 7 jours, et une enveloppe bonus est à toi.`
            : `${pluriel(n, 'page')} ces 7 derniers jours. Encore ${PAGES_POUR_BONUS - n} pour une enveloppe bonus.`}</p>
        </div>
        ${ouverte && OUTILS_DE_TEST ? '<button class="lien" id="btn-test-env" type="button">Test : rouvrir une enveloppe</button>' : ''}
      </div>`;
    const rouvrir = $('#btn-test-env', z);
    if (rouvrir) rouvrir.addEventListener('click', () => { etat.derniereEnveloppe = null; sauver(); rendreAccueil(); });
  }

  /* ---------- LISTE D'ATTENTE ET VOTE ---------- */
  const MENTION_LISTE = 'lancement-v1'; // version du texte affiché sous le formulaire
  // Le lien d'une vidéo (getyori.app/?v=souvenirs) : on le garde pour savoir quelle vidéo a donné envie.
  const videoValide = v => /^[a-z0-9_-]{1,40}$/.test(v || '');
  (() => {
    let v = '';
    try { v = (new URLSearchParams(location.search).get('v') || '').toLowerCase(); } catch { /* rien */ }
    if (!videoValide(v)) { try { v = localStorage.getItem('yori_v') || ''; } catch { v = ''; } }
    if (videoValide(v) && !etat.profil.video) { etat.profil.video = v; sauver(); }
  })();
  // Répond seulement si l'adresse est vraiment enregistrée ; sinon l'erreur remonte jusqu'au formulaire.
  function rejoindreListe(email) {
    return fetch(`${SERVEUR.url}/rest/v1/rpc/rejoindre_liste_attente`, {
      method: 'POST',
      headers: { apikey: SERVEUR.cle, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_email: email, p_origine: 'app', p_video: etat.profil.video || null, p_consentement: MENTION_LISTE }),
    }).then(r => { if (!r.ok) throw new Error('refus ' + r.status); });
  }
  // Le vote sur les avantages Yori+ : un choix compté sans nom ni adresse, une fois par téléphone.
  const VOTES_PLUS = [['collection', 'La collection', 'la collection du mois'], ['polaroids', 'Les Polaroïds', 'les Polaroïds en plus'], ['papeterie', 'La papeterie', 'la papeterie en plus']];
  function voterYoriPlus(choix) {
    return fetch(`${SERVEUR.url}/rest/v1/rpc/voter_yori_plus`, {
      method: 'POST',
      headers: { apikey: SERVEUR.cle, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_choix: choix, p_video: etat.profil.video || null }),
    }).then(r => { if (!r.ok) throw new Error('refus ' + r.status); });
  }
  const joursEcrits = () => new Set(etat.pages.filter(creee).map(p => p.date)).size;
  /* ---------- PROTÉGER LE JOURNAL ---------- */
  // Safari efface les données d'un site resté une semaine sans visite. Deux façons de l'éviter : la sauvegarde,
  // ou Yori posé sur l'écran d'accueil. Et le navigateur intégré d'une app (TikTok, Instagram…) range le journal
  // à part : ouvert ensuite dans Safari ou Chrome, il paraîtrait vide. On prévient donc dès le premier écran.
  const APPAREIL = navigator.userAgent || '';
  const IOS = /iPhone|iPad|iPod/.test(APPAREIL) || (/Macintosh/.test(APPAREIL) && navigator.maxTouchPoints > 1);
  const ANDROID = /Android/.test(APPAREIL);
  const DANS_APP = [[/musical_ly|BytedanceWebview|TikTok|trill_/i, 'TikTok'], [/Instagram/i, 'Instagram'], [/FBAN|FBAV|FB_IAB/, 'Facebook'], [/Snapchat/i, 'Snapchat'], [/Pinterest/i, 'Pinterest']]
    .filter(([motif]) => motif.test(APPAREIL)).map(([, nom]) => nom)[0] || null;
  const surEcranAccueil = () => navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  let invitationInstaller = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); invitationInstaller = e; });
  // Demande au navigateur de ne pas faire le ménage ici (Firefox poserait une question à l'écran : on s'abstient).
  function demanderDeGarder() {
    try { if (!/Firefox/.test(APPAREIL) && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch { /* rien */ }
  }

  function lienYori(plus = {}) { // l'adresse à rouvrir ailleurs, avec le cadeau et la vidéo d'origine s'il y en a
    const p = new URLSearchParams(plus);
    if (etat.profil.video) p.set('v', etat.profil.video);
    if (etat.cadeauEnAttente) p.set('cadeau', versCode(etat.cadeauEnAttente));
    return `${ADRESSE_APP}${p.size || [...p].length ? `?${p}` : ''}`;
  }
  function feuilleAutreNavigateur() {
    const nav = IOS ? 'Safari' : 'ton navigateur';
    ouvrirFeuille(`<div class="detail pas-a-pas"><h3>Ouvre Yori dans ${nav}</h3>
      <p class="discret">Ici, tu es dans ${DANS_APP}. Ton journal resterait enfermé dedans, et tu ne le retrouverais pas ailleurs.</p>
      <ol class="etapes-aide"><li>Touche les <b>trois points</b> ou la flèche de partage, en haut ou en bas de l'écran.</li><li>Choisis <b>Ouvrir dans le navigateur</b>${IOS ? ' ou <b>Ouvrir dans Safari</b>' : ''}.</li></ol>
      <p class="discret">Tu ne trouves pas ? Copie le lien et colle-le dans ${nav}.</p>
      <button class="bouton terracotta plein" id="an-copier" type="button">Copier le lien</button>
      <input class="champ lien-a-copier" id="an-lien" readonly value="${echappe(lienYori())}" aria-label="Le lien de Yori"></div>`, el => {
      $('#an-copier', el).addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(lienYori()); toast('Lien copié'); }
        catch { const c = $('#an-lien', el); c.focus(); c.select(); toast('Garde ton doigt sur le lien pour le copier'); }
      });
    });
  }

  // Poser Yori sur l'écran d'accueil. Sur iPhone, l'icône ouvre un journal à part : il faut d'abord la sauvegarde.
  async function feuilleInstaller() {
    if (ANCIENNE_ADRESSE) { feuilleDemenager(); return; } // pas la peine d'installer l'ancienne adresse
    if (DANS_APP) { feuilleAutreNavigateur(); return; }
    if (invitationInstaller) {
      const i = invitationInstaller; invitationInstaller = null;
      i.prompt();
      const r = await i.userChoice.catch(() => null);
      if (r && r.outcome === 'accepted') { toast('Yori est sur ton écran d’accueil'); suivre('ecran_accueil'); }
      rafraichirEcran();
      return;
    }
    if (IOS && serveur && !serveur.session && etat.pages.some(remplie)) {
      ouvrirFeuille(`<div class="detail pas-a-pas"><h3>D'abord, ta sauvegarde</h3>
        <p class="discret">Sur iPhone, l'icône de l'écran d'accueil ouvre un journal tout neuf. Avec ta sauvegarde, tu y retrouveras tes pages en un instant.</p>
        <button class="bouton terracotta plein" id="in-sauver" type="button">Sauvegarder mon journal</button></div>`, el => $('#in-sauver', el).addEventListener('click', () => feuilleSauvegarde()));
      return;
    }
    const etapes = IOS
      ? ['Touche <b>Partager</b>, le carré avec une flèche. Si tu ne le vois pas, il est dans le menu <b>…</b>', 'Choisis <b>Sur l’écran d’accueil</b>, puis <b>Ajouter</b>.', 'Ouvre Yori depuis sa nouvelle icône, touche <b>J’ai déjà un journal</b> et donne ton e-mail.']
      : ANDROID ? ['Ouvre le menu <b>⋮</b> de ton navigateur.', 'Choisis <b>Ajouter à l’écran d’accueil</b> ou <b>Installer l’application</b>.']
      : ['Sur ton téléphone, ouvre Yori dans ton navigateur.', 'Dans le menu ou le partage, choisis <b>Sur l’écran d’accueil</b>.'];
    ouvrirFeuille(`<div class="detail pas-a-pas"><h3>Yori sur ton écran d'accueil</h3>
      <p class="discret">Ton journal s'ouvre d'un geste, en plein écran.</p>
      <ol class="etapes-aide">${etapes.map(e => `<li>${e}</li>`).join('')}</ol>
      <button class="bouton plein" id="in-ok" type="button">Compris</button></div>`, el => $('#in-ok', el).addEventListener('click', () => { suivre('aide_ecran_accueil'); fermerFeuille(); }));
  }

  /* ---------- PROPOSITIONS DE L'ACCUEIL (une seule à la fois) ---------- */
  // La plus utile d'abord. Aucune ne bloque les suivantes : après trois jours sans réponse, elle laisse sa place.
  function rendreSuggestion() {
    const z = $('#accueil-suggestion');
    const p = etat.profil, jours = joursEcrits();
    const carte = (surtitre, titre, texte, oui, non) => `<div class="carte suggestion">
        <p class="surtitre">${surtitre}</p><h2 class="titre-2">${titre}</h2><p class="discret">${texte}</p>
        <button class="bouton terracotta petit" id="sg-oui" type="button">${oui}</button>
        ${non ? `<button class="lien" id="sg-non" type="button">${non}</button>` : ''}</div>`;
    const brancher = (oui, non) => {
      $('#sg-oui', z).addEventListener('click', oui);
      if ($('#sg-non', z)) $('#sg-non', z).addEventListener('click', () => { non(); sauver(); rendreSuggestion(); });
    };
    // Avant tout le reste : prévenir quand une page existe en deux versions.
    if ((etat.copies || []).length && p.copiesAVoir) {
      const x = etat.copies[etat.copies.length - 1];
      z.innerHTML = carte('Rien n\'est perdu', 'Deux versions d\'une même page', `${x.de === 'lettre' ? 'Une lettre' : `Ta page du ${dateLongue(x.ref)}`} a été modifiée sur deux appareils. Yori a gardé les deux.`, 'Voir l\'autre version');
      brancher(feuilleCopies);
      return;
    }
    // Connectée, mais on ne sait pas encore à qui est le journal de ce téléphone.
    if (sauvegardeAConfirmer()) {
      z.innerHTML = carte('Avant de sauvegarder', 'Une petite question', 'Dis-nous si le journal de ce téléphone est bien le tien. Rien ne part avant ta réponse.', 'Répondre');
      brancher(() => feuilleEstCeLeTien());
      return;
    }
    if (ANCIENNE_ADRESSE) {
      z.innerHTML = carte('Nouvelle adresse', 'Yori a déménagé', 'Emporte ton journal sur getyori.app : tes pages, tes photos, ta collection et tes lettres te suivent.', 'Emporter mon journal');
      brancher(feuilleDemenager);
      return;
    }
    if (enRetour()) { z.innerHTML = ''; return; } // au retour, une seule chose à la fois
    let inscrite = false;
    try { inscrite = localStorage.getItem('yori_subscribed') === 'true'; } catch { /* rien */ }
    const premierJour = !etat.pages.some(x => creee(x) && x.date < aujourdhui());
    const lettreLe = dateDe(jourDecale(0, -7)).toLocaleDateString('fr-FR', { weekday: 'long' });

    const candidates = [
      { id: 'navigateur', si: !!DANS_APP && jours >= 1, montrer() {
        z.innerHTML = carte('Pour ne pas perdre ton journal', `Tu es dans ${DANS_APP}`, 'Tes pages sont rangées ici, et nulle part ailleurs. Sauvegarde-les, puis ouvre Yori dans ton navigateur.', 'Sauvegarder mon journal', 'Plus tard');
        brancher(() => feuilleSauvegarde(), () => { p.navigateurVu = true; });
      } },
      // Une sauvegarde qui attend qu'on se reconnecte ne doit pas passer inaperçue.
      { id: 'pause', si: sauvegardeEnPause() && p.pauseVue !== aujourdhui(), montrer() {
        z.innerHTML = carte('Ta sauvegarde est en pause', 'Reconnecte-toi en un instant', 'Tes pages sont bien sur ce téléphone. Donne ton e-mail, recopie le code reçu, et la sauvegarde reprend.', 'Me reconnecter', 'Plus tard');
        brancher(() => feuilleSauvegarde(), () => { p.pauseVue = aujourdhui(); });
      } },
      // La sauvegarde se propose dès le lendemain de la première page, puis une seconde fois quand le journal a grandi.
      { id: 'sauvegarde', si: comptesVisibles() && !serveur.session && !sauvegardeEnPause() && ((!p.sauvegardeProposee && (!premierJour || jours >= 2)) || (p.sauvegardeProposee && !p.sauvegardeProposee2 && jours >= 8)), montrer() {
        z.innerHTML = carte('Pour ne rien perdre', 'Mets ton journal à l\'abri', `Tes pages vivent seulement sur ce téléphone${IOS && !surEcranAccueil() ? ', et l\'iPhone peut les effacer après une semaine sans visite' : ''}. Sauvegarde-les pour les retrouver partout. C'est gratuit.`, 'Sauvegarder mon journal', 'Plus tard');
        brancher(() => feuilleSauvegarde(), () => { if (p.sauvegardeProposee) p.sauvegardeProposee2 = true; p.sauvegardeProposee = true; });
      } },
      { id: 'lettre', si: !etat.lettres.length && !p.lettreProposee && jours >= 1 && !premierJour, montrer() {
        z.innerHTML = carte('Un petit rendez-vous', 'Écris à toi, dans une semaine', `Une lettre scellée, à ouvrir ${lettreLe} prochain. Comme une enveloppe, mais de toi.`, 'Écrire ma lettre', 'Une autre fois');
        brancher(ecrireLettre, () => { p.lettreProposee = true; });
      } },
      { id: 'installer', si: (IOS || ANDROID) && !DANS_APP && !surEcranAccueil() && !p.installerPropose && jours >= 2 && (!IOS || !serveur || !!serveur.session), montrer() {
        z.innerHTML = carte('Toujours à portée', 'Yori sur ton écran d\'accueil', 'Ton journal s\'ouvre d\'un geste, en plein écran, comme une app.', 'Voir comment faire', 'Non merci');
        brancher(feuilleInstaller, () => { p.installerPropose = true; });
      } },
      { id: 'liste', si: !p.listeAttente && !inscrite && jours >= 4, montrer: montrerListeAttente },
    ].filter(c => c.si && !(c.id === 'navigateur' && p.navigateurVu));
    if (!candidates.length) { z.innerHTML = ''; return; }
    p.vues = p.vues || {};
    const tours = c => Math.floor(((p.vues[c.id] || {}).n || 0) / 3);
    const deja = candidates.find(c => (p.vues[c.id] || {}).le === aujourdhui()); // celle du jour ne change pas en cours de route
    const choisie = deja || [...candidates].sort((a, b) => tours(a) - tours(b))[0]; // tri stable : à égalité, l'ordre ci-dessus
    if (!deja) { p.vues[choisie.id] = { n: ((p.vues[choisie.id] || {}).n || 0) + 1, le: aujourdhui() }; sauver(); }
    choisie.montrer();

    function montrerListeAttente() {
      z.innerHTML = `<div class="carte suggestion">
          <p class="surtitre">Bientôt sur iPhone et Android</p>
          <h2 class="titre-2">Yori en app, ça te dit ?</h2>
          <p class="discret">L'app à télécharger arrive bientôt. Laisse ton e-mail et on te prévient le jour de sa sortie, une seule fois.</p>
          <form class="sg-form" id="sg-form" novalidate>
            <label class="invisible" for="sg-email">Ton adresse e-mail</label>
            <input class="sg-champ" id="sg-email" type="email" autocomplete="email" inputmode="email" placeholder="ton@email.com" required>
            <button class="bouton terracotta petit" type="submit">Me prévenir</button>
          </form>
          <p class="sg-mentions">Ton e-mail sert seulement à te prévenir de la sortie de l'app. Si tu viens d'une de nos vidéos, on note laquelle. Pour le retirer, écris à hello@getyori.app.</p>
          <button class="lien" id="sg-non" type="button">Non merci</button>
        </div>`;
      $('#sg-non', z).addEventListener('click', () => { p.listeAttente = 'non'; sauver(); rendreSuggestion(); });
      $('#sg-form', z).addEventListener('submit', e => {
        e.preventDefault();
        const champ = $('#sg-email', z), email = champ.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) { champ.focus(); toast('Vérifie ton adresse e-mail'); return; }
        const btn = $('#sg-form button', z), texte = btn.textContent;
        if (btn.disabled) return;
        btn.disabled = true; btn.textContent = 'Un instant…';
        // « C'est noté » ne s'affiche qu'une fois l'adresse vraiment enregistrée.
        rejoindreListe(email).then(() => {
          try { localStorage.setItem('yori_subscribed', 'true'); } catch { /* rien */ }
          p.listeAttente = 'oui'; sauver();
          suivre('liste_attente');
          z.innerHTML = `<div class="carte suggestion merci"><h2 class="titre-2">Merci, c'est noté !</h2><p class="discret">On t'écrit le jour de la sortie. D'ici là, ton journal t'attend ici.</p></div>`;
        }).catch(() => {
          btn.disabled = false; btn.textContent = texte;
          toast(navigator.onLine === false ? 'Pas de connexion pour l’instant. Réessaie un peu plus tard.' : 'Ça n’a pas marché cette fois. Réessaie dans un instant.');
        });
      });
    }
  }

  /* ---------- COLLECTION TERMINÉE ---------- */
  const PETALES_COLLECTION = 100;
  // Renvoie les collections qui viennent d'être terminées (et crédite la récompense une seule fois).
  function verifierCollections() {
    const nouvelles = [];
    D.collections.forEach(c => {
      if (etat.collectionsFinies.includes(c.id)) return;
      if (D.stickers.filter(s => s.collection === c.id).every(s => etat.stickers[s.id])) {
        etat.collectionsFinies.push(c.id);
        etat.petales += PETALES_COLLECTION;
        nouvelles.push(c.nom);
      }
    });
    if (nouvelles.length) sauver();
    return nouvelles;
  }
  const annoncerCollections = noms => noms.forEach((n, i) => setTimeout(() => toast(`Collection ${n} terminée ! +${PETALES_COLLECTION} pétales`), i * 2400));

  const annoncerProgres = () => {
    annoncerCollections(verifierCollections());
    const p = verifierPaliers();
    if (p.length) setTimeout(() => toast(textePalier(p[0]).replace(/<[^>]+>/g, '')), 2400);
  };

  /* ---------- CE QUE CHAQUE COLLECTION PERMET DE CRÉER ---------- */
  // 3 stickers : une idée de page. 6 : un papier offert. 9 : une couverture pour son journal.
  const collection = id => D.collections.find(c => c.id === id);
  const nbDe = id => D.stickers.filter(s => s.collection === id && etat.stickers[s.id]).length;
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  function verifierPaliers() {
    const nouveaux = [];
    D.collections.forEach(c => {
      const a = D.ateliers[c.id], atteints = D.paliers.filter(x => nbDe(c.id) >= x).length;
      for (let i = etat.ateliers[c.id] || 0; i < atteints; i++) {
        if (i === 1) { if (!etat.fonds[a.papier]) noterDecouverte('fond', a.papier); etat.fonds[a.papier] = (etat.fonds[a.papier] || 0) + 1; }
        if (i === 2 && !etat.carnet.gagnees.includes(`coll:${c.id}`)) etat.carnet.gagnees.push(`coll:${c.id}`);
        nouveaux.push({ c, i });
      }
      if (atteints > (etat.ateliers[c.id] || 0)) etat.ateliers[c.id] = atteints;
    });
    if (nouveaux.length) sauver();
    return nouveaux.sort((x, y) => y.i - x.i);
  }
  function textePalier({ c, i }) {
    const a = D.ateliers[c.id];
    return i === 0 ? `<span><b>${c.nom}</b> t'offre une idée de page : « ${a.page} »</span>`
      : i === 1 ? `<span><b>${c.nom}</b> t'offre un papier : ${fond(a.papier).nom}</span>`
      : `<span><b>${c.nom}</b> t'offre une couverture pour ton journal</span>`;
  }
  function ligneAtelier(c) {
    const n = nbDe(c.id), a = D.ateliers[c.id], i = D.paliers.findIndex(x => n < x);
    const gain = ['cette idée de page', 'un papier offert', 'une couverture pour ton journal'][i];
    return `<button type="button" class="atelier-ligne${n >= D.paliers[0] ? ' ouvert' : ''}" data-atelier="${c.id}">
        <span><b>À créer : ${a.page}</b><small>${i < 0 ? 'Tout est à toi : la page, le papier et la couverture' : `Encore ${pluriel(D.paliers[i] - n, 'sticker')} pour ${gain}`}</small></span>${FLECHE}</button>`;
  }
  function feuilleAtelier(id) {
    const c = collection(id), a = D.ateliers[id], n = nbDe(id);
    const miens = D.stickers.filter(s => s.collection === id && etat.stickers[s.id]).sort((x, y) => ORDRE_RARETE[y.rarete] - ORDRE_RARETE[x.rarete]);
    const etape = (i, titre, detail, visuel) => `<li class="${n >= D.paliers[i] ? 'fait' : ''}"><div class="at-visuel">${visuel}</div><div><b>${titre}</b><small>${n >= D.paliers[i] ? detail : `Encore ${pluriel(D.paliers[i] - n, 'sticker')}`}</small></div></li>`;
    ouvrirFeuille(`<h3>${a.page}</h3>
      <p class="discret">${c.nom} : tu as ${pluriel(n, 'sticker')} pour décorer cette page.</p>
      <ul class="at-etapes">
        ${etape(0, 'L’idée de page', a.questions.join(' · '), `<span class="at-page">${CRAYON}</span>`)}
        ${etape(1, `Le papier ${fond(a.papier).nom}`, 'Il est dans tes fonds', `<img src="${imgFond(a.papier)}" alt="">`)}
        ${etape(2, 'La couverture', 'Elle est dans ton journal', couvertureHTML(`coll:${id}`, 40))}
      </ul>
      ${n >= D.paliers[0] ? '<button class="bouton terracotta plein" id="at-creer" type="button">Créer cette page</button>' : '<button class="bouton plein" id="at-ok" type="button">D’accord</button>'}
      ${n >= D.paliers[2] && etat.carnet.couv !== `coll:${id}` ? '<button class="lien" id="at-couv" type="button">Mettre cette couverture</button>' : ''}`, el => {
      const surClic = (q, g) => { const b = $(q, el); if (b) b.addEventListener('click', g); };
      surClic('#at-ok', fermerFeuille);
      surClic('#at-creer', () => { suivre('page_collection'); commencerPage({ nom: a.page, questions: a.questions, papier: a.papier, stickers: miens.slice(0, 2).map(s => s.id) }); });
      surClic('#at-couv', () => { etat.carnet.couv = `coll:${id}`; sauver(); fermerFeuille(); toast('Ton journal a une nouvelle couverture'); });
    });
  }

  /* ---------- LE CARNET : SON NOM ET SA COUVERTURE ---------- */
  function couverture(id) {
    const base = D.couvertures.find(c => c.id === id);
    if (base) return base;
    const coll = String(id).startsWith('coll:') && collection(id.slice(5)) && D.ateliers[id.slice(5)];
    if (!coll) return D.couvertures[0];
    const miens = D.stickers.filter(s => s.collection === id.slice(5) && etat.stickers[s.id]).sort((a, b) => ORDRE_RARETE[b.rarete] - ORDRE_RARETE[a.rarete]);
    return { id, nom: collection(id.slice(5)).nom, couleurs: coll.couleurs, motif: miens.slice(0, 3).map(s => s.id) };
  }
  const varsCouverture = id => couverture(id).couleurs.map((c, i) => `--c${i + 1}:${c}`).join(';');
  function couvertureHTML(id, pw, nom) {
    const c = couverture(id);
    return `<div class="couv" style="--pw:${pw}px;${varsCouverture(id)}" aria-hidden="true">${(c.motif || []).map((s, i) => `<img class="couv-motif m${i}" src="${imgSticker(s)}" alt="">`).join('')}${nom ? `<div class="couv-etiquette">${echappe(nom)}</div>` : ''}</div>`;
  }
  const nomCarnet = () => etat.carnet.nom || 'Mon journal';
  const couverturesAMoi = () => [...D.couvertures.filter(c => !c.gagner || etat.carnet.gagnees.includes(c.id)).map(c => c.id), ...etat.carnet.gagnees.filter(id => id.startsWith('coll:'))];
  function champsCarnet() {
    const miennes = couverturesAMoi();
    return `<div class="carnet-apercu" id="cn-apercu">${couvertureHTML(etat.carnet.couv, 132, nomCarnet())}</div>
      <label class="invisible" for="cn-nom">Le nom de mon journal</label>
      <input class="champ" id="cn-nom" type="text" maxlength="28" placeholder="Mon journal" value="${echappe(etat.carnet.nom)}" autocomplete="off">
      <div class="couvertures" role="radiogroup" aria-label="Couverture">${miennes.map(id => `<button type="button" role="radio" aria-checked="${etat.carnet.couv === id}" data-couv="${echappe(id)}" aria-label="${echappe(couverture(id).nom)}">${couvertureHTML(id, 48)}</button>`).join('')}</div>
      <p class="discret cn-venir">D'autres couvertures se gagnent avec tes premiers souvenirs et tes collections.</p>`;
  }
  function brancherCarnet(el) {
    const champ = $('#cn-nom', el);
    const apercu = () => { $('#cn-apercu', el).innerHTML = couvertureHTML(etat.carnet.couv, 132, nomCarnet()); };
    champ.addEventListener('input', () => { etat.carnet.nom = champ.value.trim(); sauver(); apercu(); suivre('nom_du_journal'); });
    $$('[data-couv]', el).forEach(b => b.addEventListener('click', () => {
      etat.carnet.couv = b.dataset.couv; sauver(); apercu(); suivre('couverture');
      $$('[data-couv]', el).forEach(x => x.setAttribute('aria-checked', String(x === b)));
    }));
  }
  function feuilleCarnet() {
    ouvrirFeuille(`<div class="detail"><h3>Mon journal</h3><p class="discret">Donne-lui un nom, choisis sa couverture.</p>${champsCarnet()}
      <button class="bouton terracotta plein" id="cn-ok" type="button">C'est bon</button></div>`, el => {
      brancherCarnet(el);
      $('#cn-ok', el).addEventListener('click', fermerFeuille);
    }, { fermeture: () => { if (ecranCourant === 'journal') rendreJournal(); } });
  }
  // En haut du journal : le carnet, et la prochaine lettre qui attend son jour.
  function rendreCarnet() {
    const z = $('#journal-carnet'), pages = etat.pages.filter(remplie), n = pages.length;
    $('#journal-titre').textContent = nomCarnet();
    const l = etat.lettres.filter(x => !x.ouverte).sort((a, b) => a.arrive.localeCompare(b.arrive))[0];
    const arrivee = l && l.arrive <= aujourdhui();
    const jourLettre = l && (l.arrive < jourDecale(0, -7) ? dateDe(l.arrive).toLocaleDateString('fr-FR', { weekday: 'long' }) : `le ${dateComplete(l.arrive)}`);
    z.innerHTML = `${n ? `<button type="button" class="carte carnet-carte" id="cn-ouvrir">${couvertureHTML(etat.carnet.couv, 74, nomCarnet())}
        <span><b>${pluriel(n, 'page')}</b><small>Commencé le ${dateComplete(pages.map(p => p.date).sort()[0])}</small><em>Changer son nom ou sa couverture</em></span></button>` : ''}
      ${l ? `<button type="button" class="carte lettre-fermee" id="cn-lettre"><i class="lf-sceau">${FLEUR}</i><span><b>${arrivee ? 'Ta lettre est arrivée' : `À ouvrir ${jourLettre}`}</b><small>De ta part, ${ilYa(l.ecrite)}.</small></span></button>` : ''}`;
    if ($('#cn-ouvrir', z)) $('#cn-ouvrir', z).addEventListener('click', feuilleCarnet);
    if (l) $('#cn-lettre', z).addEventListener('click', () => (arrivee ? ouvrirLettre(l) : toast(`Elle s’ouvrira le ${dateDe(l.arrive).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`)));
  }

  /* ---------- « MES PREMIERS SOUVENIRS » ---------- */
  // Trois pages pour lancer son journal. Pas de date limite, rien à perdre, et on peut dire non.
  const etapesFaites = () => D.premiersSouvenirs.filter(e => etat.projet.etapes[e.id]);
  const projetOuvert = () => !etat.projet.ferme && !etat.projet.recompense;
  // Appelée chaque fois qu'une page créée par elle est rangée.
  function apresCreation(page) {
    noterNiveau('creation');
    demanderDeGarder();
    if (!projetOuvert()) return;
    const e = etat.projet.etapes;
    if (page.projet && !e[page.projet]) e[page.projet] = page.date;
    else if (!e.moment && !Object.values(e).includes(page.date)) e.moment = page.date; // la toute première page compte toujours
    sauver();
    if (etapesFaites().length === D.premiersSouvenirs.length) suivre('premiers_souvenirs');
  }
  function rendreProjet() {
    const z = $('#accueil-projet');
    if (!projetOuvert()) { z.innerHTML = ''; return; }
    const faites = etapesFaites(), total = D.premiersSouvenirs.length;
    if (faites.length === total) {
      z.innerHTML = `<button type="button" class="carte projet-carte fini" id="pj-cadeau">${couvertureHTML('souvenirs', 62)}
          <span><small class="surtitre">Tes trois premiers souvenirs sont là</small><b class="titre-2">Un cadeau t'attend</b><small class="discret">Une couverture, et trois stickers dans la collection de ton choix.</small></span></button>`;
      $('#pj-cadeau', z).addEventListener('click', recompenseProjet);
      return;
    }
    const suite = D.premiersSouvenirs.find(e => !etat.projet.etapes[e.id]);
    const auj = pageDu(aujourdhui()), prise = !!auj && creee(auj);
    z.innerHTML = `<div class="carte projet-carte">
        <div class="pj-entete"><div><p class="surtitre">Mes premiers souvenirs</p><h2 class="titre-2">Trois pages pour commencer</h2></div><span class="serie-compte">${faites.length} / ${total}</span></div>
        <ol class="pj-etapes">${D.premiersSouvenirs.map(e => { const p = etat.projet.etapes[e.id] && pageDu(etat.projet.etapes[e.id]);
          return `<li class="${etat.projet.etapes[e.id] ? 'faite' : e === suite ? 'suite' : ''}"><div class="pj-vignette" data-v="${echappe(p ? p.date : '')}"></div><small>${e.nom}</small></li>`; }).join('')}</ol>
        ${prise ? `<p class="discret pj-suite">La prochaine : « ${suite.nom} ». Une page neuve t'attend demain, ou un autre jour.</p>`
          : `<button class="bouton terracotta petit" id="pj-suite" type="button">${suite.nom}</button>`}
        <p class="discret pj-note">À la fin, une couverture et trois stickers. Pas de date limite.</p>
        <button class="lien" id="pj-non" type="button">Non merci</button>
      </div>`;
    $$('[data-v]', z).forEach(v => { const p = v.dataset.v && pageDu(v.dataset.v); if (p) v.appendChild(rendrePage(p, 54)); });
    if ($('#pj-suite', z)) $('#pj-suite', z).addEventListener('click', () => { const m = modele(suite.id); commencerPage({ nom: m.nom, questions: m.questions, projet: suite.id }); });
    $('#pj-non', z).addEventListener('click', () => { etat.projet.ferme = true; sauver(); rendreProjet(); });
  }
  // La récompense : la couverture, et trois stickers qui manquent dans la collection de son choix.
  function recompenseProjet() {
    const manquants = id => D.stickers.filter(s => s.collection === id && !etat.stickers[s.id] && s.rarete !== 'legendaire');
    const choix = D.collections.filter(c => manquants(c.id).length >= 3).sort((a, b) => nbDe(b.id) - nbDe(a.id)).slice(0, 4);
    const donner = lot => {
      if (etat.projet.recompense) return;
      etat.projet.recompense = true;
      if (!etat.carnet.gagnees.includes('souvenirs')) etat.carnet.gagnees.push('souvenirs');
      etat.carnet.couv = 'souvenirs';
      lot.forEach(s => { etat.stickers[s.id] = 1; noterDecouverte('sticker', s.id); });
      sauver();
      ouvrirFeuille(`<div class="detail"><h3>${lot.length ? 'Ils sont à toi' : 'Elle est à toi'}</h3>
        <div class="pj-lot">${lot.map(s => `<figure><img src="${imgSticker(s.id)}" alt=""><figcaption>${s.nom}</figcaption></figure>`).join('')}</div>
        <button class="bouton terracotta plein" id="pj-ok" type="button">Voir mon journal</button></div>`, el => $('#pj-ok', el).addEventListener('click', () => { aller('journal'); annoncerProgres(); }));
    };
    ouvrirFeuille(`<div class="detail"><div class="carnet-apercu">${couvertureHTML('souvenirs', 132, nomCarnet())}</div>
      <h3>Tes premiers souvenirs</h3>
      <p class="discret">Trois pages, et ton journal a déjà une histoire. Cette couverture est à toi. ${choix.length ? 'Choisis aussi une collection : trois stickers qui te manquent vont la rejoindre.' : ''}</p>
      ${choix.length ? `<div class="modeles">${choix.map(c => `<button type="button" class="modele" data-c="${c.id}"><b>${c.nom}</b><small>${c.sousTitre}</small></button>`).join('')}</div>` : '<button class="bouton terracotta plein" id="pj-seule" type="button">Merci !</button>'}</div>`, el => {
      $$('[data-c]', el).forEach(b => b.addEventListener('click', () => donner(manquants(b.dataset.c).sort(() => Math.random() - .5).slice(0, 3))));
      if ($('#pj-seule', el)) $('#pj-seule', el).addEventListener('click', () => donner([]));
    });
  }

  /* ---------- REVENIR APRÈS UNE ABSENCE ---------- */
  // Une semaine sans ouvrir Yori : on l'accueille, sans compter les jours ni rien reprocher.
  let jourVisite = null;
  function noterVisite() {
    const auj = aujourdhui(), avant = etat.profil.visite;
    jourVisite = auj;
    if (avant && avant < auj && ageDe(avant) >= 7 && etat.pages.some(remplie)) etat.profil.retour = auj;
    if (mesure) mesure.ouvrir({ connue: ARRIVEE || !avant && (etat.pages.length > 0 || !!etat.derniereEnveloppe) });
    if (avant !== auj) { etat.profil.visite = auj; sauver(); }
  }
  const pageFaiteAujourdhui = () => { const p = pageDu(aujourdhui()); return !!p && creee(p); };
  const enRetour = () => etat.profil.retour === aujourdhui() && !pageFaiteAujourdhui();
  function rendreRetour() {
    const z = $('#accueil-retour');
    if (!enRetour()) { z.innerHTML = ''; return; }
    const derniere = pagesSouvenirs().sort((a, b) => b.date.localeCompare(a.date))[0];
    z.innerHTML = `<div class="carte retour-carte">
        <h2 class="titre-2">Contente de te retrouver${etat.profil.pseudo ? `, ${echappe(etat.profil.pseudo)}` : ''}</h2>
        <p class="discret">Ton journal est resté tel que tu l'avais laissé. Par quoi as-tu envie de reprendre ?</p>
        <div class="rt-choix">
          ${derniere && !etat.profil.sansSouvenirs ? `<button type="button" class="choix" id="rt-revoir"><div class="rt-page"></div><span>Revoir ma dernière page<small>${dateLongue(derniere.date)}</small></span>${FLECHE}</button>` : ''}
          <button type="button" class="choix" id="rt-raconter"><i class="cp-icone">${CRAYON}</i><span>Raconter ces derniers jours<small>Une seule page, en quelques mots</small></span>${FLECHE}</button>
        </div>
        ${enveloppeDispo() ? '<p class="discret rt-env">Ou ouvre ton enveloppe, juste en dessous, et commence tranquillement.</p>' : ''}
      </div>`;
    if ($('#rt-revoir', z)) { $('.rt-page', z).appendChild(rendrePage(derniere, 44)); $('#rt-revoir', z).addEventListener('click', () => ouvrirLecture(derniere, { titre: 'Ta dernière page' })); }
    $('#rt-raconter', z).addEventListener('click', () => { const m = modele('ces_jours'); commencerPage({ nom: m.nom, questions: m.questions }); });
  }

  /* ---------- LES RENDEZ-VOUS : DIMANCHE, DÉBUT ET FIN DE MOIS ---------- */
  // Un seul à la fois, toujours facultatif. Une image et une question, jamais une prédiction.
  function rituelDuJour() {
    if (!etat.pages.some(creee) || enRetour()) return null;
    const d = new Date(), iso = aujourdhui(), mois = iso.slice(0, 7), r = etat.rituels;
    const dernierJour = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const pagesDuMois = etat.pages.filter(p => creee(p) && p.date.startsWith(mois)).length;
    if (!etat.profil.sansCartes && d.getDate() <= 3 && r.mois !== mois && r.moisNon !== mois) return 'mois';
    if (d.getDate() >= dernierJour - 2 && pagesDuMois >= 2 && r.bilan !== mois) return 'bilan';
    if (!etat.profil.sansCartes && d.getDay() === 0 && r.dimanche !== iso) return 'dimanche';
    return null;
  }
  function rendreRituel() {
    const z = $('#accueil-rituel'), quoi = rituelDuJour();
    if (!quoi) { z.innerHTML = ''; return; }
    const nomMois = new Date().toLocaleDateString('fr-FR', { month: 'long' });
    const t = {
      dimanche: ['Le rendez-vous du dimanche', 'Choisis ta carte', 'Trois cartes posées face cachée. Prends celle qui t’attire : elle te pose une question, rien de plus.', 'Choisir ma carte'],
      mois: [`Pour commencer ${nomMois}`, 'Ta carte du mois', 'Une image et une question, à garder dans un coin de la tête jusqu’au mois prochain.', 'Choisir ma carte'],
      bilan: [`${capitale(nomMois)} se termine`, 'Ton mois en une page', 'Le meilleur moment, ce que tu as appris, quelqu’un à remercier : réponds à ce qui te parle.', 'Faire ma page'],
    }[quoi];
    z.innerHTML = `<div class="carte rituel-carte">
        ${quoi === 'bilan' ? '' : `<div class="rituel-cartes" aria-hidden="true">${[0, 1, 2].map(() => `<img src="${imgInspiration('dos')}" alt="">`).join('')}</div>`}
        <p class="surtitre">${t[0]}</p><h2 class="titre-2">${t[1]}</h2><p class="discret">${t[2]}</p>
        <button class="bouton petit" id="rit-oui" type="button">${t[3]}</button><button class="lien" id="rit-non" type="button">Pas cette fois</button></div>`;
    const noter = () => {
      if (quoi === 'dimanche') etat.rituels.dimanche = aujourdhui();
      else etat.rituels[quoi === 'mois' ? 'moisNon' : 'bilan'] = aujourdhui().slice(0, 7);
      sauver();
    };
    $('#rit-non', z).addEventListener('click', () => { noter(); rendreRituel(); });
    $('#rit-oui', z).addEventListener('click', () => {
      if (quoi !== 'bilan') { choisirCarte(quoi); return; }
      const m = modele('bilan');
      noter(); suivre('bilan_du_mois');
      commencerPage({ nom: m.nom, questions: m.questions });
    });
  }
  function choisirCarte(quoi) {
    const trois = [...D.inspirations].sort(() => Math.random() - .5).slice(0, 3);
    ouvrirFeuille(`<div class="detail"><h3>${quoi === 'mois' ? 'Ta carte du mois' : 'Ta carte du dimanche'}</h3>
      <p class="discret" id="cc-consigne">Touche celle qui t'attire.</p>
      <div class="cc-trois">${trois.map((c, i) => `<button type="button" class="cc-carte" data-i="${i}" aria-label="Carte ${i + 1}"><img src="${imgInspiration('dos')}" alt=""></button>`).join('')}</div>
      <div id="cc-suite" aria-live="polite"></div></div>`, el => {
      let choisie = false;
      $$('.cc-carte', el).forEach(b => b.addEventListener('click', () => {
        if (choisie) return;
        choisie = true;
        const c = trois[Number(b.dataset.i)];
        if (!etat.inspirations[c.id]) noterDecouverte('sticker', `carte:${c.id}`);
        etat.inspirations[c.id] = (etat.inspirations[c.id] || 0) + 1;
        etat.carteDuJour = { date: aujourdhui(), id: c.id };
        if (quoi === 'mois') { etat.rituels.mois = aujourdhui().slice(0, 7); etat.rituels.carteMois = c.id; } else etat.rituels.dimanche = aujourdhui();
        sauver();
        suivre(quoi === 'mois' ? 'carte_du_mois' : 'carte_dimanche');
        vibrer(20);
        $$('.cc-carte', el).forEach(x => { x.classList.add(x === b ? 'choisie' : 'partie'); if (x !== b) { x.disabled = true; x.setAttribute('aria-hidden', 'true'); } });
        b.innerHTML = oracleHTML(c); b.setAttribute('aria-label', c.nom);
        $('#cc-consigne', el).textContent = '';
        $('#cc-suite', el).innerHTML = `<p class="inspi-question sombre">${c.question}</p>
          <div class="actions"><button class="bouton terracotta plein" id="cc-ecrire" type="button">Y répondre dans ma page</button><button class="lien" id="cc-garder" type="button">La garder en tête</button></div>`;
        $('#cc-ecrire', el).addEventListener('click', () => { fermerFeuille(); ecrireAvecCarte(c.id); });
        $('#cc-garder', el).addEventListener('click', fermerFeuille);
      }));
    }, { fermeture: () => { if (ecranCourant === 'accueil') setTimeout(() => { if (ecranCourant === 'accueil') rendreAccueil(); }, 0); } });
  }

  /* ---------- OFFRIR UN DOUBLON ---------- */
  // Le cadeau voyage dans le lien (pas de serveur dans ce prototype).
  const versCode = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const depuisCode = c => { try { return JSON.parse(decodeURIComponent(escape(atob(c.replace(/-/g, '+').replace(/_/g, '/'))))); } catch { return null; } };

  async function offrir(type, id) {
    const cle = type === 'sticker' ? 'stickers' : 'fonds';
    if ((etat[cle][id] || 0) < 2) return;
    etat[cle][id]--;
    sauver();
    const code = versCode({ t: type === 'sticker' ? 's' : 'f', i: id, d: (etat.profil.pseudo || '').slice(0, 20), n: Math.random().toString(36).slice(2, 10) });
    const url = `${ADRESSE_APP}?cadeau=${code}`;
    const texte = 'Une petite enveloppe pour toi sur Yori';
    fermerFeuille();
    rendreCollection();
    try {
      if (navigator.share) { await navigator.share({ title: 'Yori', text: texte, url }); toast('Enveloppe envoyée'); return; }
    } catch (e) {
      if (!(e && e.name === 'AbortError')) { /* on passe à la copie */ }
    }
    try { await navigator.clipboard.writeText(url); toast('Lien copié, envoie-le à ton amie'); }
    catch { ouvrirFeuille(`<h3>Ton enveloppe est prête</h3><p class="discret">Copie ce lien et envoie-le à ton amie.</p><input class="champ" style="font-size:13px;height:48px" readonly value="${echappe(url)}">`); }
  }

  // À l'ouverture d'un lien cadeau : on le met de côté, puis on l'affiche dès que l'app est prête.
  (() => {
    const code = new URLSearchParams(location.search).get('cadeau');
    if (!code) return;
    const c = code.length <= 600 ? F.cadeau(depuisCode(code)) : null;
    try { history.replaceState(null, '', location.pathname); } catch { /* rien */ }
    if (!c) return;
    const existe = c.t === 's' ? sticker(c.i) : fond(c.i);
    if (!existe) return;
    if (etat.cadeauxRecus.includes(c.n)) { etat.cadeauEnAttente = null; setTimeout(() => toast('Cette enveloppe est déjà dans ta collection'), 800); return; }
    etat.cadeauEnAttente = c;
    sauver();
  })();

  function montrerCadeau() {
    const c = etat.cadeauEnAttente;
    if (!c) return;
    const type = c.t === 's' ? 'sticker' : 'fond';
    const x = type === 'sticker' ? sticker(c.i) : fond(c.i);
    if (!x) { etat.cadeauEnAttente = null; sauver(); return; }
    const r = RARETES[x.rarete];
    ouvrirFeuille(`<div class="detail">
        <p class="surtitre">${c.d ? `${echappe(c.d)} t'envoie une enveloppe` : 'Une enveloppe pour toi'}</p>
        <div class="grand${type === 'fond' ? ' fond' : ''}"><img src="${type === 'sticker' ? imgSticker(c.i) : imgFond(c.i)}" alt=""></div>
        <span class="etiquette ${x.rarete}" style="--c:${r.couleur}">${r.nom} · ${type === 'fond' ? 'Fond' : 'Sticker'}</span>
        <h3 style="margin-top:6px">${x.nom}</h3>
        <div class="actions"><button class="bouton terracotta plein" id="cadeau-ok" type="button">Ranger dans ma collection</button></div>
      </div>`, el => $('#cadeau-ok', el).addEventListener('click', () => {
        const cle = type === 'sticker' ? 'stickers' : 'fonds';
        if (!etat[cle][c.i]) noterDecouverte(type, c.i);
        etat[cle][c.i] = (etat[cle][c.i] || 0) + 1;
        etat.cadeauxRecus.push(c.n);
        etat.cadeauEnAttente = null;
        sauver();
        fermerFeuille();
        toast(`${x.nom} rejoint ta collection`);
        annoncerProgres();
        if (ecranCourant === 'collection') rendreCollection();
      }));
  }

  /* ---------- LETTRES AU FUTUR ---------- */
  // On écrit à soi-même ; la lettre arrive dans un mois, six mois ou un an, comme une enveloppe.
  const DELAIS = [['j7', 'Une semaine'], ['1', 'Un mois'], ['6', 'Six mois'], ['12', 'Un an']];
  const dansDelai = v => (v === 'j7' ? jourDecale(0, -7) : dansMois(Number(v)));
  const dansMois = n => { const d = new Date(); return isoDe(new Date(d.getFullYear(), d.getMonth() + n, d.getDate())); };
  const dateComplete = iso => dateDe(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const lettresArrivees = () => etat.lettres.filter(l => !l.ouverte && l.arrive <= aujourdhui());
  function ilYa(iso) {
    const a = dateDe(iso), b = new Date();
    const mois = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
    if (mois >= 12) return mois >= 24 ? `il y a ${Math.floor(mois / 12)} ans` : 'il y a un an';
    if (mois >= 2) return `il y a ${mois} mois`;
    const jours = ageDe(iso);
    if (jours >= 28) return 'il y a un mois';
    if (jours >= 14) return 'il y a quelques semaines';
    if (jours >= 7) return 'il y a une semaine';
    return jours === 0 ? 'aujourd’hui' : jours === 1 ? 'hier' : 'il y a quelques jours';
  }

  function ecrireLettre() {
    let delai = etat.lettres.length ? '1' : 'j7'; // la première arrive vite, pour goûter au plaisir de la recevoir
    ouvrirFeuille(`<h3>Une lettre pour plus tard</h3>
      <p class="discret">Écris à la personne que tu seras. Personne d'autre ne la lira.</p>
      <textarea class="lettre-champ" id="lt-texte" maxlength="2000" placeholder="Chère moi du futur,"></textarea>
      <div class="titre-groupe">Elle arrivera dans</div>
      <div class="choix-ligne quatre" role="radiogroup" aria-label="Quand arrivera la lettre">${DELAIS.map(([v, n]) => `<button type="button" role="radio" aria-checked="${v === delai}" class="${v === delai ? 'actif' : ''}" data-d="${v}">${n}</button>`).join('')}</div>
      <button class="bouton terracotta plein" id="lt-sceller" type="button" style="margin-top:16px" disabled>Sceller ma lettre</button>`, el => {
      const champ = $('#lt-texte', el), go = $('#lt-sceller', el);
      champ.addEventListener('input', () => { go.disabled = champ.value.trim().length < 3; });
      $$('[data-d]', el).forEach(b => b.addEventListener('click', () => {
        delai = b.dataset.d;
        $$('[data-d]', el).forEach(x => { x.classList.toggle('actif', x === b); x.setAttribute('aria-checked', String(x === b)); });
      }));
      go.addEventListener('click', () => {
        const lettre = { id: Date.now().toString(36), ecrite: aujourdhui(), arrive: dansDelai(delai), texte: champ.value.trim(), ouverte: false };
        etat.lettres.push(lettre);
        sauver();
        suivre('lettre_ecrite');
        $('#feuille-contenu').innerHTML = `<div class="detail lettre-scellee">
            <div class="scene-mini">${dessinEnveloppe()}</div>
            <h3>Ta lettre est scellée</h3>
            <p class="discret">Elle t'attendra ici le ${dateComplete(lettre.arrive)}.</p>
            <div class="actions"><button class="bouton plein" id="lt-ok" type="button">Parfait</button></div></div>`;
        vibrer(20);
        $('#lt-ok').addEventListener('click', () => { fermerFeuille(); rafraichirEcran(); });
      });
    });
  }

  function rendreLettreAccueil() {
    const z = $('#accueil-lettre');
    const l = lettresArrivees()[0];
    if (!l) { z.innerHTML = ''; return; }
    z.innerHTML = `<button class="enveloppe-carte lettre-arrivee" id="btn-lettre" type="button">
        <span class="badge-nouveau">Lettre</span>
        <div class="scene-mini">${dessinEnveloppe()}</div>
        <h2 class="titre-2">Une lettre de toi vient d'arriver</h2>
        <p class="discret">Écrite ${ilYa(l.ecrite)}, le ${dateComplete(l.ecrite)}.</p>
      </button>`;
    $('#btn-lettre').addEventListener('click', () => ouvrirLettre(l));
  }

  // L'ouverture reprend le geste de l'enveloppe du jour, sur l'écran plein.
  function ouvrirLettre(l) {
    aller('moment');
    const ecran = $('#ecran-moment');
    ecran.classList.remove('ferme', 'scelle');
    $('#moment-scene').innerHTML = `<div class="lettre-scene">${dessinEnveloppe('lettre')}</div>`;
    $('#moment-texte').innerHTML = `<p class="surtitre">Écrite ${ilYa(l.ecrite)}</p><h1 class="ob-titre">Une lettre de toi</h1>`;
    $('#moment-bas').innerHTML = '<p class="ob-note">Touche l’enveloppe pour l’ouvrir</p>';
    const env = $('#moment-scene .enveloppe');
    rendreActivable(env, 'Ouvrir la lettre');
    setTimeout(() => env.focus({ preventScroll: true }), 300);
    env.addEventListener('click', () => {
      if (env.classList.contains('ouvre')) return;
      env.classList.add('ouvre');
      vibrer(15);
      setTimeout(() => {
        l.ouverte = aujourdhui();
        sauver();
        suivre('lettre_ouverte');
        noterNiveau('attachement');
        $('#moment-scene').innerHTML = `<article class="lettre-papier">
            <p class="lp-date">Le ${dateComplete(l.ecrite)}</p>
            <div class="lp-texte">${echappe(l.texte)}</div>
          </article>`;
        $('#moment-texte').innerHTML = '';
        $('#moment-bas').innerHTML = `
          <button class="bouton terracotta plein" id="lt-repondre" type="button">Écrire la suivante</button>
          <button class="bouton contour plein" id="lt-ranger" type="button">Ranger ma lettre</button>`;
        $('#lt-ranger').addEventListener('click', () => aller('accueil'));
        $('#lt-repondre').addEventListener('click', () => { aller('accueil'); ecrireLettre(); });
      }, 1300);
    });
  }

  function relireLettre(l) {
    ouvrirFeuille(`<article class="lettre-papier dans-feuille">
        <p class="lp-date">Le ${dateComplete(l.ecrite)}</p>
        <div class="lp-texte">${echappe(l.texte)}</div>
      </article>`);
  }

  /* ---------- OUTIL DE TEST : PAGES D'EXEMPLE ---------- */
  function creerPagesExemple() {
    const textes = [
      'Balade au marché avec maman, on a pris des fraises et des pivoines.',
      'Révisions à la bibliothèque. J’ai enfin compris le chapitre trois !',
      'Soirée film avec Inès. On a ri jusqu’aux larmes.',
      'Premier matcha de la saison, sur le balcon, au soleil.',
      'Journée tranquille. J’ai commencé un nouveau carnet de dessins.',
      'Appel avec mamie, elle m’a raconté son voyage en train.',
      'J’ai osé prendre la parole en cours. Petite victoire !',
      'Pluie toute la journée, plaid et lecture. Parfait.',
      'Pique-nique au parc, le ciel était rose en rentrant.',
      'Concert ce soir. J’ai encore la musique dans la tête.',
    ];
    const decalages = [[1, 0], [0, 7], [0, 3], [0, 5], [0, 10], [0, 14], [0, 18], [0, 23], [1, 4], [1, 9]];
    const stickersDispo = D.stickers.filter(s => s.rarete === 'commun').map(s => s.id);
    const fondsDispo = ['coton', 'ligne', 'grid', 'aquarelle_creme', 'papier_dechire', 'carreaux_seyes'];
    let ajoutees = 0;
    decalages.forEach(([m, j], k) => {
      const iso = jourDecale(m, j);
      if (pageDu(iso)) return;
      const choisis = [0, 1].map(i => stickersDispo[(hachage(iso) + i * 17) % stickersDispo.length]);
      choisis.forEach(id => { etat.stickers[id] = etat.stickers[id] || 1; });
      const f = fondsDispo[k % fondsDispo.length];
      etat.fonds[f] = etat.fonds[f] || 1;
      etat.pages.push({
        date: iso, fond: f, texte: textes[k % textes.length], police: 'caveat', encre: null, taille: 1, fit: 1,
        humeur: etat.profil.consentHumeur ? D.humeurs[k % 3].id : null,
        stickers: choisis.map((id, i) => ({ uid: iso + i, id, x: i ? .72 : .28, y: i ? .78 : .64, s: .9, r: i ? 7 : -6 })),
      });
      ajoutees++;
    });
    sauver();
    return ajoutees;
  }

  /* ---------- SAUVEGARDE EN LIGNE (compte facultatif) ---------- */
  // Le journal reste sur le téléphone. Avec un compte, une copie part sur le serveur de Yori et se
  // retrouve sur un autre appareil. Le rapprochement entre les deux est dans sauvegarde.js.
  const COMPTES_OUVERTS = true; // mettre false pour recacher la sauvegarde (elle reste alors visible avec ?comptes=1)
  const CONFIDENTIALITE = 'confidentialite.html'; // rangée avec l'app, donc en ligne partout où l'app l'est
  const stockageJSON = cle => ({
    lire: () => { try { return JSON.parse(localStorage.getItem(cle)); } catch { return null; } },
    ecrire: v => { try { localStorage.setItem(cle, JSON.stringify(v)); } catch { /* rien */ } },
    effacer: () => { try { localStorage.removeItem(cle); } catch { /* rien */ } },
  });
  const serveur = window.YoriServeur && window.YoriSauvegarde ? window.YoriServeur.creer({
    url: SERVEUR.url, cle: SERVEUR.cle, stockage: stockageJSON('yori.session'),
    verrou: navigator.locks ? (nom, f) => navigator.locks.request(nom, f) : null,
  }) : null;
  const comptesDemandes = (() => {
    try {
      const q = new URLSearchParams(location.search).get('comptes');
      if (q === '1') localStorage.setItem('yori.comptes', '1');
      if (q === '0') localStorage.removeItem('yori.comptes');
      return localStorage.getItem('yori.comptes') === '1';
    } catch { return false; }
  })();
  const metaSauvegarde = stockageJSON('yori.sauvegarde');
  const comptesVisibles = () => !!serveur && (COMPTES_OUVERTS || comptesDemandes || !!serveur.session || !!metaSauvegarde.lire());
  // Une sauvegarde existait sur ce téléphone, mais la session a expiré : il faut se reconnecter.
  const sauvegardeEnPause = () => !!serveur && !serveur.session && !!metaSauvegarde.lire();

  const sauvegardeAConfirmer = () => !!serveur && !!serveur.session && !sauvegarde.acceptee;
  // Ce téléphone contient-il déjà quelque chose de personnel ?
  const journalPresent = () => etat.pages.some(p => remplie(p) || p.humeur) || !!etat.lettres.length || !!etat.persos.length || !!etat.copies.length;

  async function lirePhoto(cle) {
    try {
      const db = await basePhotos;
      return await new Promise(ok => {
        const r = db.transaction('photos').objectStore('photos').get(cle);
        r.onsuccess = () => ok(r.result || null);
        r.onerror = () => ok(null);
      });
    } catch { return null; }
  }
  function rafraichirEcran() {
    if (ecranCourant === 'accueil') rendreAccueil();
    else if (ecranCourant === 'journal') rendreJournal();
    else if (ecranCourant === 'collection') rendreCollection();
    else if (ecranCourant === 'plus') rendrePlus();
    else if (ecranCourant === 'editeur' && edition) monterPageEditeur();
  }
  const sauvegarde = serveur ? window.YoriSauvegarde.creer({
    serveur,
    lireEtat: () => etat,
    // Ce qui revient du serveur. La page ouverte dans l'éditeur n'est jamais remplacée sous les doigts.
    appliquer(changements, options) {
      const occupes = new Set();
      if (edition) occupes.add('page|' + edition.page.date);
      const finiAvant = etat.profil.onboardingFini;
      const r = window.YoriSauvegarde.appliquerAuJournal(etat, changements, { ...options, occupes });
      completerEtat();
      sauverIci();
      if (!finiAvant && etat.profil.onboardingFini && ecranCourant === 'onboarding') aller('accueil');
      else if (ecranCourant !== 'editeur') rafraichirEcran();
      return r;
    },
    lireMeta: metaSauvegarde.lire,
    ecrireMeta: m => (m ? metaSauvegarde.ecrire(m) : metaSauvegarde.effacer()),
    lirePhoto,
    ecrirePhoto: enregistrerPhoto,
    aPhoto: async c => photosURL.has(c) || !!(await lirePhoto(c)),
  }) : null;

  let minuterieSync = null;
  async function lancerSauvegarde() {
    if (!sauvegarde || !serveur.session) return null;
    clearTimeout(minuterieSync);
    const b = await sauvegarde.synchroniser();
    if (!b || b.vu) return b;
    b.vu = true;
    if (b.photosRecues) rafraichirEcran();
    if (b.misDeCote.length) {
      etat.profil.copiesAVoir = true; sauverIci();
      toast('Une page existait en deux versions : les deux sont gardées');
      if (ecranCourant === 'accueil') rendreSuggestion();
    }
    return b;
  }
  function planifierSauvegarde(delai = 8000) {
    if (!sauvegarde || !serveur.session) return;
    clearTimeout(minuterieSync);
    minuterieSync = setTimeout(lancerSauvegarde, delai);
  }
  apresSauver = () => planifierSauvegarde();

  function messageServeur(e, contexte) {
    if (!e || e.genre === 'reseau') return 'Pas de connexion pour l’instant. Réessaie quand tu as du réseau.';
    const t = `${e.code} ${e.message}`.toLowerCase();
    if (e.statut === 429 || /rate.?limit|security purposes/.test(t)) return 'Un code vient déjà de partir. Attends une minute avant d’en redemander un.';
    if (/not.?authorized/.test(t)) return 'La sauvegarde ouvre très bientôt pour tout le monde. Encore un peu de patience.';
    if (contexte === 'code') return 'Ce code n’est pas le bon, ou il a expiré. Demande-en un nouveau.';
    if (/email/.test(t) && /invalid|valid/.test(t)) return 'Vérifie ton adresse e-mail.';
    return 'Ça n’a pas marché cette fois. Réessaie dans un instant.';
  }
  try { localStorage.removeItem('yori.connexion'); } catch { /* rien */ } // ne sert plus : le code se recopie dans l'app, nulle part ailleurs

  // Étape 1 : l'adresse e-mail.
  function feuilleSauvegarde(opts = {}) {
    if (!serveur) return;
    const retrouver = !!opts.retrouver || sauvegardeEnPause();
    const avecHumeurs = !retrouver && etat.profil.consentHumeur && etat.pages.some(p => p.humeur);
    ouvrirFeuille(`<div class="detail sv">
        <h3>${retrouver ? 'Retrouver mon journal' : 'Sauvegarder mon journal'}</h3>
        <p class="discret">${retrouver
          ? 'Donne l’adresse e-mail de ta sauvegarde : on t’envoie un code pour te reconnaître.'
          : 'Tes pages, ta collection, tes lettres et tes photos seront gardées en lieu sûr, pour les retrouver sur un autre téléphone. Pas de mot de passe : on t’envoie un code par e-mail.'}</p>
        <form id="sv-form" novalidate>
          <label class="invisible" for="sv-email">Ton adresse e-mail</label>
          <input class="champ" id="sv-email" type="email" autocomplete="email" inputmode="email" placeholder="ton@email.com" value="${echappe(opts.email || '')}" required>
          ${avecHumeurs ? `<label class="consentement"><input type="checkbox" id="sv-humeurs"><span>Sauvegarder aussi mes humeurs. Sans cette case, elles restent sur ce téléphone.</span></label>` : ''}
          <button class="bouton terracotta plein" type="submit">Recevoir mon code</button>
        </form>
        <p class="sg-mentions">Ton e-mail sert seulement à te reconnaître. Chaque journal est fermé à clé : aucun autre compte ne peut l’ouvrir. Tu peux tout supprimer quand tu veux. <a href="${CONFIDENTIALITE}" target="_blank" rel="noopener">Tes données, en clair</a></p>
      </div>`, el => {
      const form = $('#sv-form', el), champ = $('#sv-email', el), btn = $('button', form);
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const email = champ.value.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) { champ.focus(); toast('Vérifie ton adresse e-mail'); return; }
        if (btn.disabled) return;
        const humeurs = !!($('#sv-humeurs', el) && $('#sv-humeurs', el).checked);
        btn.disabled = true; btn.textContent = 'Un instant…';
        try {
          await serveur.demanderCode(email);
          feuilleCode(email, humeurs);
        } catch (err) {
          btn.disabled = false; btn.textContent = 'Recevoir mon code';
          toast(messageServeur(err));
        }
      });
    });
  }
  // Étape 2 : le code reçu par e-mail.
  function feuilleCode(email, humeurs) {
    ouvrirFeuille(`<div class="detail sv">
        <h3>Regarde tes e-mails</h3>
        <p class="discret">On vient d'écrire à <b>${echappe(email)}</b>. Recopie ici le code à 6 chiffres. S'il n'arrive pas, regarde dans tes indésirables.</p>
        <form id="sv-form" novalidate>
          <label class="invisible" for="sv-code">Ton code</label>
          <input class="champ sv-code" id="sv-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456" required>
          <button class="bouton terracotta plein" type="submit">Valider</button>
        </form>
        <button class="lien" id="sv-renvoyer" type="button">Renvoyer un code</button>
        <button class="lien" id="sv-autre" type="button">Changer d'adresse</button>
      </div>`, el => {
      const form = $('#sv-form', el), champ = $('#sv-code', el), btn = $('button', form);
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const code = champ.value.replace(/\D/g, '');
        if (code.length < 6) { champ.focus(); toast('Le code a 6 chiffres'); return; }
        if (btn.disabled) return;
        btn.disabled = true; btn.textContent = 'Un instant…';
        try { await serveur.validerCode(email, code); }
        catch (err) { btn.disabled = false; btn.textContent = 'Valider'; champ.select(); toast(messageServeur(err, 'code')); return; }
        apresConnexion(humeurs);
      });
      $('#sv-autre', el).addEventListener('click', () => feuilleSauvegarde({ email }));
      $('#sv-renvoyer', el).addEventListener('click', async e => {
        e.target.disabled = true;
        try { await serveur.demanderCode(email); toast('Un nouveau code est parti'); }
        catch (err) { toast(messageServeur(err)); }
        setTimeout(() => { e.target.disabled = false; }, 60000); // le serveur n'envoie qu'un e-mail par minute à la même adresse
      });
    });
  }
  // Connectée. S'il y a déjà un journal ici et que ce téléphone n'était pas rattaché à ce compte, on demande d'abord
  // à qui il est : sur un téléphone partagé, le journal de l'une ne doit jamais partir dans le compte de l'autre.
  function apresConnexion(humeurs) {
    if (!sauvegarde.acceptee && journalPresent()) feuilleEstCeLeTien(humeurs);
    else rattacher(humeurs);
  }
  function feuilleEstCeLeTien(humeurs) {
    const pages = etat.pages.filter(remplie).map(p => p.date).sort(), n = pages.length;
    const contenu = [n ? `${n} page${n > 1 ? 's' : ''}` : '', etat.lettres.length ? `${etat.lettres.length} lettre${etat.lettres.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' et ') || 'quelques souvenirs';
    ouvrirFeuille(`<div class="detail sv">
        <h3>C'est bien ton journal ?</h3>
        <p class="discret">Il y a déjà un journal sur ce téléphone${etat.profil.pseudo ? `, au nom de <b>${echappe(etat.profil.pseudo)}</b>` : ''} : ${contenu}${n ? `, la dernière page date du ${dateLongue(pages[n - 1])}` : ''}.</p>
        <p class="discret">Si c'est le tien, on l'ajoute à la sauvegarde de <b>${echappe(serveur.session.email || 'ton compte')}</b>. Rien ne part avant ta réponse.</p>
        <div class="actions">
          <button class="bouton terracotta plein" id="sq-oui" type="button" disabled>Oui, c'est le mien</button>
          <button class="bouton contour plein" id="sq-non" type="button" disabled>Non, il est à quelqu'un d'autre</button>
        </div>
      </div>`, el => {
      const oui = $('#sq-oui', el), non = $('#sq-non', el);
      setTimeout(() => { oui.disabled = non.disabled = false; }, 600); // un double appui sur « Valider » ne répond pas à la place
      oui.addEventListener('click', () => rattacher(humeurs));
      non.addEventListener('click', async () => {
        oui.disabled = non.disabled = true;
        await sauvegarde.renoncer();
        ouvrirFeuille(`<div class="detail sv">
            <h3>Rien n'est parti</h3>
            <p class="discret">Ce journal reste ici, tel qu'il était, et tu n'es plus connectée. Pour retrouver le tien, ouvre Yori sur ton téléphone et touche <b>J'ai déjà un journal</b>.</p>
            <button class="bouton terracotta plein" id="sq-ok" type="button">D'accord</button>
          </div>`, e2 => $('#sq-ok', e2).addEventListener('click', fermerFeuille), { fermeture: rafraichirEcran });
      });
    }, { fermeture: () => setTimeout(() => { if (sauvegardeAConfirmer()) rafraichirEcran(); }, 0) });
  }
  // On enregistre les accords, puis on rapproche le téléphone et le serveur.
  async function rattacher(humeurs) {
    sauvegarde.accepter({ humeurs });
    ouvrirFeuille(`<div class="detail sv"><h3>Un instant…</h3><p class="discret">On met ton journal en lieu sûr.</p></div>`);
    const pagesAvant = etat.pages.length;
    try {
      const o = await sauvegarde.ouvrir({ humeurs: !!humeurs });
      if (o.dejaUnCompte && mesure) mesure.dejaConnue(); else suivre('sauvegarde');
      // Elle avait déjà choisi de sauvegarder ses humeurs : elles reviennent avec ses pages.
      if (o.humeurs && !etat.profil.consentHumeur) { etat.profil.consentHumeur = true; sauverIci(); }
      const b = await lancerSauvegarde();
      if (!b || b.erreur) throw (b && b.erreur) || new Error('sauvegarde');
      const retrouvees = Math.max(0, etat.pages.length - pagesAvant);
      ouvrirFeuille(`<div class="detail sv">
          <div class="scene-mini">${dessinEnveloppe()}</div>
          <h3>${o.dejaUnCompte ? 'Te revoilà !' : 'C’est fait !'}</h3>
          <p class="discret">${retrouvees ? `On a retrouvé ${retrouvees} page${retrouvees > 1 ? 's' : ''} de ton journal. ` : ''}Ton journal est sauvegardé et se mettra à jour tout seul, dès que tu as du réseau.</p>
          <button class="bouton terracotta plein" id="sv-ok" type="button">Parfait</button>
        </div>`, el => $('#sv-ok', el).addEventListener('click', () => { fermerFeuille(); if (etat.profil.onboardingFini && ecranCourant === 'onboarding') aller('accueil'); else rafraichirEcran(); }));
    } catch (err) {
      ouvrirFeuille(`<div class="detail sv">
          <h3>Presque !</h3>
          <p class="discret">Tu es bien connectée, mais la sauvegarde n'a pas pu se terminer. ${err && err.genre === 'reseau' ? 'Elle reprendra toute seule quand tu auras du réseau.' : 'Elle réessaiera toute seule un peu plus tard.'}</p>
          <button class="bouton terracotta plein" id="sv-ok" type="button">D'accord</button>
        </div>`, el => $('#sv-ok', el).addEventListener('click', () => { fermerFeuille(); rafraichirEcran(); }));
    }
  }

  // La carte de l'écran « Moi ».
  const depuis = t => {
    const s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 90) return 'à l’instant';
    if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
    if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
    return `le ${new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
  };
  function texteSauvegarde() {
    const s = sauvegarde.situation, dernier = s.dernier || sauvegarde.dernier;
    if (s.etat === 'en-cours') return 'Sauvegarde en cours…';
    if (s.etat === 'hors-ligne') return 'Pas de connexion : la sauvegarde reprendra toute seule.';
    if (s.etat === 'erreur') return 'La sauvegarde n’a pas pu se faire. Elle réessaiera toute seule.';
    return dernier ? `Dernière sauvegarde ${depuis(dernier)}.` : 'Première sauvegarde en cours…';
  }
  function carteSauvegarde() {
    if (!comptesVisibles()) return '';
    if (sauvegardeAConfirmer()) {
      return `<div class="carte sauvegarde-carte">
          <div class="lc-entete"><div><p class="surtitre">Sauvegarde</p><h2 class="titre-2">Une petite question</h2></div>
            <button class="bouton petit" id="sv-question" type="button">Répondre</button></div>
          <p class="discret">Dis-nous si le journal de ce téléphone est bien le tien. Rien ne part avant ta réponse.</p>
        </div>`;
    }
    if (serveur.session) {
      return `<div class="carte sauvegarde-carte">
          <div class="lc-entete"><div><p class="surtitre">Sauvegarde</p><h2 class="titre-2">Journal à l'abri</h2></div>
            <button class="bouton petit" id="sv-gerer" type="button">Gérer</button></div>
          <p class="discret" id="sv-statut">${texteSauvegarde()}</p>
        </div>`;
    }
    if (sauvegardeEnPause()) {
      return `<div class="carte sauvegarde-carte">
          <div class="lc-entete"><div><p class="surtitre">Sauvegarde</p><h2 class="titre-2">En pause</h2></div>
            <button class="bouton petit" id="sv-ouvrir" type="button">Me reconnecter</button></div>
          <p class="discret">Ton journal est toujours sur ce téléphone. Reconnecte-toi pour que la sauvegarde reprenne.</p>
        </div>`;
    }
    return `<div class="carte sauvegarde-carte">
        <div class="lc-entete"><div><p class="surtitre">Gratuit</p><h2 class="titre-2">Sauvegarder mon journal</h2></div>
          <button class="bouton petit" id="sv-ouvrir" type="button">Sauvegarder</button></div>
        <p class="discret">Pour retrouver tes pages sur un autre téléphone. Aujourd'hui, elles vivent seulement sur celui-ci.</p>
      </div>`;
  }
  function brancherCarteSauvegarde(z) {
    if ($('#sv-ouvrir', z)) $('#sv-ouvrir', z).addEventListener('click', () => feuilleSauvegarde());
    if ($('#sv-question', z)) $('#sv-question', z).addEventListener('click', () => feuilleEstCeLeTien());
    if ($('#sv-gerer', z)) $('#sv-gerer', z).addEventListener('click', feuilleCompte);
  }
  if (sauvegarde) sauvegarde.ecouter(() => { const s = $('#sv-statut'); if (s && serveur.session) s.textContent = texteSauvegarde(); });

  function feuilleCompte() {
    const email = serveur.session && serveur.session.email;
    ouvrirFeuille(`<div class="detail sv">
        <h3>Ma sauvegarde</h3>
        <p class="discret">${email ? `Connectée avec <b>${echappe(email)}</b>. ` : ''}<span id="sv-statut-2">${texteSauvegarde()}</span></p>
        <div class="actions">
          <button class="bouton terracotta plein" id="sc-maintenant" type="button">Sauvegarder maintenant</button>
          ${etat.profil.consentHumeur ? `<label class="consentement"><input type="checkbox" id="sc-humeurs" ${sauvegarde.humeurs ? 'checked' : ''}><span>Sauvegarder aussi mes humeurs. Sans cette case, elles restent sur ce téléphone.</span></label>` : ''}
          <button class="lien" id="sc-donnees" type="button">Télécharger mes données</button>
          <button class="lien" id="sc-sortir" type="button">Me déconnecter</button>
          <button class="lien" id="sc-supprimer" type="button">Supprimer mon compte</button>
        </div>
      </div>`, el => {
      $('#sc-maintenant', el).addEventListener('click', async e => {
        e.target.disabled = true; e.target.textContent = 'Sauvegarde…';
        const b = await lancerSauvegarde();
        if (!$('#sc-maintenant')) return;
        e.target.disabled = false; e.target.textContent = 'Sauvegarder maintenant';
        $('#sv-statut-2').textContent = texteSauvegarde();
        toast(b && !b.erreur ? 'Ton journal est à jour' : messageServeur(b && b.erreur));
      });
      const h = $('#sc-humeurs', el);
      if (h) h.addEventListener('change', async () => {
        h.disabled = true;
        const voulu = h.checked;
        try { const b = await sauvegarde.reglerHumeurs(voulu); if (b && b.erreur) throw b.erreur; toast(voulu ? 'Tes humeurs sont sauvegardées' : 'Tes humeurs ne quittent plus ce téléphone'); }
        catch (err) { h.checked = sauvegarde.humeurs; toast(messageServeur(err)); }
        h.disabled = false;
      });
      $('#sc-donnees', el).addEventListener('click', telechargerMesDonnees);
      $('#sc-sortir', el).addEventListener('click', async () => {
        await sauvegarde.fermer();
        fermerFeuille(); rafraichirEcran();
        toast('Déconnectée. Ton journal reste sur ce téléphone.');
      });
      $('#sc-supprimer', el).addEventListener('click', feuilleSupprimerCompte);
    });
  }

  function feuilleSupprimerCompte() {
    ouvrirFeuille(`<div class="detail sv">
        <h3>Supprimer mon compte</h3>
        <p class="discret">Ta sauvegarde, tes photos en ligne et ton adresse e-mail seront effacées de nos serveurs, tout de suite et pour de bon. Ton journal, lui, reste sur ce téléphone.</p>
        <label class="consentement"><input type="checkbox" id="sc-ici"><span>Effacer aussi le journal de ce téléphone.</span></label>
        <div class="actions">
          <button class="bouton danger plein" id="sc-oui" type="button">Supprimer définitivement</button>
          <button class="lien" id="sc-non" type="button">Annuler</button>
        </div>
      </div>`, el => {
      $('#sc-non', el).addEventListener('click', feuilleCompte);
      $('#sc-oui', el).addEventListener('click', async e => {
        const aussiIci = $('#sc-ici', el).checked;
        e.target.disabled = true; e.target.textContent = 'Suppression…';
        try { await serveur.supprimerCompte(); }
        catch (err) {
          e.target.disabled = false; e.target.textContent = 'Supprimer définitivement';
          toast(err && err.genre === 'reseau' ? 'Il faut du réseau pour supprimer ton compte. Réessaie un peu plus tard.' : 'La suppression n’a pas pu se faire. Réessaie dans un instant.');
          return;
        }
        await sauvegarde.fermer();
        try { localStorage.removeItem('yori.comptes'); } catch { /* rien */ }
        fermerFeuille();
        if (aussiIci) {
          etat = etatInitial(); sauverIci();
          try { const db = await basePhotos; db.transaction('photos', 'readwrite').objectStore('photos').clear(); photosURL.clear(); } catch { /* rien */ }
          onboarding.demarrer();
        } else rafraichirEcran();
        toast('Ton compte est supprimé');
      });
    });
  }

  // Les versions mises de côté quand une page a été modifiée sur deux appareils.
  function feuilleCopies() {
    if (etat.profil.copiesAVoir) { etat.profil.copiesAVoir = false; sauverIci(); }
    const liste = [...(etat.copies || [])].reverse();
    const extrait = x => {
      const c = { texte: '', stickers: [], ...(x.contenu || {}) };
      const t = texteDe(c), n = decosDe(c).length;
      return t ? (t.length > 140 ? t.slice(0, 140) + '…' : t) : n ? `${n} décoration${n > 1 ? 's' : ''}, sans texte` : 'Page sans texte';
    };
    ouvrirFeuille(`<h3>Versions mises de côté</h3>
      <p class="discret">Quand une page est modifiée sur deux appareils, Yori garde les deux. Voici l'autre version : tu peux la remettre à la place, ou la supprimer.</p>
      ${liste.length ? `<ul class="copies">${liste.map(x => `<li>
          <b>${x.de === 'lettre' ? 'Lettre' : `Page du ${dateLongue(x.ref)}`}</b>
          <span>${echappe(extrait(x))}</span>
          <div class="copies-actions"><button class="bouton petit" type="button" data-remettre="${echappe(x.cle)}">Remettre cette version</button><button class="lien" type="button" data-jeter="${echappe(x.cle)}">Supprimer</button></div>
        </li>`).join('')}</ul>` : '<p class="discret">Rien pour l’instant.</p>'}`, el => {
      $$('[data-jeter]', el).forEach(b => b.addEventListener('click', () => {
        etat.copies = etat.copies.filter(x => x.cle !== b.dataset.jeter);
        sauver(); feuilleCopies(); if (!etat.copies.length) rafraichirEcran();
      }));
      // Remettre une version : elle prend la place, et celle qui était en place est mise de côté à son tour.
      $$('[data-remettre]', el).forEach(b => b.addEventListener('click', () => {
        const x = etat.copies.find(y => y.cle === b.dataset.remettre);
        if (!x) return;
        const liste2 = x.de === 'lettre' ? etat.lettres : etat.pages;
        const i = liste2.findIndex(y => (x.de === 'lettre' ? String(y.id) : y.date) === x.ref);
        const enPlace = i >= 0 ? liste2[i] : null;
        const nouvelle = JSON.parse(JSON.stringify(x.contenu));
        if (x.de === 'page' && enPlace && !nouvelle.humeur) nouvelle.humeur = enPlace.humeur || null;
        if (i >= 0) liste2[i] = nouvelle; else liste2.push(nouvelle);
        if (enPlace) x.contenu = JSON.parse(JSON.stringify(enPlace)); else etat.copies = etat.copies.filter(y => y !== x);
        sauver(); fermerFeuille(); rafraichirEcran();
        toast('Cette version est de retour dans ton journal');
      }));
    });
  }

  // Tout ce que Yori garde, dans un seul fichier que l'on peut ouvrir avec n'importe quel éditeur de texte.
  async function telechargerMesDonnees() {
    toast('On prépare ton fichier…');
    const enTexte = blob => new Promise(ok => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = () => ok(null); l.readAsDataURL(blob); });
    const photos = {};
    const cles = window.YoriSauvegarde ? window.YoriSauvegarde.photosDe(etat)
      : new Set([...etat.pages.flatMap(p => p.stickers.filter(x => estPhoto(x.id) || estPerso(x.id)).map(x => clePhoto(x.id))), ...etat.persos.map(x => x.cle)]);
    for (const c of cles) { const blob = await lirePhoto(c); if (blob) photos[c] = await enTexte(blob); }
    let compte = null;
    if (serveur && serveur.session) {
      compte = { email: serveur.session.email };
      try { Object.assign(compte, await serveur.lireCompte()); } catch { /* hors connexion : le fichier contient déjà tout le journal */ }
    }
    const donnees = {
      quoi: 'Mon journal Yori : pages, collection, lettres, réglages et photos',
      exporte_le: new Date().toISOString(),
      compte,
      journal: etat,
      photos,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(donnees, null, 1)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `yori-mes-donnees-${aujourdhui()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // Au démarrage : première sauvegarde et reprises automatiques.
  function demarrerSauvegarde() {
    if (!sauvegarde) return;
    if (serveur.session) planifierSauvegarde(1500);
    window.addEventListener('online', () => planifierSauvegarde(1000));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - (sauvegarde.dernier || 0) > 60000) planifierSauvegarde(800);
    });
  }

  /* ---------- CHANGER D'ADRESSE ---------- */
  const demenage = stockageJSON('yori.demenage'); // à l'ancienne adresse : { le, pages } une fois le journal bien arrivé
  // Y a-t-il ici quelque chose qu'elle regretterait ? Une enveloppe ouverte suffit.
  function aEmporter() {
    return journalPresent() || etat.profil.onboardingFini || etat.profil.premiereOuverte || !!etat.derniereEnveloppe || !!metaSauvegarde.lire() || !!(serveur && serveur.session);
  }
  const compterPages = e => e.pages.filter(remplie).length;
  const lesPages = n => `${n} page${n > 1 ? 's' : ''}`;

  function feuilleDemenager() {
    // Le navigateur intégré d'une app, ou l'icône de l'écran d'accueil d'un iPhone, rangent le journal à part :
    // il faut alors passer par la sauvegarde pour le retrouver dans le vrai navigateur.
    if (DANS_APP || (IOS && surEcranAccueil())) { feuilleDemenagerParSauvegarde(); return; }
    ouvrirFeuille(`<div class="detail sv">
        <div class="scene-mini">${dessinEnveloppe()}</div>
        <h3>Yori a une nouvelle adresse</h3>
        <p class="discret">Désormais, ça se passe sur <b>getyori.app</b>. Ton journal t'y suit en entier : tes pages, tes photos, ta collection et tes lettres. Ça prend quelques secondes, et rien ne s'efface ici.</p>
        <div class="actions">
          <button class="bouton terracotta plein" id="dm-oui" type="button">Emporter mon journal</button>
          <button class="lien" id="dm-non" type="button">Plus tard</button>
        </div>
      </div>`, el => {
      $('#dm-non', el).addEventListener('click', fermerFeuille);
      $('#dm-oui', el).addEventListener('click', emporter);
    });
  }
  async function emporter() {
    sauverIci();
    const voyage = DEM.envoyer({ adresse: lienYori({ arrivee: '1' }), journal: { ...JSON.parse(JSON.stringify(etat)), avecSauvegarde: !!serveur.session || sauvegardeEnPause() }, photos: window.YoriSauvegarde.photosDe(etat), lirePhoto });
    ouvrirFeuille('<div class="detail sv"><h3>Ton journal est en route</h3><p class="discret">Suis-le dans l’onglet qui vient de s’ouvrir. Garde celui-ci ouvert jusqu’à ce qu’il soit arrivé.</p></div>');
    try {
      const { pages } = await voyage;
      demenage.ecrire({ le: aujourdhui(), pages });
      feuilleArrivee();
    } catch (e) {
      if (e.message === 'refus') { feuilleDemenager(); return; }
      ouvrirFeuille(`<div class="detail sv">
          <h3>Ton journal est toujours ici</h3>
          <p class="discret">${e.message === 'bloquee' ? 'Ton navigateur a empêché la nouvelle page de s’ouvrir.' : 'Le déménagement ne s’est pas terminé.'} Rien n'est perdu. Tu peux réessayer, ou passer par ta sauvegarde.</p>
          <div class="actions">
            <button class="bouton terracotta plein" id="dm-encore" type="button">Réessayer</button>
            <button class="lien" id="dm-sauver" type="button">Passer par ma sauvegarde</button>
          </div>
        </div>`, el => {
        $('#dm-encore', el).addEventListener('click', emporter);
        $('#dm-sauver', el).addEventListener('click', feuilleDemenagerParSauvegarde);
      });
    }
  }
  function feuilleDemenagerParSauvegarde() {
    const prete = !!serveur.session && sauvegarde.acceptee;
    ouvrirFeuille(`<div class="detail pas-a-pas">
        <h3>${prete ? 'Retrouve ton journal sur getyori.app' : 'Yori a une nouvelle adresse'}</h3>
        <p class="discret">${prete ? 'Il est à l’abri dans ta sauvegarde. Il ne reste qu’à le rouvrir là-bas.' : 'Désormais, ça se passe sur <b>getyori.app</b>. Mets d’abord ton journal à l’abri, c’est gratuit, et tu le retrouveras là-bas en un instant.'}</p>
        ${prete ? `<ol class="etapes-aide"><li>Ouvre <b>getyori.app/app</b> dans ${IOS ? 'Safari' : 'ton navigateur'}.</li><li>Touche <b>J'ai déjà un journal</b>.</li><li>Donne ton e-mail et recopie le code reçu.</li></ol>` : ''}
        <div class="actions">
          <button class="bouton terracotta plein" id="dm-suite" type="button">${prete ? 'Copier l’adresse' : 'Mettre mon journal à l’abri'}</button>
          ${prete ? '' : '<button class="lien" id="dm-non" type="button">Plus tard</button>'}
        </div>
        ${prete ? `<input class="champ lien-a-copier" id="dm-lien" readonly value="${echappe(DEM.APP)}" aria-label="La nouvelle adresse de Yori">` : ''}
      </div>`, el => {
      if ($('#dm-non', el)) $('#dm-non', el).addEventListener('click', fermerFeuille);
      $('#dm-suite', el).addEventListener('click', async () => {
        if (!prete) { if (sauvegardeAConfirmer()) feuilleEstCeLeTien(); else feuilleSauvegarde(); return; }
        try { await navigator.clipboard.writeText(DEM.APP); toast('Adresse copiée'); }
        catch { const c = $('#dm-lien', el); c.focus(); c.select(); toast('Garde ton doigt sur l’adresse pour la copier'); }
      });
    });
  }
  // À l'ancienne adresse, une fois le journal arrivé. La copie d'ici ne s'efface que si elle le demande.
  function feuilleArrivee() {
    const { pages = 0 } = demenage.lire() || {};
    ouvrirFeuille(`<div class="detail sv">
        <h3>Ton journal a déménagé</h3>
        <p class="discret">${pages ? `${lesPages(pages)} t’attend${pages > 1 ? 'ent' : ''}` : 'Il t’attend'} sur <b>getyori.app</b>. C'est là-bas que tu écris maintenant.</p>
        <div class="actions">
          <button class="bouton terracotta plein" id="dm-ouvrir" type="button">Ouvrir mon journal</button>
          <button class="lien" id="dm-effacer" type="button">Tout est bien arrivé : effacer la copie d'ici</button>
          <button class="lien" id="dm-refaire" type="button">Il manque quelque chose : recommencer</button>
        </div>
      </div>`, el => {
      $('#dm-ouvrir', el).addEventListener('click', () => { location.href = lienYori(); });
      $('#dm-refaire', el).addEventListener('click', emporter);
      $('#dm-effacer', el).addEventListener('click', async () => {
        if (!confirm('Effacer la copie restée à l’ancienne adresse ? Vérifie d’abord que tu retrouves bien tes pages sur getyori.app.')) return;
        if (sauvegarde) { if (serveur.session) await sauvegarde.fermer(); else metaSauvegarde.effacer(); }
        etat = etatInitial(); sauverIci(); demenage.effacer();
        try {
          const db = await basePhotos;
          await new Promise(ok => { const t = db.transaction('photos', 'readwrite'); t.objectStore('photos').clear(); t.oncomplete = t.onerror = t.onabort = ok; });
        } catch { /* rien */ }
        location.replace(DEM.APP);
      });
    });
  }

  // À la nouvelle adresse : le journal arrive de l'ancienne, ouverte juste à côté.
  async function accueillirJournal() {
    ouvrirFeuille('<div class="detail sv"><h3>Ton journal arrive…</h3><p class="discret" id="dm-avance">On lui fait une place.</p></div>');
    let voyage;
    try {
      voyage = await DEM.recevoir({ avance: (n, sur) => { const z = $('#dm-avance'); if (z && sur) z.textContent = `${n} photo${n > 1 ? 's' : ''} sur ${sur}`; } });
    } catch {
      ouvrirFeuille(`<div class="detail sv">
          <h3>Ton journal est resté à l'ancienne adresse</h3>
          <p class="discret">Rien n'est perdu. Retourne le chercher, ou mets-le à l'abri là-bas puis touche ici <b>J'ai déjà un journal</b>.</p>
          <div class="actions"><button class="bouton terracotta plein" id="dm-retour" type="button">Retourner le chercher</button><button class="lien" id="dm-non" type="button">Rester ici</button></div>
        </div>`, el => {
        $('#dm-retour', el).addEventListener('click', () => { location.href = DEM.ANCIENNE_APP; });
        $('#dm-non', el).addEventListener('click', fermerFeuille);
      });
      return;
    }
    const recu = Object.assign(etatInitial(), F.etat(voyage.journal));
    recu.profil = Object.assign(profilInitial(), recu.profil);
    const n = compterPages(recu);
    const ranger = async () => {
      ouvrirFeuille('<div class="detail sv"><h3>Encore un instant…</h3><p class="discret">On range tes pages.</p></div>');
      let range = false;
      try { range = await rangerJournal(recu, voyage.photos); } catch { range = false; }
      voyage.repondre(range ? 'range' : 'echec', { pages: n });
      ouvrirFeuille(range ? `<div class="detail sv">
          <div class="scene-mini">${dessinEnveloppe()}</div>
          <h3>Te voilà chez toi !</h3>
          <p class="discret">${n ? `${lesPages(n)} et ta collection sont bien arrivées` : 'Ta collection est bien arrivée'}. Garde cette adresse : <b>getyori.app</b>.${voyage.journal && voyage.journal.avecSauvegarde && !serveur.session ? ' Pour que ta sauvegarde reprenne, reconnecte-toi dans <b>Moi</b>.' : ''}</p>
          <button class="bouton terracotta plein" id="dm-ok" type="button">Ouvrir mon journal</button>
        </div>` : `<div class="detail sv">
          <h3>Ton journal est resté à l'ancienne adresse</h3>
          <p class="discret">On n'a pas réussi à tout ranger ici, alors on n'a rien effacé là-bas. Réessaie, ou passe par ta sauvegarde.</p>
          <button class="bouton terracotta plein" id="dm-ok" type="button">D'accord</button>
        </div>`, el => $('#dm-ok', el).addEventListener('click', () => {
        fermerFeuille();
        if (etat.profil.onboardingFini) { aller('accueil'); setTimeout(montrerCadeau, 600); }
        else onboarding.demarrer(true);
      }));
    };
    // Un journal vit déjà ici, ou une sauvegarde y est ouverte : on ne mélange rien sans le demander.
    if (!journalPresent() && !(serveur && serveur.session)) { ranger(); return; }
    ouvrirFeuille(`<div class="detail sv">
        <h3>Réunir les deux journaux ?</h3>
        <p class="discret">${journalPresent() ? `Il y a déjà un journal ici${etat.profil.pseudo ? `, au nom de <b>${echappe(etat.profil.pseudo)}</b>` : ''}. ` : ''}${n ? `${lesPages(n)} ${n > 1 ? 'arrivent' : 'arrive'}` : 'Une collection arrive'} de l'ancienne adresse. Si les deux sont à toi, on les réunit, sans rien perdre.</p>
        <div class="actions"><button class="bouton terracotta plein" id="dm-reunir" type="button">Oui, tout est à moi</button><button class="bouton contour plein" id="dm-refus" type="button">Non, ne rien changer</button></div>
      </div>`, el => {
      $('#dm-reunir', el).addEventListener('click', ranger);
      $('#dm-refus', el).addEventListener('click', () => { voyage.repondre('refus'); fermerFeuille(); toast('Rien n’a changé ici'); });
    });
  }
  // Range un journal venu de l'ancienne adresse, puis relit ce qui est vraiment enregistré avant de dire oui.
  async function rangerJournal(recu, photos) {
    const S = window.YoriSauvegarde, voulues = S.photosDe(recu), arrivees = [];
    for (const [cle, blob] of photos) {
      if (!voulues.has(cle) || photosURL.has(cle)) continue;
      await enregistrerPhoto(cle, blob); arrivees.push(cle);
    }
    const avant = localStorage.getItem(STOCKAGE), p = recu.profil;
    const fait = S.appliquerAuJournal(etat, S.changementsPourReunir(etat, recu), { humeurs: true, occupes: new Set(edition ? ['page|' + edition.page.date] : []) });
    // Ce qui ne part jamais sur le serveur, mais la suit d'une adresse à l'autre sur le même téléphone.
    Object.keys(p).forEach(k => { if (!S.PROFIL_GARDE.includes(k) && k !== 'etape' && !etat.profil[k] && p[k]) etat.profil[k] = p[k]; });
    etat.plus = etat.plus || recu.plus;
    if (!etat.cadeauEnAttente && recu.cadeauEnAttente && !etat.cadeauxRecus.includes(recu.cadeauEnAttente.n)) etat.cadeauEnAttente = recu.cadeauEnAttente;
    etat = Object.assign(etatInitial(), F.etat(etat));
    completerEtat();
    let relu = null;
    try { localStorage.setItem(STOCKAGE, JSON.stringify(etat)); relu = F.etat(JSON.parse(localStorage.getItem(STOCKAGE))); } catch { relu = null; } // plus de place
    const la = relu ? S.elementsDe(relu, true) : new Map();
    const manque = fait.refuses.length > 0 || [...S.elementsDe(recu, true).keys()].some(k => !k.startsWith('copie|') && !la.has(k));
    let photosLa = true;
    for (const cle of arrivees) if (!await lirePhoto(cle)) photosLa = false;
    if (manque || !photosLa) {
      try { if (avant === null) localStorage.removeItem(STOCKAGE); else localStorage.setItem(STOCKAGE, avant); } catch { /* rien */ }
      etat = Object.assign(etatInitial(), F.etat(JSON.parse(avant) || {}));
      etat.profil = Object.assign(profilInitial(), etat.profil); completerEtat();
      return false;
    }
    sauver();
    demanderDeGarder();
    return true;
  }

  /* ---------- MOI (profil, réglages) ---------- */
  function rendrePlus() {
    const z = $('#plus-contenu');
    const nbTresors = D.stickers.filter(s => etat.stickers[s.id]).length + D.fonds.filter(f => etat.fonds[f.id]).length;
    z.innerHTML = `
      <header class="entete">
        <p class="surtitre">Mon espace</p>
        <h1 class="titre">${etat.profil.pseudo ? echappe(etat.profil.pseudo) : 'Moi'}</h1>
      </header>
      <div class="carte moi-chiffres">
        <div><b>${etat.pages.filter(remplie).length}</b><span>page${etat.pages.filter(remplie).length > 1 ? 's' : ''}</span></div>
        <div><b>${nbTresors}</b><span>trésors</span></div>
        <div><b>${nb(etat.petales)}</b><span>pétales</span></div>
      </div>
      ${carteSauvegarde()}
      <button class="carte carte-recap" id="moi-recap" type="button">
        <div><p class="surtitre">Mois par mois</p><h2 class="titre-2">Voir mes récaps</h2></div>
        <span class="fleche">${FLECHE}</span>
      </button>
      <div class="carte lettres-carte">
        <div class="lc-entete"><div><p class="surtitre">Lettres au futur</p><h2 class="titre-2">${etat.lettres.length ? 'Mes lettres' : 'Écrire à moi plus tard'}</h2></div>
          <button class="bouton petit" id="moi-lettre" type="button">Écrire</button></div>
        ${etat.lettres.length ? `<ul class="lc-liste">${[...etat.lettres].reverse().map(l => `<li>${l.ouverte
            ? `<button type="button" class="lc-lettre" data-l="${echappe(l.id)}"><b>Écrite le ${dateComplete(l.ecrite)}</b><span>Ouverte · la relire</span></button>`
            : `<div class="lc-lettre en-route"><b>Écrite le ${dateComplete(l.ecrite)}</b><span>${l.arrive <= aujourdhui() ? 'Arrivée : elle t’attend sur l’accueil' : `En route · arrive le ${dateComplete(l.arrive)}`}</span></div>`}</li>`).join('')}</ul>`
          : '<p class="discret">Une lettre scellée, qui arrive dans une semaine, un mois, six mois ou un an.</p>'}
      </div>
      <div class="carte reglages-carte" style="margin-top:0">
        <h2 class="titre-2">Réglages</h2>
        <div class="reglage">
          <span>Thème</span>
          <div class="choix-ligne" role="radiogroup" aria-label="Thème">
            ${[['', 'Auto'], ['clair', 'Clair'], ['nuit', 'Nuit']].map(([v, n]) => `<button type="button" role="radio" aria-checked="${(themeChoisi || '') === v}" class="${(themeChoisi || '') === v ? 'actif' : ''}" data-theme-choix="${v}">${n}</button>`).join('')}
          </div>
        </div>
        <label class="reglage interrupteur">
          <span>Cartes d'inspiration<small>Dans ton enveloppe de temps en temps, et le dimanche : une image et une question pour ta page. Aucune prédiction.</small></span>
          <input type="checkbox" id="reglage-cartes" ${etat.profil.sansCartes ? '' : 'checked'}>
        </label>
        <label class="reglage interrupteur">
          <span>Souvenirs sur l'accueil<small>Une ancienne page qui revient de temps en temps. Tu peux aussi en écarter une seule, en l'ouvrant.</small></span>
          <input type="checkbox" id="reglage-souvenirs" ${etat.profil.sansSouvenirs ? '' : 'checked'}>
        </label>
        <label class="reglage interrupteur">
          <span>Garder mes humeurs<small>Elles colorent ton calendrier et restent sur ce téléphone. Désactiver efface celles déjà enregistrées.</small></span>
          <input type="checkbox" id="reglage-humeur" ${etat.profil.consentHumeur ? 'checked' : ''}>
        </label>
        ${mesure ? `<label class="reglage interrupteur">
          <span>Aider à améliorer Yori<small>Des compteurs anonymes : combien de personnes reviennent, jamais qui, ni ce que tu écris.</small></span>
          <input type="checkbox" id="reglage-mesure" ${mesure.refusee ? '' : 'checked'}>
        </label>` : ''}
      </div>
      <div class="carte bientot">
        <div class="logo">${logoYori(34)}<b aria-hidden="true">+</b><em>Bientôt</em></div>
        <p class="discret">Yori reste gratuit, enveloppe du jour et sauvegarde de ton journal comprises. Plus tard, Yori+ ajoutera de quoi décorer encore plus :</p>
        <ul class="avantages">
          <li><svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z"/></svg><div><b>Une collection en plus chaque mois</b><span>À voir en entier avant de choisir, et à garder pour toujours.</span></div></li>
          <li><svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 16l4.5-4 4 3.5 2.5-2 5 4"/></svg><div><b>Plus de Polaroïds</b><span>Plusieurs photos encadrées sur une même page.</span></div></li>
          <li><svg viewBox="0 0 24 24"><path d="M4 20l1.2-4.2L16.5 4.5l3 3L8.2 18.8z"/><path d="M14.5 6.5l3 3"/></svg><div><b>Encore plus de papeterie</b><span>De nouvelles écritures, encres, masking tapes et fonds de page.</span></div></li>
        </ul>
        ${etat.profil.votePlus
          ? `<p class="discret vote-plus">Merci ! C'est noté : tu aimerais d'abord <b>${(VOTES_PLUS.find(v => v[0] === etat.profil.votePlus) || ['', '', 'cet avantage'])[2]}</b>.</p>`
          : `<div class="vote-plus">
              <p class="discret"><b>Qu'est-ce qui te ferait le plus envie ?</b> Ton avis décide de ce qu'on prépare en premier.</p>
              <div class="choix-ligne" role="group" aria-label="L'avantage Yori+ qui me ferait le plus envie">${VOTES_PLUS.map(([id, nom]) => `<button type="button" data-vote="${id}">${nom}</button>`).join('')}</div>
            </div>`}
      </div>
      <div class="reglages">
        ${(etat.copies || []).length ? `<button class="lien" id="voir-copies" type="button">Versions mises de côté (${etat.copies.length})</button>` : ''}
        ${surEcranAccueil() ? '' : '<button class="lien" id="moi-installer" type="button">Mettre Yori sur mon écran d’accueil</button>'}
        <button class="lien" id="telecharger-donnees" type="button">Télécharger mes données</button>
        <a class="lien" href="${CONFIDENTIALITE}" target="_blank" rel="noopener">Confidentialité</a>
        <button class="lien" id="voir-chances" type="button">Voir les chances de l'enveloppe</button>
        <button class="lien" id="reinit" type="button">Effacer mon journal de ce téléphone</button>
        ${OUTILS_DE_TEST ? `<button class="lien" id="test-pages" type="button">Test : ajouter des pages d'exemple</button>
        <button class="lien" id="test-lettres" type="button">Test : faire arriver mes lettres</button>
        <button class="lien" id="revoir-accueil" type="button">Test : revoir l'accueil</button>` : ''}
      </div>`;
    $('#moi-recap', z).addEventListener('click', choisirRecap);
    $('#moi-lettre', z).addEventListener('click', ecrireLettre);
    $$('[data-l]', z).forEach(b => b.addEventListener('click', () => relireLettre(etat.lettres.find(l => l.id === b.dataset.l))));
    const surClic = (cible, f) => { const b = $(cible, z); if (b) b.addEventListener('click', f); };
    $$('[data-vote]', z).forEach(b => b.addEventListener('click', () => {
      const tous = $$('[data-vote]', z);
      if (tous.some(x => x.disabled)) return;
      tous.forEach(x => { x.disabled = true; });
      b.classList.add('actif');
      voterYoriPlus(b.dataset.vote).then(() => {
        etat.profil.votePlus = b.dataset.vote; sauver();
        suivre('vote_yori_plus', { choix: b.dataset.vote });
        rendrePlus();
        toast('Merci, c’est noté !');
      }).catch(() => {
        tous.forEach(x => { x.disabled = false; });
        b.classList.remove('actif');
        toast(navigator.onLine === false ? 'Pas de connexion pour l’instant. Réessaie un peu plus tard.' : 'Ça n’a pas marché cette fois. Réessaie dans un instant.');
      });
    }));
    surClic('#test-lettres', () => {
      const n = etat.lettres.filter(l => !l.ouverte).length;
      etat.lettres.forEach(l => { if (!l.ouverte) l.arrive = aujourdhui(); });
      sauver();
      toast(n ? 'Tes lettres sont arrivées sur l’accueil' : 'Écris d’abord une lettre');
      rendrePlus();
    });
    $('#voir-chances', z).addEventListener('click', montrerChances);
    $('#telecharger-donnees', z).addEventListener('click', telechargerMesDonnees);
    if ($('#voir-copies', z)) $('#voir-copies', z).addEventListener('click', feuilleCopies);
    brancherCarteSauvegarde(z);
    $$('[data-theme-choix]', z).forEach(b => b.addEventListener('click', () => {
      themeChoisi = b.dataset.themeChoix || null;
      try { if (themeChoisi) localStorage.setItem('yori.theme', themeChoisi); else localStorage.removeItem('yori.theme'); } catch { /* rien */ }
      appliquerTheme(); rendrePlus();
    }));
    surClic('#moi-installer', feuilleInstaller);
    $('#reglage-souvenirs', z).addEventListener('change', e => { etat.profil.sansSouvenirs = !e.target.checked; sauver(); });
    if ($('#reglage-mesure', z)) $('#reglage-mesure', z).addEventListener('change', e => { mesure.refuser(!e.target.checked); toast(e.target.checked ? 'Merci !' : 'C’est noté, plus rien ne sera compté'); });
    $('#reglage-cartes', z).addEventListener('change', e => { etat.profil.sansCartes = !e.target.checked; sauver(); });
    $('#reglage-humeur', z).addEventListener('change', e => {
      definirConsentHumeur(e.target.checked);
      // Sans humeurs sur le téléphone, l'accord pour les sauvegarder n'a plus lieu d'être.
      if (!e.target.checked && sauvegarde && serveur.session && sauvegarde.humeurs) sauvegarde.reglerHumeurs(false).catch(() => {});
      toast(e.target.checked ? 'Tes humeurs seront gardées' : 'Humeurs effacées');
    });
    surClic('#test-pages', () => {
      const n = creerPagesExemple();
      verifierBonusSemaine();
      rendrePlus();
      toast(n ? `${n} pages d'exemple ajoutées` : 'Les pages d’exemple sont déjà là');
    });
    surClic('#revoir-accueil', () => { Object.assign(etat.profil, { onboardingFini: false, etape: null, premiereOuverte: false }); sauver(); onboarding.demarrer(); });
    $('#reinit', z).addEventListener('click', async () => {
      const connectee = !!(sauvegarde && serveur.session);
      if (!confirm(connectee
        ? 'Effacer ton journal de ce téléphone ? Tes pages, ta collection et tes photos disparaîtront d’ici. Ta sauvegarde en ligne, elle, est conservée : tu pourras la retrouver en te reconnectant.'
        : 'Effacer ton journal de ce téléphone ? Tes pages, ta collection et tes photos seront perdues pour de bon.')) return;
      // Avec une sauvegarde : on se déconnecte d'abord, pour que l'effacement ne parte pas sur le serveur.
      if (connectee) await sauvegarde.fermer();
      etat = etatInitial(); sauver(); moisVu = 0;
      try { const db = await basePhotos; db.transaction('photos', 'readwrite').objectStore('photos').clear(); photosURL.clear(); } catch { /* rien */ }
      onboarding.demarrer();
    });
  }

  /* ---------- LOGO ---------- */
  // Le nom, avec une fleur à la place du o. Les lettres sont des tracés : le logo ne dépend d'aucune police.
  // Repère : 100 unités par cadratin, la ligne d'écriture est à y = 0.
  const LETTRES = [[0, 'M42.16 -20.38 28.55 -18.28 8.97 -56.03Q7.8 -58.27 7.16 -59.21Q6.52 -60.14 5.24 -60.79L3.8 -61.48Q2.46 -62.14 1.86 -63.25Q1.27 -64.35 1.27 -65.77Q1.27 -67.75 2.44 -68.87Q3.6 -70 6.04 -70H29.8Q32.25 -70 33.44 -68.87Q34.62 -67.75 34.62 -65.77Q34.62 -62.61 31.56 -61.22L30.26 -60.84Q28.04 -59.85 27.89 -58.65Q27.73 -57.44 29 -54.85L42.68 -27.4L34.2 -23.31L50.54 -55.96Q51.53 -57.91 51.32 -59.01Q51.1 -60.11 49.35 -60.88L47.5 -61.5Q46.41 -62.03 45.73 -63.1Q45.05 -64.16 45.05 -65.77Q45.05 -67.75 46.21 -68.87Q47.38 -70 49.81 -70H62.99Q65.45 -70 66.6 -68.86Q67.76 -67.71 67.76 -65.77Q67.76 -64.34 67.18 -63.35Q66.61 -62.36 65.26 -61.58L64.56 -61.18Q63.75 -60.74 63.1 -60.2Q62.45 -59.67 61.68 -58.49Q60.92 -57.32 59.67 -54.87ZM25.48 -26.46H44.12V-13.74Q44.12 -12.24 44.73 -11.24Q45.35 -10.23 46.78 -9.56L48.67 -8.78Q51.6 -7.34 51.6 -4.23Q51.6 -2.24 50.42 -1.12Q49.24 0 46.84 0H22.76Q20.38 0 19.19 -1.12Q18 -2.24 18 -4.23Q18 -7.34 20.92 -8.78L22.81 -9.56Q24.35 -10.28 24.92 -11.3Q25.48 -12.33 25.48 -13.74Z'],
    [133.7, 'M22 -25.44Q22 -32.93 23.88 -37.79Q25.76 -42.66 28.99 -45.02Q32.22 -47.38 36.28 -47.38Q40.79 -47.38 43.34 -44.46Q45.9 -41.54 45.9 -35.86Q45.9 -30.55 43.82 -28.04Q41.74 -25.54 38.36 -25.54Q34.84 -25.54 33.05 -27.2Q31.26 -28.86 31.26 -31.75V-33.67Q31.26 -35.11 30.65 -35.76Q30.04 -36.41 28.95 -36.41Q27.63 -36.41 26.51 -35.3Q25.4 -34.19 24.73 -31.97Q24.07 -29.75 24.07 -26.44ZM23.09 -42.91 24.07 -33.05V-12.16Q24.07 -10.1 24.68 -9.02Q25.28 -7.95 26.71 -7.72L30.05 -7.25Q31.68 -7.01 32.4 -6.01Q33.13 -5.01 33.13 -3.56Q33.13 -1.93 32.11 -0.96Q31.09 0 29.21 0H6.63Q4.85 0 3.81 -0.94Q2.76 -1.89 2.76 -3.56Q2.76 -4.85 3.33 -5.69Q3.9 -6.54 4.97 -7.25L5.98 -7.72Q6.77 -8.17 7.15 -9.04Q7.54 -9.92 7.54 -12.16V-30.96Q7.54 -32.88 7.07 -33.64Q6.6 -34.4 5.69 -34.82L4.32 -35.1Q3.25 -35.68 2.69 -36.42Q2.13 -37.15 2.13 -38.31Q2.13 -39.62 2.93 -40.56Q3.74 -41.5 5.57 -42.2L14.63 -45.69Q16.52 -46.43 17.82 -46.83Q19.12 -47.24 20.03 -47.24Q21.3 -47.24 22.05 -46.32Q22.81 -45.4 23.09 -42.91Z'],
    [179.1, 'M24.28 -43.39V-12.16Q24.28 -9.94 24.68 -9.06Q25.08 -8.19 25.84 -7.72L26.84 -7.25Q27.89 -6.58 28.47 -5.71Q29.04 -4.85 29.04 -3.56Q29.04 -1.89 28.02 -0.94Q26.99 0 25.18 0H6.63Q4.83 0 3.8 -0.94Q2.76 -1.89 2.76 -3.56Q2.76 -4.85 3.33 -5.71Q3.9 -6.58 4.97 -7.25L5.98 -7.72Q6.77 -8.19 7.15 -9.06Q7.54 -9.94 7.54 -12.16V-30.96Q7.54 -32.88 7.07 -33.64Q6.6 -34.4 5.69 -34.82L4.32 -35.1Q3.25 -35.7 2.69 -36.43Q2.13 -37.15 2.13 -38.31Q2.13 -39.62 2.92 -40.55Q3.72 -41.49 5.57 -42.2L14.47 -45.62Q16.68 -46.49 18.07 -46.87Q19.45 -47.24 20.8 -47.24Q22.46 -47.24 23.37 -46.17Q24.28 -45.1 24.28 -43.39ZM15.13 -52.7Q10.53 -52.7 7.83 -55.06Q5.13 -57.42 5.13 -61.4Q5.13 -65.36 7.83 -67.69Q10.53 -70.03 15.13 -70.03Q19.74 -70.03 22.44 -67.69Q25.14 -65.36 25.14 -61.4Q25.14 -57.42 22.44 -55.06Q19.74 -52.7 15.13 -52.7Z']];
  const FLEUR_LOGO = { x: 97.7, y: -25.6, r: 33.7 };
  const fleurSVG = (x, y, r, petale, coeur) => `<g transform="translate(${x} ${y})"><g fill="${petale}">${PETALES(r * .43, r * .52, r * .56)}</g><circle r="${r * .25}" fill="${coeur}"/></g>`;
  // Le logo complet ; les lettres prennent la couleur du texte autour.
  const logoYori = h => `<svg class="logo-yori" viewBox="0 -72 210 80" height="${h}" width="${(h * 210 / 80).toFixed(1)}" role="img" aria-label="Yori"><g fill="currentColor">${LETTRES.map(([x, d]) => `<path transform="translate(${x} 0)" d="${d}"/>`).join('')}</g>${fleurSVG(FLEUR_LOGO.x, FLEUR_LOGO.y, FLEUR_LOGO.r, '#E0637A', '#F4D27A')}</svg>`;
  // La fleur seule, quand la place manque.
  const marque = taille => `<svg class="logo-fleur" viewBox="0 0 100 100" width="${taille}" height="${taille}" aria-hidden="true">${fleurSVG(50, 53, 44, '#E0637A', '#F4D27A')}</svg>`;
  // Le même logo sur une image partagée. y : ligne d'écriture ; ancre : 0 à gauche, .5 au centre, 1 à droite.
  function dessinerLogo(ctx, x, y, corps, couleur, ancre = 0) {
    const k = corps / 100, f = FLEUR_LOGO;
    ctx.save();
    ctx.translate(x - 208 * k * ancre, y);
    ctx.scale(k, k);
    ctx.fillStyle = couleur;
    LETTRES.forEach(([dx, d]) => { const p = new Path2D(); p.addPath(new Path2D(d), new DOMMatrix([1, 0, 0, 1, dx, 0])); ctx.fill(p); });
    ctx.translate(f.x, f.y);
    ctx.fillStyle = '#E0637A';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(0, -f.r * .56, f.r * .43, f.r * .52, 0, 0, 7); ctx.fill(); ctx.rotate(Math.PI * 2 / 5); }
    ctx.fillStyle = '#F4D27A'; ctx.beginPath(); ctx.arc(0, 0, f.r * .25, 0, 7); ctx.fill();
    ctx.restore();
  }
  try { // icône d'onglet
    const lien = document.createElement('link');
    lien.rel = 'icon';
    lien.href = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="23" fill="#F4B6C0"/>${fleurSVG(50, 53, 39, '#FFF6F1', '#E0637A')}</svg>`);
    document.head.appendChild(lien);
  } catch { /* rien */ }

  /* ---------- THÈME CLAIR / NUIT ---------- */
  const LUNE = '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  const SOLEIL = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/></svg>';
  let themeChoisi = null;
  try { themeChoisi = localStorage.getItem('yori.theme'); } catch { /* rien */ }
  const systemeSombre = () => window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches;
  const enNuit = () => themeChoisi ? themeChoisi === 'nuit' : systemeSombre();
  function appliquerTheme() {
    if (themeChoisi) document.documentElement.dataset.theme = themeChoisi;
    else delete document.documentElement.dataset.theme;
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = enNuit() ? '#1C1714' : '#F5EEE3';
    const b = $('#btn-theme');
    if (b) { b.innerHTML = enNuit() ? SOLEIL : LUNE; b.setAttribute('aria-label', enNuit() ? 'Passer en thème clair' : 'Passer en thème nuit'); }
  }
  $('#btn-theme').addEventListener('click', () => {
    themeChoisi = enNuit() ? 'clair' : 'nuit';
    try { localStorage.setItem('yori.theme', themeChoisi); } catch { /* rien */ }
    appliquerTheme();
  });
  if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', appliquerTheme);
  appliquerTheme();

  /* ---------- CONSENTEMENT HUMEUR ---------- */
  // L'humeur peut être une donnée de santé : accord à part, case non cochée.
  function blocConsentement() {
    if (etat.profil.consentHumeur) return '';
    return `<label class="consentement"><input type="checkbox" id="ok-humeur">
      <span>J'accepte que Yori garde mes humeurs pour colorer mon calendrier. Elles restent sur mon téléphone.</span></label>`;
  }
  function definirConsentHumeur(ok) {
    etat.profil.consentHumeur = ok;
    if (!ok) etat.pages.forEach(p => { p.humeur = null; }); // retirer l'accord efface les humeurs
    sauver();
  }
  function brancherConsentement(racine, majChips) {
    const c = $('#ok-humeur', racine);
    if (!c) { majChips(true); return; }
    majChips(false);
    c.addEventListener('change', () => { definirConsentHumeur(c.checked); majChips(c.checked); });
  }

  /* ---------- ONBOARDING ---------- */
  const onboarding = (() => {
    // Le strict nécessaire avant le plaisir : l'âge, puis l'enveloppe. Le reste vient après la première page.
    const zone = () => $('#ob-contenu');

    function afficher(nom, html, monter) {
      etat.profil.etape = nom;
      sauver();
      zone().innerHTML = `<div class="ob-etape">${html}</div>`;
      if (ecranCourant !== 'onboarding') aller('onboarding');
      $('#ecran-onboarding').scrollTop = 0;
      if (monter) monter(zone());
    }

    // Après l'âge : la première enveloppe (une seule fois, même après un rechargement).
    function ouvrir() {
      if (etat.profil.premiereOuverte) ecrire(etat.dernierTirage);
      else lancerOuverture({ premiere: true, onboarding: true });
    }

    function ecrire(tirage) {
      const dejaCommencee = etat.pages.some(p => p.date === aujourdhui() && remplie(p));
      const stickers = tirage && !dejaCommencee ? tirage.filter(t => t.type === 'sticker').map(t => t.id) : [];
      const fondTire = tirage ? [...tirage].reverse().find(t => t.type === 'fond') : null;
      etat.profil.etape = 'page';
      sauver();
      ouvrirEditeur(aujourdhui(), stickers, { onboarding: true, auto: true, fond: fondTire && fondTire.id });
    }

    const etapes = {
      accueil() {
        afficher('accueil', `
          <div class="ob-haut">
            <p class="ob-marque-petite">${logoYori(40)}</p>
            <button class="ob-enveloppe" id="ob-enveloppe" type="button" aria-label="Ouvrir ma première enveloppe">${dessinEnveloppe()}</button>
            <h1 class="ob-titre">Ta première enveloppe t'attend</h1>
            <p class="ob-texte">Chaque jour, trois cartes à découvrir pour décorer une page rien qu'à toi.</p>
            ${DANS_APP ? `<button class="ob-navigateur" id="ob-navigateur" type="button"><b>Tu es dans ${DANS_APP}</b><span>Pour garder ton journal, ouvre Yori dans ${IOS ? 'Safari' : 'ton navigateur'}.</span></button>` : ''}
          </div>
          <div class="ob-bas">
            <button class="bouton terracotta plein" id="ob-go" type="button">Ouvrir ma première enveloppe</button>
            <p class="ob-note">Gratuit, et sans créer de compte.</p>
            ${comptesVisibles() && !serveur.session ? '<button class="lien ob-retrouver" id="ob-retrouver" type="button">J\'ai déjà un journal</button>' : ''}
          </div>`,
        z => {
          if ($('#ob-retrouver', z)) $('#ob-retrouver', z).addEventListener('click', () => feuilleSauvegarde({ retrouver: true }));
          if ($('#ob-navigateur', z)) $('#ob-navigateur', z).addEventListener('click', feuilleAutreNavigateur);
          const go = () => (etat.profil.annee ? ouvrir() : etapes.age());
          $('#ob-go', z).addEventListener('click', go);
          $('#ob-enveloppe', z).addEventListener('click', go);
        });
      },

      age() {
        const an = new Date().getFullYear();
        afficher('age', `
          <div class="ob-haut">
            <div class="ob-enveloppe petite" aria-hidden="true">${dessinEnveloppe()}</div>
            <h1 class="ob-titre">Une petite question avant d'ouvrir</h1>
            <p class="ob-texte">Quelle est ton année de naissance ? Yori est pensé pour les 15 ans et plus.</p>
            <input class="champ" id="ob-annee" type="text" inputmode="numeric" maxlength="4" placeholder="${an - 18}" autocomplete="bday-year" aria-label="Année de naissance">
          </div>
          <div class="ob-bas"><button class="bouton terracotta plein" id="ob-suite" type="button" disabled>Ouvrir l'enveloppe</button></div>`,
        z => {
          const champ = $('#ob-annee', z), suite = $('#ob-suite', z);
          const valide = () => { const v = Number(champ.value); return champ.value.length === 4 && v > an - 100 && v <= an; };
          champ.addEventListener('input', () => { champ.value = champ.value.replace(/\D/g, ''); suite.disabled = !valide(); });
          champ.addEventListener('keydown', e => { if (e.key === 'Enter' && valide()) suite.click(); });
          setTimeout(() => champ.focus({ preventScroll: true }), 350);
          suite.addEventListener('click', () => {
            const age = an - Number(champ.value);
            etat.profil.annee = Number(champ.value);
            etat.profil.mineure = age < 18;
            sauver();
            if (age < 15) { etat.profil.refuse = true; sauver(); etapes.tropJeune(); } else ouvrir();
          });
        });
      },

      tropJeune() {
        afficher('age', `
          <div class="ob-haut">
            <div class="ob-logo">${marque(80)}</div>
            <h1 class="ob-titre">On se retrouve bientôt !</h1>
            <p class="ob-texte">Yori est pensé pour les 15 ans et plus. Ton enveloppe t'attendra le moment venu.</p>
          </div>
          ${OUTILS_DE_TEST ? '<div class="ob-bas"><button class="lien" id="ob-test-reset" type="button">Test : recommencer</button></div>' : ''}`,
        z => { const b = $('#ob-test-reset', z); if (b) b.addEventListener('click', () => { etat = etatInitial(); sauver(); onboarding.demarrer(); }); });
      },

      // Après la première page : le prénom.
      pseudo() {
        afficher('pseudo', `
          <div class="ob-haut">
            <div class="ob-fete">${PETALE}</div>
            <p class="surtitre">Bienvenue dans ton journal</p>
            <h1 class="ob-titre">Comment aimerais-tu qu'on t'appelle ?</h1>
            <p class="ob-texte">Ton prénom ou un pseudo, comme tu préfères.</p>
            <input class="champ" id="ob-pseudo" type="text" maxlength="20" placeholder="Prénom ou pseudo" autocomplete="nickname" aria-label="Prénom ou pseudo" value="${echappe(etat.profil.pseudo || '')}">
          </div>
          <div class="ob-bas">
            <button class="bouton terracotta plein" id="ob-suite" type="button">C'est parti</button>
            <button class="lien" id="ob-passer" type="button">Passer</button>
          </div>`,
        z => {
          const champ = $('#ob-pseudo', z);
          const suite = () => { etat.profil.pseudo = champ.value.trim(); sauver(); etapes.carnet(); };
          $('#ob-suite', z).addEventListener('click', suite);
          champ.addEventListener('keydown', e => { if (e.key === 'Enter') suite(); });
          $('#ob-passer', z).addEventListener('click', () => { etat.profil.pseudo = ''; sauver(); etapes.carnet(); });
        });
      },

      // Puis le carnet : un nom, une couverture. C'est le sien.
      carnet() {
        afficher('carnet', `
          <div class="ob-haut">
            <h1 class="ob-titre">Et ton journal, comment s'appelle-t-il ?</h1>
            ${champsCarnet()}
          </div>
          <div class="ob-bas">
            <button class="bouton terracotta plein" id="ob-suite" type="button">C'est le mien</button>
            <button class="lien" id="ob-passer" type="button">Plus tard</button>
          </div>`,
        z => {
          brancherCarnet(z);
          $('#cn-nom', z).addEventListener('keydown', e => { if (e.key === 'Enter') terminer(); });
          $('#ob-suite', z).addEventListener('click', terminer);
          $('#ob-passer', z).addEventListener('click', terminer);
        });
      },
    };

    function terminer() {
      etat.profil.onboardingFini = true;
      etat.profil.etape = null;
      sauver();
      suivre('accueil_fini');
      aller('accueil');
      toast(etat.profil.pseudo ? `Bienvenue ${etat.profil.pseudo} !` : 'Bienvenue sur Yori !');
      setTimeout(montrerCadeau, 1600); // si elle est arrivée par un lien cadeau
    }

    return {
      demarrer(reprendre) {
        if (etat.profil.refuse) { etapes.tropJeune(); return; }
        const e = reprendre ? etat.profil.etape : null;
        const pageFaite = etat.pages.some(p => p.date === aujourdhui() && remplie(p));
        if (e === 'carnet') { etapes.carnet(); return; }
        if (e === 'pseudo' || (e && pageFaite && etat.profil.premiereOuverte)) { etapes.pseudo(); return; }
        if (e && etat.profil.premiereOuverte) { ecrire(etat.dernierTirage); return; }
        if (e === 'age' && !etat.profil.annee) { etapes.age(); return; }
        etapes.accueil();
      },
      apresEnveloppe(res) { ecrire(res); },
      apresPage() { etapes.pseudo(); },
    };
  })();

  /* ---------- ASTUCES DANS L'ÉDITEUR (première page) ---------- */
  let astuce = null;
  function montrerAstuce(texte) {
    const a = $('#astuce');
    a.textContent = texte;
    a.classList.add('visible');
  }
  function cacherAstuce() { $('#astuce').classList.remove('visible'); astuce = null; }
  function astuceEvenement(quoi) {
    if (!edition || !edition.onboarding) return;
    if (quoi === 'texte' || quoi === 'sticker') edition.invitee = true;
    if (astuce === 'ecrire' && quoi === 'texte' && edition.page.texte.trim().length >= 3) {
      astuce = 'sticker';
      montrerAstuce(edition.page.stickers.length ? 'Fais glisser un sticker où tu veux. La poignée ronde le tourne et l’agrandit.' : 'Ajoute un sticker avec le bouton Stickers en bas.');
    } else if (astuce === 'sticker' && quoi === 'sticker') {
      astuce = 'fini';
      montrerAstuce('Très joli ! Touche Terminé quand ta page te plaît.');
    }
  }

  /* ---------- DÉMARRAGE ---------- */
  chargerPhotos().then(() => {
    if (!photosURL.size) return;
    if (ecranCourant === 'accueil') rendreAccueil();
    if (ecranCourant === 'journal') rendreJournal();
    if (ecranCourant === 'collection') rendreCollection();
    if (ecranCourant === 'editeur' && edition) monterPageEditeur();
  }).catch(() => {});
  if (ANCIENNE_ADRESSE && !OUTILS_DE_TEST && !aEmporter() && !etat.profil.refuse) { location.replace(lienYori()); return; } // rien à emporter : on va droit à la nouvelle adresse
  noterVisite();
  // Un journal déjà bien lancé n'a pas besoin de « Mes premiers souvenirs ».
  if (!Object.keys(etat.projet.etapes).length && etat.pages.filter(creee).length >= 3) etat.projet.ferme = true;
  verifierPaliers(); // les collections déjà avancées ouvrent leurs pages, sans annonce
  if (etat.profil.onboardingFini) { aller('accueil'); setTimeout(montrerCadeau, 500); }
  else onboarding.demarrer(true);
  demarrerSauvegarde();
  if (ARRIVEE) accueillirJournal();
  else if (ANCIENNE_ADRESSE && !OUTILS_DE_TEST && !etat.profil.refuse) setTimeout(demenage.lire() ? feuilleArrivee : feuilleDemenager, 400);
})();
