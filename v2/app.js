(() => {
  'use strict';
  // Juste après une mise à jour, le navigateur peut servir l'ancienne page avec le nouveau script :
  // on recharge une fois la page à jour plutôt que de démarrer à moitié.
  if (!document.getElementById('ecran-decoupe')) {
    try {
      if (!sessionStorage.getItem('yori.maj21')) {
        sessionStorage.setItem('yori.maj21', '1');
        fetch(location.href, { cache: 'reload' }).catch(() => {}).finally(() => location.reload());
      }
    } catch { /* rien */ }
    return;
  }
  const D = window.YORI_DATA;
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

  const imgSticker = id => `assets/stickers/${id}.webp`;
  const imgFond = id => `assets/fonds/${id}.webp`;
  const sticker = id => D.stickers.find(s => s.id === id);
  const fond = id => D.fonds.find(f => f.id === id);
  const inspiration = id => D.inspirations.find(c => c.id === id);
  const imgInspiration = id => `assets/cartes/${id}.svg`;
  const humeur = id => D.humeurs.find(h => h.id === id);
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
  });
  function profilInitial() {
    return { onboardingFini: false, etape: null, premiereOuverte: false, refuse: false, annee: null, mineure: false, pseudo: '', intention: null, rappel: null, consentHumeur: false };
  }
  let etat;
  try { etat = Object.assign(etatInitial(), JSON.parse(localStorage.getItem(STOCKAGE)) || {}); }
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
  etat.pages = (etat.pages || []).filter(p => (p.texte || '').trim() || (p.stickers || []).length || p.humeur);
  // Un visuel retiré du catalogue ne doit rien casser : on nettoie ce qui y fait encore référence.
  (() => {
    const stickersConnus = new Set(D.stickers.map(x => x.id)), fondsConnus = new Set(D.fonds.map(x => x.id));
    Object.keys(etat.stickers).forEach(id => { if (!stickersConnus.has(id)) delete etat.stickers[id]; });
    Object.keys(etat.fonds).forEach(id => { if (!fondsConnus.has(id)) delete etat.fonds[id]; });
    etat.dernierTirage = (etat.dernierTirage || []).filter(t => (t.type === 'fond' ? fondsConnus : stickersConnus).has(t.id));
    etat.pages.forEach(p => {
      if (!fondsConnus.has(p.fond)) p.fond = 'coton';
      p.stickers = (p.stickers || []).filter(x => x.id.startsWith('washi:') || x.id.startsWith('photo:') || x.id.startsWith('perso:') || (x.id.startsWith('carte:') && !!inspiration(x.id.slice(6))) || stickersConnus.has(x.id));
    });
  })();
  const sauverIci = () => { try { localStorage.setItem(STOCKAGE, JSON.stringify(etat)); } catch { /* mode privé : on continue sans */ } };
  // Chaque enregistrement sur le téléphone prévient la sauvegarde en ligne, s'il y en a une (voir plus bas).
  let apresSauver = null;
  const sauver = () => { sauverIci(); if (apresSauver) apresSauver(); };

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
  async function enregistrerPhoto(cle, blob) {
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
        if (utilisees.has(c.key)) photosURL.set(c.key, URL.createObjectURL(c.value));
        else c.delete();
        c.continue();
      };
      tx.oncomplete = ok;
      tx.onerror = ok;
    });
  }

  /* ---------- MESURE D'AUDIENCE ---------- */
  // Des événements anonymes, jamais le contenu des pages. Rien ne part tant qu'aucun outil de mesure
  // (Plausible ou équivalent, sans cookie) n'est branché sur la page.
  function suivre(nom, props) {
    try { if (typeof window.plausible === 'function') window.plausible(nom, props ? { props } : undefined); } catch { /* rien */ }
  }

  /* ---------- PETITS OUTILS UI ---------- */
  let minuterieToast;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('visible');
    clearTimeout(minuterieToast);
    minuterieToast = setTimeout(() => t.classList.remove('visible'), 2200);
  }

  let focusAvantFeuille = null;
  function ouvrirFeuille(html, monter) {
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
        ? `<textarea class="p-texte" placeholder="${echappe(amorceDu(page.date))}" spellcheck="false">${echappe(page.texte)}</textarea>`
        : `<div class="p-texte">${echappe(page.texte)}</div>`}
      <div class="p-stickers"></div>`;
    const couche = $('.p-stickers', el);
    page.stickers.forEach(s => couche.appendChild(rendreSticker(s, editable)));
    return el;
  }

  const estWashi = id => id.startsWith('washi:');
  const visuelWashi = id => `<div class="washi w-${id.replace('washi:', '')}"></div>`;

  const oracleHTML = c => `<div class="oracle"><img src="${imgInspiration(c.id)}" alt=""><span${c.nom.length > 13 ? ' class="long"' : ''}>${c.nom}</span></div>`;
  const nomDe = id => {
    if (estWashi(id)) return (D.washis.find(w => 'washi:' + w.id === id) || {}).nom;
    if (estPhoto(id)) return 'Photo';
    if (estCarte(id)) return (inspiration(clePhoto(id)) || {}).nom;
    if (estPerso(id)) return (etat.persos.find(x => x.cle === clePhoto(id)) || { nom: 'Mon sticker' }).nom;
    return (sticker(id) || {}).nom;
  };

  function rendreSticker(s, editable) {
    const el = document.createElement('div');
    el.className = 'p-sticker' + (estWashi(s.id) ? ' p-washi' : '') + (estPhoto(s.id) ? ' p-photo' : '') + (estPerso(s.id) ? ' p-perso' : '') + (estCarte(s.id) ? ' p-carte' : '');
    el.dataset.uid = s.uid;
    if (editable) {
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', `${echappe(nomDe(s.id) || 'Sticker')} : flèches pour déplacer, + et − pour la taille, R pour tourner, Suppr pour retirer`);
    }
    const url = (estPhoto(s.id) || estPerso(s.id)) && photosURL.get(clePhoto(s.id));
    const visuel = estWashi(s.id) ? visuelWashi(s.id)
      : estPhoto(s.id) ? `<div class="polaroid">${url ? `<img src="${url}" alt="">` : '<span class="photo-attente"></span>'}</div>`
      : estPerso(s.id) ? (url ? `<img src="${url}" alt="">` : '<span class="photo-attente"></span>')
      : estCarte(s.id) ? oracleHTML(inspiration(clePhoto(s.id)))
      : `<img src="${imgSticker(s.id)}" alt=""${editable ? '' : ' loading="lazy" decoding="async"'}>`;
    el.innerHTML = visuel + (editable ? `
      <button class="poignee suppr" type="button" aria-label="Retirer"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg></button>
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
  const ECRANS_ONBOARDING = ['onboarding', 'ouverture', 'editeur', 'moment', 'recap', 'decoupe'];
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

  function dessinEnveloppe() {
    return `<div class="enveloppe"><div class="dos"></div><div class="lettre"></div><div class="poche"></div><div class="rabat"></div><div class="sceau">${FLEUR}</div></div>`;
  }

  function miniTirage(t) {
    const estFond = t.type === 'fond';
    return `<div class="mini${estFond ? ' fond' : ''}" style="--c:${t.rarete === 'commun' ? 'transparent' : RARETES[t.rarete].couleur}">
      <img src="${estFond ? imgFond(t.id) : imgSticker(t.id)}" alt=""></div>`;
  }

  let jourAffiche = null;
  function rendreAccueil() {
    const iso = aujourdhui();
    jourAffiche = iso;
    const page = etat.pages.find(p => p.date === iso && (p.texte.trim() || p.stickers.length));
    $('#accueil-date').textContent = dateLongue(iso);
    $('#accueil-salut').textContent = salut();
    $('#accueil-mot').textContent = petitMot(!!page);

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
            <h2 class="titre-2">Ta page du jour</h2>
            <p class="discret">${page.stickers.length ? `${page.stickers.length} sticker${page.stickers.length > 1 ? 's' : ''} collé${page.stickers.length > 1 ? 's' : ''}` : 'Rangée dans ton journal'}</p>
            <div class="pg-actions">
              <button class="bouton petit" id="btn-page-continuer" type="button">Continuer</button>
              <button class="partager" id="btn-page-partager" type="button" aria-label="Partager ma page du jour">${ICONE_PARTAGE}</button>
            </div>
          </div>
        </div>`;
      $('#btn-page-jour').appendChild(rendrePage(page, 128));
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

    rendreLettreAccueil();
    rendreSuggestion();
    rendreSouvenir();
    rendreRecapAccueil();
    rendreMois();
    verifierBonusSemaine();
    rendreBonus();
  }

  function rendreMois() {
    const z = $('#accueil-mois');
    z.innerHTML = htmlMois();
    $$('[data-jour]', z).forEach(b => b.addEventListener('click', () => ouvrirEditeur(b.dataset.jour)));
  }

  function htmlMois() {
    const auj = new Date();
    const an = auj.getFullYear(), mois = auj.getMonth();
    const nbJours = new Date(an, mois + 1, 0).getDate();
    const decalage = (new Date(an, mois, 1).getDay() + 6) % 7; // lundi en premier
    const pagesDuMois = etat.pages.filter(p => { const d = dateDe(p.date); return d.getFullYear() === an && d.getMonth() === mois; });
    const parJour = Object.fromEntries(pagesDuMois.map(p => [dateDe(p.date).getDate(), p]));
    const nomMois = auj.toLocaleDateString('fr-FR', { month: 'long' });

    let cases = '';
    ['L', 'M', 'M', 'J', 'V', 'S', 'D'].forEach(l => { cases += `<div class="jour" style="background:none;color:var(--encre-3)">${l}</div>`; });
    for (let i = 0; i < decalage; i++) cases += '<div></div>';
    for (let j = 1; j <= nbJours; j++) {
      const p = parJour[j];
      const h = p && humeur(p.humeur);
      const classes = ['jour'];
      if (p) classes.push('ecrit');
      if (j > auj.getDate()) classes.push('futur');
      if (j === auj.getDate()) classes.push('aujourdhui');
      if (p && !h) classes.push('sans-humeur');
      cases += p
        ? `<button type="button" class="${classes.join(' ')}" data-jour="${p.date}" style="${h ? `background:${h.couleur}` : ''}" aria-label="Ouvrir la page du ${dateLongue(p.date)}">${j}</button>`
        : `<div class="${classes.join(' ')}">${j}</div>`;
    }
    const n = pagesDuMois.length;
    return `
      <div class="carte">
        <div class="mois-entete">
          <h2 class="titre-2" style="text-transform:capitalize">${nomMois}</h2>
          <span class="discret">${n === 0 ? 'Ton mois commence ici' : n === 1 ? '1 page' : n + ' pages'}</span>
        </div>
        <div class="mois-grille">${cases}</div>
        <div class="legende-humeurs">${D.humeurs.map(h => `<span style="--c:${h.couleur}">${h.nom}</span>`).join('')}</div>
      </div>`;
  }

  // Passé minuit (ou au retour sur l'app), l'accueil se met à jour tout seul.
  function verifierJour() {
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
    suivre('enveloppe_ouverte', { type: options.premiere ? 'premiere' : options.bonus ? 'bonus' : 'jour' });
    const collectionsFinies = verifierCollections();
    const carte = options.premiere ? null : tirerInspiration();
    res.forEach(t => { const i = new Image(); i.src = t.type === 'fond' ? imgFond(t.id) : imgSticker(t.id); });
    ouverture = { res, carte, index: 0, phase: 'enveloppe', onboarding: !!options.onboarding, collections: collectionsFinies };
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
      setTimeout(() => env.classList.add('part'), 1250);
      setTimeout(() => { env.remove(); montrerPile(); }, 1700);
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
    const statut = t.nouveau ? '<div class="statut nouveau">Nouveau</div>' : `<div class="statut">Déjà à toi · +${t.petales} pétales</div>`;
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
      ${ouverture.collections.map(n => `<div class="petales-gagnes">${PETALE} Collection ${n} terminée ! +${PETALES_COLLECTION} pétales</div>`).join('')}`;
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
      ouvrirEditeur(aujourdhui(), stickersTires);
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
      etat.pages.push(page);
    }
    if (opts.fond && !page.texte && !page.stickers.length) page.fond = opts.fond;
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
    ta.addEventListener('input', () => { edition.page.texte = ta.value; ajusterTexte(); sauverPlusTard(); astuceEvenement('texte'); });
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
    const elDe = uid => $(`.p-sticker[data-uid="${uid}"]`, pageEl);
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
      if (e.target.closest('.poignee.suppr')) return;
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
        choisir(stEl.dataset.uid);
        premierPlan(stEl.dataset.uid);
        const s = stickerDe(stEl.dataset.uid);
        const r = pageEl.getBoundingClientRect();
        depart = { px: e.clientX, py: e.clientY, x: s.x, y: s.y, w: r.width, h: r.height };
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
        s.x = Math.min(1.05, Math.max(-0.05, depart.x + (e.clientX - depart.px) / depart.w));
        s.y = Math.min(1.05, Math.max(-0.05, depart.y + (e.clientY - depart.py) / depart.h));
      } else if (mode === 'tourne') {
        const d = Math.hypot(e.clientX - depart.c.x, e.clientY - depart.c.y);
        const a = Math.atan2(e.clientY - depart.c.y, e.clientX - depart.c.x);
        s.s = Math.min(3, Math.max(0.35, depart.s * d / depart.d));
        s.r = depart.r + (a - depart.a) * 180 / Math.PI;
      } else if (mode === 'pincement' && points.size >= 2) {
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
      if (points.size === 0) { if (mode) astuceEvenement('sticker'); mode = null; modifie(); }
    };
    pageEl.addEventListener('pointerup', fin);
    pageEl.addEventListener('pointercancel', fin);

    pageEl.addEventListener('click', e => {
      const suppr = e.target.closest('.poignee.suppr');
      if (!suppr) return;
      const uid = suppr.closest('.p-sticker').dataset.uid;
      edition.page.stickers = edition.page.stickers.filter(s => s.uid !== uid);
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
      if (e.key === 'Escape') { choisir(null); st.blur(); return; }
      if (!actions[e.key]) return;
      e.preventDefault();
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
    if (!p.texte.trim() && !p.stickers.length && !p.humeur) {
      etat.pages = etat.pages.filter(x => x !== p); // page vide : on ne la garde pas
    }
    sauver();
    edition = null;
    const bonus = verifierBonusSemaine();
    aller(versJournal ? 'journal' : 'accueil');
    if (bonus) setTimeout(() => toast('3 pages cette semaine : une enveloppe bonus t’attend'), 700);
  }
  $('#editeur-retour').addEventListener('click', () => quitterEditeur(false));
  $('#editeur-fini').addEventListener('click', () => {
    const page = edition.page;
    const vide = !page.texte.trim() && !page.stickers.length && !page.humeur;
    const premiere = edition.onboarding;
    if (vide) {
      if (premiere) { toast('Écris quelques mots pour ta première page'); return; }
      quitterEditeur(false);
      return;
    }
    clearTimeout(minuterieSauvegarde);
    sauver();
    edition = null;
    cacherAstuce();
    const jours = new Set(etat.pages.filter(p => p.texte.trim() || p.stickers.length).map(p => p.date)).size;
    suivre('page_terminee', { premiere: premiere ? 'oui' : 'non', jours: jours >= 10 ? '10+' : String(jours) });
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
        <div class="carnet-couverture" aria-hidden="true"><div class="cc-etiquette"><span class="cc-sceau">${sceau(Math.round(pw * 0.2))}</span><span class="cc-titre">${premiere ? 'Mon journal' : echappe(dateLongue(page.date))}</span></div></div>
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
        if (verifierBonusSemaine()) setTimeout(() => toast('3 pages cette semaine : une enveloppe bonus t’attend'), 600);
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
      else { ajouterSticker('photo:' + cle); const st = page.stickers[page.stickers.length - 1]; st.r = -4; st.s = 1; placerSticker($(`.p-sticker[data-uid="${st.uid}"]`, edition.el), st); modifie(); }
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
      <div class="grille-choix"><button type="button" class="tuile-creer" id="st-creer">${CISEAUX}<small>Créer</small></button>${[...etat.persos].reverse().map(x => `<button type="button" data-id="perso:${x.cle}" aria-label="${echappe(x.nom)}"><img src="${photosURL.get(x.cle) || ''}" alt=""></button>`).join('')}</div>`;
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
        monterPageEditeur();
        modifie();
        $$('[data-id]', el).forEach(x => x.classList.toggle('actif', x === b));
      }));
    });
  }

  function feuilleEcriture() {
    const p = edition.page;
    const taille = p.taille || 1;
    ouvrirFeuille(`<h3>Écriture</h3>
      <div class="titre-groupe">Style</div>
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
        stylePage(edition.el, p); ajusterTexte(); modifie(); feuilleEcriture();
        const pol = D.polices.find(x => x.id === (p.police || 'caveat'));
        if (document.fonts && pol) document.fonts.load(`20px ${pol.famille}`).then(() => { if (edition && edition.page === p) { ajusterTexte(); sauver(); } });
      };
      $$('[data-p]', el).forEach(b => b.addEventListener('click', () => { p.police = b.dataset.p; appliquer(); }));
      $$('[data-e]', el).forEach(b => b.addEventListener('click', () => { p.encre = b.dataset.e || null; appliquer(); }));
      $$('[data-t]', el).forEach(b => b.addEventListener('click', () => {
        p.taille = Math.min(1.3, Math.max(0.8, Math.round(((p.taille || 1) + Number(b.dataset.t) * 0.1) * 10) / 10));
        appliquer();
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
      <button class="lien" id="idees-autres" type="button">D'autres idées</button>`, el => {
      $$('[data-i]', el).forEach(b => b.addEventListener('click', () => {
        const a = lot[Number(b.dataset.i)];
        fermerFeuille();
        ta.value = ta.value.trim() ? ta.value.replace(/\s*$/, '') + '\n\n' + a + ' ' : a + ' ';
        edition.page.texte = ta.value;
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
            if (infos.ratio > 1.3) { st.s = 1.3 / infos.ratio; placerSticker($(`.p-sticker[data-uid="${st.uid}"]`, edition.el), st); modifie(); }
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
  $('#journal-recap').addEventListener('click', () => { const d = new Date(); feuilleRecap(d.getFullYear(), d.getMonth()); });
  function rendreJournal() {
    const pages = [...etat.pages].sort((a, b) => b.date.localeCompare(a.date));
    $('#journal-compte').textContent = pages.length ? `${pages.length} page${pages.length > 1 ? 's' : ''}` : 'Ton journal';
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
      ouvrir.addEventListener('click', () => ouvrirEditeur(p.date));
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
    $('#collection-petales').innerHTML = `${PETALE}${etat.petales}`;
    const zone = $('#collection-contenu');

    const caseHTML = (x, type) => {
      const n = type === 'sticker' ? etat.stickers[x.id] : etat.fonds[x.id];
      return `<button type="button" class="case r-${x.rarete}${n ? '' : ' manque'}" data-id="${x.id}" data-type="${type}" aria-label="${echappe(x.nom)}">
        <img src="${type === 'sticker' ? imgSticker(x.id) : imgFond(x.id)}" alt="" loading="lazy">
        <span class="rond" style="--c:${RARETES[x.rarete].couleur}"></span>
        ${n > 1 ? `<span class="nb">×${n}</span>` : ''}</button>`;
    };

    if (onglet === 'stickers') {
      zone.innerHTML = D.collections.map(c => {
        const items = D.stickers.filter(s => s.collection === c.id).sort((a, b) => ORDRE_RARETE[a.rarete] - ORDRE_RARETE[b.rarete]);
        const eus = items.filter(s => etat.stickers[s.id]).length;
        return `<div class="serie">
          <div class="serie-entete"><div><h2 class="titre-2">${c.nom}</h2><p class="discret">${c.sousTitre}</p></div><span class="serie-compte">${eus === items.length ? '<em class="terminee">Terminée</em>' : `${eus} / ${items.length}`}</span></div>
          <div class="progression"><i style="width:${eus / items.length * 100}%"></i></div>
          <div class="grille-collection">${items.map(s => caseHTML(s, 'sticker')).join('')}</div></div>`;
      }).join('');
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
        <div class="grille-collection persos"><button type="button" class="case tuile-creer" id="co-creer">${CISEAUX}<small>Créer</small></button>${[...etat.persos].reverse().map(x => `<button type="button" class="case case-perso" data-p="${x.cle}" aria-label="${echappe(x.nom)}"><img src="${photosURL.get(x.cle) || ''}" alt=""></button>`).join('')}</div></div>`;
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
    .filter(p => (type === 'fond' ? p.fond === id : p.stickers.some(s => s.id === id)) && (p.texte.trim() || p.stickers.length))
    .sort((a, b) => b.date.localeCompare(a.date));
  function histoire(type, id, n) {
    const pages = pagesAvec(type, id);
    const quand = etat.decouvertes[`${type}:${id}`] || (pages.length ? pages[pages.length - 1].date : null);
    const lignes = [
      quand ? `Découvert le ${dateDe(quand).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Dans ta collection depuis tes débuts',
      pages.length ? `Dans ${pages.length} souvenir${pages.length > 1 ? 's' : ''}` : 'Pas encore sur une page',
    ];
    if (n > 1) lignes.push(`${n} exemplaires`);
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
      b.addEventListener('click', () => ouvrirEditeur(p.date));
      souvenirs.appendChild(b);
    });
  }

  function detailPerso(cle) {
    const x = etat.persos.find(y => y.cle === cle), id = `perso:${cle}`;
    if (!x) return;
    ouvrirFeuille(`<div class="detail">
        <div class="grand"><img src="${photosURL.get(cle) || ''}" alt=""></div>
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
                 <p class="discret" style="font-size:13px">Tu as ${etat.petales} pétales.</p>`}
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
        setTimeout(() => annoncerCollections(verifierCollections()), 2400);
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
      await Promise.all([`600 40px ${pol.famille}`, `500 40px ${pol.famille}`, "800 30px 'Nunito'", "700 30px 'Fraunces'"].map(x => document.fonts.load(x))).catch(() => {});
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
    if (opts.flou && page.texte.trim()) {
      // On écrit à part, on réduit deux fois puis on agrandit : il ne reste qu'un voile d'encre.
      const calque = document.createElement('canvas');
      calque.width = W; calque.height = H;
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
      ctx.drawImage(source, 0, 0, W, H);
      ctx.restore();
    } else ecrire(ctx);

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
      if (estWashi(s.id)) {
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
        const im = await chargerImage(imgInspiration(c.id)).catch(() => null);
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
      ctx.font = `700 ${W * 0.034}px 'Fraunces', serif`;
      ctx.fillStyle = f.sombre ? 'rgba(247, 239, 228, .6)' : 'rgba(47, 39, 33, .45)';
      ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('Yori', W * 0.95, H * 0.978);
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

  function souvenirDuJour() {
    for (const [mois, titre] of [[12, 'Il y a un an'], [6, 'Il y a six mois'], [3, 'Il y a trois mois'], [1, 'Il y a un mois']]) {
      const p = pageDu(jourDecale(mois, 0));
      if (p) return { page: p, titre };
    }
    const p7 = pageDu(jourDecale(0, 7));
    if (p7) return { page: p7, titre: 'Il y a une semaine' };
    const limite = jourDecale(0, 14);
    const anciennes = etat.pages.filter(p => p.date <= limite);
    if (!anciennes.length) return null;
    return { page: anciennes[hachage(aujourdhui()) % anciennes.length], titre: 'Un souvenir' }; // la même toute la journée
  }

  function rendreSouvenir() {
    const z = $('#accueil-souvenir');
    const s = souvenirDuJour();
    if (!s) { z.innerHTML = ''; return; }
    const extrait = s.page.texte.trim().replace(/\s+/g, ' ');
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
    $('#btn-souvenir').addEventListener('click', () => ouvrirEditeur(s.page.date));
  }

  /* ---------- RÉCAP DU MOIS ---------- */
  function statsMois(an, mois) {
    const pages = etat.pages.filter(p => { const d = dateDe(p.date); return d.getFullYear() === an && d.getMonth() === mois; })
      .sort((a, b) => a.date.localeCompare(b.date));
    const mots = pages.reduce((n, p) => n + (p.texte.trim() ? p.texte.trim().split(/\s+/).length : 0), 0);
    const humeurs = {}, stickers = {};
    pages.forEach(p => {
      if (p.humeur) humeurs[p.humeur] = (humeurs[p.humeur] || 0) + 1;
      p.stickers.forEach(s => { if (estCatalogue(s.id)) stickers[s.id] = (stickers[s.id] || 0) + 1; });
    });
    const top = Object.entries(stickers).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id);
    const nom = new Date(an, mois, 1).toLocaleDateString('fr-FR', { month: 'long' });
    return { an, mois, nom, pages, mots, humeurs, top };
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
    const deco = [...pages].sort((a, b) => b.stickers.length - a.stickers.length)[0];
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
    const nom = capitale(st.nom);
    const jours = new Set(st.pages.map(p => p.date)).size;
    const fonds = {};
    st.pages.forEach(p => { fonds[p.fond] = (fonds[p.fond] || 0) + 1; });
    const fondsTries = Object.entries(fonds).sort((a, b) => b[1] - a[1]).map(([id]) => id).filter(id => fond(id));
    const comptes = {};
    st.pages.forEach(p => p.stickers.forEach(x => { if (estCatalogue(x.id)) comptes[x.id] = (comptes[x.id] || 0) + 1; }));
    const collage = Object.keys(comptes).sort((a, b) => comptes[b] - comptes[a]).slice(0, 5);
    const totalHumeurs = Object.values(st.humeurs).reduce((a, b) => a + b, 0);
    const POSES = [[50, 46, 34, -6], [22, 30, 24, -14], [78, 28, 24, 12], [24, 74, 22, 9], [76, 72, 22, -10]];

    const diapos = [{
      classe: 'rc-couv',
      html: `<div class="rc-couv-fond" style="background-image:url(${imgFond(fondsTries[0] || 'coton')})"></div>
        <div class="rc-contenu">
          <p class="surtitre">Ton mois de</p>
          <h1 class="rc-grand">${nom}</h1>
          <div class="rc-collage">${collage.map((id, k) => `<img src="${imgSticker(id)}" alt="" style="left:${POSES[k][0]}%;top:${POSES[k][1]}%;width:${POSES[k][2]}%;rotate:${POSES[k][3]}deg;animation-delay:${200 + k * 120}ms">`).join('')}</div>
          <p class="rc-sous">${st.pages.length} page${st.pages.length > 1 ? 's' : ''} · ${jours} jour${jours > 1 ? 's' : ''} d'écriture · ${st.mots} mot${st.mots > 1 ? 's' : ''}</p>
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
          <p class="rc-sous">${fond(fondsTries[0]).nom}, ton papier préféré.</p>
        </div>`,
    }];
    if (st.top.length) diapos.push({
      classe: 'rc-stickers',
      html: `<div class="rc-contenu">
          <p class="surtitre">Tes stickers préférés</p>
          <h2 class="rc-titre">Ceux que tu as le plus collés</h2>
          <div class="rc-podium">${st.top.map((id, k) => `<figure style="animation-delay:${k * 160}ms"><img src="${imgSticker(id)}" alt=""><figcaption><b>${echappe(sticker(id).nom)}</b><span>${comptes[id]} page${comptes[id] > 1 ? 's' : ''}</span></figcaption></figure>`).join('')}</div>
        </div>`,
    });
    const choisies = troisPages(st.pages);
    diapos.push({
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
          b.addEventListener('click', e => { e.stopPropagation(); fermerRecap(); ouvrirEditeur(p.date); });
          ev.appendChild(b);
        });
      },
    });
    diapos.push({
      classe: 'rc-fin',
      html: `<div class="rc-contenu">
          <div class="rc-sceau">${sceau(86)}</div>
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
      ctx.fillStyle = 'rgba(47, 39, 33, .5)'; ctx.font = "700 44px 'Fraunces', serif"; ctx.fillText('Yori', W / 2, H - 70);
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
    if (d.getDate() > 7 || !st.pages.length) { z.innerHTML = ''; return; }
    z.innerHTML = `<button class="carte carte-recap" id="btn-recap-accueil" type="button">
        <div><p class="surtitre">Ton récap est prêt</p>
        <h2 class="titre-2" style="text-transform:capitalize">${st.nom}</h2>
        <p class="discret">${st.pages.length} page${st.pages.length > 1 ? 's' : ''}, ${st.mots} mot${st.mots > 1 ? 's' : ''}</p></div>
        <span class="fleche">${FLECHE}</span></button>`;
    $('#btn-recap-accueil').addEventListener('click', () => feuilleRecap(st.an, st.mois));
  }

  /* ---------- ENVELOPPE BONUS DE LA SEMAINE ---------- */
  // 3 pages dans la semaine = une enveloppe bonus. Rien ne se perd si on écrit moins.
  const PAGES_POUR_BONUS = 3;
  function lundiDe(d = new Date()) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)); return isoDe(x); }
  function pagesCetteSemaine() {
    const debut = lundiDe(), fin = isoDe(new Date(dateDe(debut).getFullYear(), dateDe(debut).getMonth(), dateDe(debut).getDate() + 6));
    return etat.pages.filter(p => p.date >= debut && p.date <= fin && (p.texte.trim() || p.stickers.length)).length;
  }
  function verifierBonusSemaine() {
    if (pagesCetteSemaine() < PAGES_POUR_BONUS || etat.bonus.semaine === lundiDe()) return false;
    etat.bonus.semaine = lundiDe();
    etat.bonus.dispo++;
    sauver();
    return true;
  }
  function rendreBonus() {
    const z = $('#accueil-bonus');
    const n = Math.min(pagesCetteSemaine(), PAGES_POUR_BONUS);
    if (etat.bonus.dispo > 0) {
      z.innerHTML = `<button class="carte carte-bonus dispo" id="btn-bonus" type="button">
          <div class="mini-enveloppe">${dessinEnveloppe()}</div>
          <div><p class="surtitre">Cadeau de la semaine</p><h2 class="titre-2">Une enveloppe bonus t'attend</h2>
          <p class="discret">Pour tes ${PAGES_POUR_BONUS} pages cette semaine.</p></div></button>`;
      $('#btn-bonus').addEventListener('click', () => lancerOuverture({ bonus: true }));
      return;
    }
    const gagnee = etat.bonus.semaine === lundiDe();
    const ouverte = !enveloppeDispo() && etat.dernierTirage.length;
    z.innerHTML = `<div class="carte carte-enveloppes">
        ${ouverte ? `<div class="ce-ligne"><div class="recap-tirage">${etat.dernierTirage.map(miniTirage).join('')}</div>
          <p class="discret">Ta prochaine enveloppe arrive demain matin.</p></div>` : ''}
        <div class="ce-ligne bonus">
          <div class="points-semaine" aria-hidden="true">${[0, 1, 2].map(i => `<i class="${i < n ? 'plein' : ''}"></i>`).join('')}</div>
          <p class="discret">${gagnee ? 'Enveloppe bonus de la semaine ouverte. La prochaine arrive lundi.'
            : n === 0 ? `${PAGES_POUR_BONUS} pages cette semaine, et une enveloppe bonus est à toi.`
            : `${n} page${n > 1 ? 's' : ''} cette semaine. Encore ${PAGES_POUR_BONUS - n} pour une enveloppe bonus.`}</p>
        </div>
        ${ouverte && OUTILS_DE_TEST ? '<button class="lien" id="btn-test-env" type="button">Test : rouvrir une enveloppe</button>' : ''}
      </div>`;
    const rouvrir = $('#btn-test-env', z);
    if (rouvrir) rouvrir.addEventListener('click', () => { etat.derniereEnveloppe = null; sauver(); rendreAccueil(); });
  }

  /* ---------- SUGGESTION DU MOMENT (une seule à la fois) ---------- */
  // Après la première page : être prévenue du lancement. Après quelques jours d'écriture : un rappel le soir.
  // La liste d'attente vit sur le serveur de Yori (Supabase). La clé ci-dessous est la clé publique :
  // elle ne permet que d'ajouter une adresse, jamais de lire la liste.
  const SERVEUR = { url: 'https://evjrfgwwmbmaszwdsong.supabase.co', cle: 'sb_publishable_soMdgMRZLMmKKYaq452gGQ_LJMFXKsw' };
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
  const joursEcrits = () => new Set(etat.pages.filter(p => p.texte.trim() || p.stickers.length).map(p => p.date)).size;
  function rendreSuggestion() {
    const z = $('#accueil-suggestion');
    const p = etat.profil;
    let inscrite = false;
    try { inscrite = localStorage.getItem('yori_subscribed') === 'true'; } catch { /* rien */ }
    // Avant tout le reste : prévenir quand une page existe en deux versions.
    if ((etat.copies || []).length && p.copiesAVoir) {
      const x = etat.copies[etat.copies.length - 1];
      z.innerHTML = `<div class="carte suggestion">
          <p class="surtitre">Rien n'est perdu</p>
          <h2 class="titre-2">Deux versions d'une même page</h2>
          <p class="discret">${x.de === 'lettre' ? 'Une lettre' : `Ta page du ${dateLongue(x.ref)}`} a été modifiée sur deux appareils. Yori a gardé les deux.</p>
          <button class="bouton terracotta petit" id="sg-copies" type="button">Voir l'autre version</button>
        </div>`;
      $('#sg-copies', z).addEventListener('click', feuilleCopies);
      return;
    }
    if (!p.listeAttente && !inscrite && joursEcrits() >= 1) {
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
          suivre('liste_attente', { source: 'app' });
          z.innerHTML = `<div class="carte suggestion merci"><h2 class="titre-2">Merci, c'est noté !</h2><p class="discret">On t'écrit le jour de la sortie. D'ici là, ton journal t'attend ici.</p></div>`;
        }).catch(() => {
          btn.disabled = false; btn.textContent = texte;
          toast(navigator.onLine === false ? 'Pas de connexion pour l’instant. Réessaie un peu plus tard.' : 'Ça n’a pas marché cette fois. Réessaie dans un instant.');
        });
      });
      return;
    }
    if (comptesVisibles() && !serveur.session && !p.sauvegardeProposee && joursEcrits() >= 2) {
      z.innerHTML = `<div class="carte suggestion">
          <p class="surtitre">Pour ne rien perdre</p>
          <h2 class="titre-2">Mets ton journal à l'abri</h2>
          <p class="discret">Pour l'instant, tes pages vivent seulement sur ce téléphone. Sauvegarde-les pour les retrouver partout. C'est gratuit.</p>
          <button class="bouton terracotta petit" id="sg-sauver" type="button">Sauvegarder mon journal</button>
          <button class="lien" id="sg-non" type="button">Plus tard</button>
        </div>`;
      $('#sg-sauver', z).addEventListener('click', () => feuilleSauvegarde());
      $('#sg-non', z).addEventListener('click', () => { p.sauvegardeProposee = true; sauver(); rendreSuggestion(); });
      return;
    }
    if (!p.rappel && !p.rappelPropose && joursEcrits() >= 3) {
      z.innerHTML = `<div class="carte suggestion">
          <p class="surtitre">Ça devient une habitude</p>
          <h2 class="titre-2">Un petit rappel le soir ?</h2>
          <p class="discret">Un message tout doux pour penser à ta page, à l'heure qui te va.</p>
          <div class="choix-ligne" role="group" aria-label="Heure du rappel">${['20:00', '21:00', '22:00'].map(h => `<button type="button" data-h="${h}">${h.replace(':00', ' h')}</button>`).join('')}</div>
          <button class="lien" id="sg-non" type="button">Non merci</button>
        </div>`;
      $('#sg-non', z).addEventListener('click', () => { p.rappelPropose = true; sauver(); rendreSuggestion(); });
      $$('[data-h]', z).forEach(b => b.addEventListener('click', async () => {
        p.rappel = b.dataset.h; p.rappelPropose = true; sauver();
        try { if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); } catch { /* rien */ }
        toast(`Rappel à ${b.dataset.h.replace(':00', ' h')}, modifiable dans Moi`);
        rendreSuggestion();
      }));
      return;
    }
    if (!etat.lettres.length && !p.lettreProposee && joursEcrits() >= 2) {
      z.innerHTML = `<div class="carte suggestion">
          <p class="surtitre">Une idée pour ce soir</p>
          <h2 class="titre-2">Écris à toi, dans six mois</h2>
          <p class="discret">Une lettre scellée, qui t'attendra ici le moment venu. Comme une enveloppe, mais de toi.</p>
          <button class="bouton terracotta petit" id="sg-lettre" type="button">Écrire ma lettre</button>
          <button class="lien" id="sg-non" type="button">Une autre fois</button>
        </div>`;
      $('#sg-lettre', z).addEventListener('click', ecrireLettre);
      $('#sg-non', z).addEventListener('click', () => { p.lettreProposee = true; sauver(); rendreSuggestion(); });
      return;
    }
    z.innerHTML = '';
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
    const url = `${location.origin}${location.pathname}?cadeau=${code}`;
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
    const c = depuisCode(code);
    try { history.replaceState(null, '', location.pathname); } catch { /* rien */ }
    if (!c || !c.n) return;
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
        annoncerCollections(verifierCollections());
        if (ecranCourant === 'collection') rendreCollection();
      }));
  }

  /* ---------- LETTRES AU FUTUR ---------- */
  // On écrit à soi-même ; la lettre arrive dans un mois, six mois ou un an, comme une enveloppe.
  const DELAIS = [['1', 'Dans un mois'], ['6', 'Dans six mois'], ['12', 'Dans un an']];
  const dansMois = n => { const d = new Date(); return isoDe(new Date(d.getFullYear(), d.getMonth() + n, d.getDate())); };
  const dateComplete = iso => dateDe(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const lettresArrivees = () => etat.lettres.filter(l => !l.ouverte && l.arrive <= aujourdhui());
  function ilYa(iso) {
    const a = dateDe(iso), b = new Date();
    const mois = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
    if (mois >= 12) return mois >= 24 ? `il y a ${Math.floor(mois / 12)} ans` : 'il y a un an';
    if (mois >= 2) return `il y a ${mois} mois`;
    if (mois === 1) return 'il y a un mois';
    return 'il y a quelques jours';
  }

  function ecrireLettre() {
    let delai = '6';
    ouvrirFeuille(`<h3>Une lettre pour plus tard</h3>
      <p class="discret">Écris à la personne que tu seras. Personne d'autre ne la lira.</p>
      <textarea class="lettre-champ" id="lt-texte" maxlength="2000" placeholder="Chère moi du futur,"></textarea>
      <div class="titre-groupe">Elle arrivera</div>
      <div class="choix-ligne" role="radiogroup" aria-label="Quand arrivera la lettre">${DELAIS.map(([v, n]) => `<button type="button" role="radio" aria-checked="${v === delai}" class="${v === delai ? 'actif' : ''}" data-d="${v}">${n}</button>`).join('')}</div>
      <button class="bouton terracotta plein" id="lt-sceller" type="button" style="margin-top:16px" disabled>Sceller ma lettre</button>`, el => {
      const champ = $('#lt-texte', el), go = $('#lt-sceller', el);
      champ.addEventListener('input', () => { go.disabled = champ.value.trim().length < 3; });
      $$('[data-d]', el).forEach(b => b.addEventListener('click', () => {
        delai = b.dataset.d;
        $$('[data-d]', el).forEach(x => { x.classList.toggle('actif', x === b); x.setAttribute('aria-checked', String(x === b)); });
      }));
      go.addEventListener('click', () => {
        const lettre = { id: Date.now().toString(36), ecrite: aujourdhui(), arrive: dansMois(Number(delai)), texte: champ.value.trim(), ouverte: false };
        etat.lettres.push(lettre);
        sauver();
        suivre('lettre_ecrite', { delai: `${delai} mois` });
        $('#feuille-contenu').innerHTML = `<div class="detail lettre-scellee">
            <div class="scene-mini">${dessinEnveloppe()}</div>
            <h3>Ta lettre est scellée</h3>
            <p class="discret">Elle t'attendra ici le ${dateComplete(lettre.arrive)}.</p>
            <div class="actions"><button class="bouton plein" id="lt-ok" type="button">Parfait</button></div></div>`;
        vibrer(20);
        $('#lt-ok').addEventListener('click', () => { fermerFeuille(); if (ecranCourant === 'accueil') rendreAccueil(); if (ecranCourant === 'plus') rendrePlus(); });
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
    $('#moment-scene').innerHTML = `<div class="lettre-scene">${dessinEnveloppe()}</div>`;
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
  const connexionEnAttente = stockageJSON('yori.connexion'); // { email, humeurs, quand } entre la demande et le code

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
          await serveur.demanderCode(email, location.origin + location.pathname);
          connexionEnAttente.ecrire({ email, humeurs, quand: Date.now() });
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
        try { await serveur.demanderCode(email, location.origin + location.pathname); toast('Un nouveau code est parti'); }
        catch (err) { toast(messageServeur(err)); }
        setTimeout(() => { e.target.disabled = false; }, 60000); // le serveur n'envoie qu'un e-mail par minute à la même adresse
      });
    });
  }
  // Connectée : on enregistre les accords, puis on rapproche le téléphone et le serveur.
  async function apresConnexion(humeurs) {
    connexionEnAttente.effacer();
    ouvrirFeuille(`<div class="detail sv"><h3>Un instant…</h3><p class="discret">On met ton journal en lieu sûr.</p></div>`);
    const pagesAvant = etat.pages.length;
    try {
      const o = await sauvegarde.ouvrir({ humeurs: !!humeurs });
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
      const t = String((x.contenu && x.contenu.texte) || '').trim();
      const n = ((x.contenu && x.contenu.stickers) || []).length;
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

  // Au démarrage : retour d'un lien de connexion, puis première sauvegarde et reprises automatiques.
  function demarrerSauvegarde() {
    if (!sauvegarde) return;
    if (/(^#|&)(access_token|error|error_code)=/.test(location.hash)) {
      const fragment = location.hash;
      try { history.replaceState(null, '', location.pathname + location.search); } catch { /* rien */ }
      const attente = connexionEnAttente.lire();
      serveur.reprendreDepuisAdresse(fragment)
        .then(s => { if (s) apresConnexion(!!(attente && attente.humeurs)); })
        .catch(() => ouvrirFeuille(`<div class="detail sv"><h3>Ce lien ne marche plus</h3><p class="discret">Il a expiré ou a déjà servi. Demande un nouveau code, c'est l'affaire d'un instant.</p>
            <button class="bouton terracotta plein" id="sv-ok" type="button">Recevoir un code</button></div>`, el => $('#sv-ok', el).addEventListener('click', () => feuilleSauvegarde({ email: attente && attente.email }))));
    } else if (serveur.session) planifierSauvegarde(1500);
    window.addEventListener('online', () => planifierSauvegarde(1000));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - (sauvegarde.dernier || 0) > 60000) planifierSauvegarde(800);
    });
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
        <div><b>${etat.pages.length}</b><span>page${etat.pages.length > 1 ? 's' : ''}</span></div>
        <div><b>${nbTresors}</b><span>trésors</span></div>
        <div><b>${etat.petales}</b><span>pétales</span></div>
      </div>
      ${carteSauvegarde()}
      <button class="carte carte-recap" id="moi-recap" type="button">
        <div><p class="surtitre">Ce mois-ci</p><h2 class="titre-2">Voir mon récap</h2></div>
        <span class="fleche">${FLECHE}</span>
      </button>
      <div class="carte lettres-carte">
        <div class="lc-entete"><div><p class="surtitre">Lettres au futur</p><h2 class="titre-2">${etat.lettres.length ? 'Mes lettres' : 'Écrire à moi plus tard'}</h2></div>
          <button class="bouton petit" id="moi-lettre" type="button">Écrire</button></div>
        ${etat.lettres.length ? `<ul class="lc-liste">${[...etat.lettres].reverse().map(l => `<li>${l.ouverte
            ? `<button type="button" class="lc-lettre" data-l="${l.id}"><b>Écrite le ${dateComplete(l.ecrite)}</b><span>Ouverte · la relire</span></button>`
            : `<div class="lc-lettre en-route"><b>Écrite le ${dateComplete(l.ecrite)}</b><span>${l.arrive <= aujourdhui() ? 'Arrivée : elle t’attend sur l’accueil' : `En route · arrive le ${dateComplete(l.arrive)}`}</span></div>`}</li>`).join('')}</ul>`
          : '<p class="discret">Une lettre scellée, qui arrive dans un mois, six mois ou un an.</p>'}
      </div>
      <div class="carte reglages-carte" style="margin-top:0">
        <h2 class="titre-2">Réglages</h2>
        <div class="reglage">
          <span>Thème</span>
          <div class="choix-ligne" role="radiogroup" aria-label="Thème">
            ${[['', 'Auto'], ['clair', 'Clair'], ['nuit', 'Nuit']].map(([v, n]) => `<button type="button" role="radio" aria-checked="${(themeChoisi || '') === v}" class="${(themeChoisi || '') === v ? 'actif' : ''}" data-theme-choix="${v}">${n}</button>`).join('')}
          </div>
        </div>
        <div class="reglage">
          <span>Rappel du soir</span>
          <div class="choix-ligne" role="radiogroup" aria-label="Rappel du soir">
            ${[['', 'Aucun'], ['20:00', '20 h'], ['21:00', '21 h'], ['22:00', '22 h']].map(([v, n]) => `<button type="button" role="radio" aria-checked="${(etat.profil.rappel || '') === v}" class="${(etat.profil.rappel || '') === v ? 'actif' : ''}" data-rappel="${v}">${n}</button>`).join('')}
          </div>
        </div>
        <label class="reglage interrupteur">
          <span>Cartes d'inspiration<small>De temps en temps dans ton enveloppe : une image et une question pour ta page. Aucune prédiction.</small></span>
          <input type="checkbox" id="reglage-cartes" ${etat.profil.sansCartes ? '' : 'checked'}>
        </label>
        <label class="reglage interrupteur">
          <span>Garder mes humeurs<small>Elles colorent ton calendrier et restent sur ce téléphone. Désactiver efface celles déjà enregistrées.</small></span>
          <input type="checkbox" id="reglage-humeur" ${etat.profil.consentHumeur ? 'checked' : ''}>
        </label>
      </div>
      <div class="carte bientot">
        <div class="logo">${sceau(34)}<span>Yori<b>+</b></span><em>Bientôt</em></div>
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
        <button class="lien" id="telecharger-donnees" type="button">Télécharger mes données</button>
        <a class="lien" href="${CONFIDENTIALITE}" target="_blank" rel="noopener">Confidentialité</a>
        <button class="lien" id="voir-chances" type="button">Voir les chances de l'enveloppe</button>
        <button class="lien" id="reinit" type="button">Effacer mon journal de ce téléphone</button>
        ${OUTILS_DE_TEST ? `<button class="lien" id="test-pages" type="button">Test : ajouter des pages d'exemple</button>
        <button class="lien" id="test-lettres" type="button">Test : faire arriver mes lettres</button>
        <button class="lien" id="revoir-accueil" type="button">Test : revoir l'accueil</button>` : ''}
      </div>`;
    const d = new Date();
    $('#moi-recap', z).addEventListener('click', () => feuilleRecap(d.getFullYear(), d.getMonth()));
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
    $$('[data-rappel]', z).forEach(b => b.addEventListener('click', () => { etat.profil.rappel = b.dataset.rappel || null; sauver(); rendrePlus(); }));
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
      etat = etatInitial(); sauver();
      try { const db = await basePhotos; db.transaction('photos', 'readwrite').objectStore('photos').clear(); photosURL.clear(); } catch { /* rien */ }
      onboarding.demarrer();
    });
  }

  /* ---------- LOGO ---------- */
  // Sceau de cire à fleur : le même que sur l'enveloppe du jour.
  function sceau(taille = 64) {
    const n = 16, pts = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const r = 46 + 2.6 * Math.sin(a * n) + 1.2 * Math.sin(a * 5 + 1);
      pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`);
    }
    const petales = [0, 72, 144, 216, 288].map(a => `<ellipse cx="50" cy="31" rx="10.5" ry="15" transform="rotate(${a} 50 50)"/>`).join('');
    return `<svg class="sceau-logo" viewBox="0 0 100 100" width="${taille}" height="${taille}" aria-hidden="true">
      <defs><radialGradient id="cire" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#E7957A"/><stop offset=".55" stop-color="#C4663F"/><stop offset="1" stop-color="#94452B"/></radialGradient></defs>
      <polygon points="${pts.join(' ')}" fill="url(#cire)"/>
      <circle cx="50" cy="50" r="35" fill="none" stroke="rgba(255,230,215,.35)" stroke-width="2"/>
      <g fill="#FBE3DA" opacity=".95">${petales}</g>
      <circle cx="50" cy="50" r="6.5" fill="#F3C1CA"/>
    </svg>`;
  }
  try { // icône d'onglet
    const lien = document.createElement('link');
    lien.rel = 'icon';
    lien.href = 'data:image/svg+xml,' + encodeURIComponent(sceau(64).replace('class="sceau-logo" ', 'xmlns="http://www.w3.org/2000/svg" '));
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
      const dejaCommencee = etat.pages.some(p => p.date === aujourdhui() && (p.texte.trim() || p.stickers.length));
      const stickers = tirage && !dejaCommencee ? tirage.filter(t => t.type === 'sticker').map(t => t.id) : [];
      const fondTire = tirage ? [...tirage].reverse().find(t => t.type === 'fond') : null;
      etat.profil.etape = 'page';
      sauver();
      ouvrirEditeur(aujourdhui(), stickers, { onboarding: true, fond: fondTire && fondTire.id });
    }

    const etapes = {
      accueil() {
        afficher('accueil', `
          <div class="ob-haut">
            <p class="ob-marque-petite">${sceau(30)}Yori</p>
            <button class="ob-enveloppe" id="ob-enveloppe" type="button" aria-label="Ouvrir ma première enveloppe">${dessinEnveloppe()}</button>
            <h1 class="ob-titre">Ta première enveloppe t'attend</h1>
            <p class="ob-texte">Chaque jour, trois cartes à découvrir pour décorer une page rien qu'à toi.</p>
          </div>
          <div class="ob-bas">
            <button class="bouton terracotta plein" id="ob-go" type="button">Ouvrir ma première enveloppe</button>
            <p class="ob-note">Gratuit, et sans créer de compte.</p>
            ${comptesVisibles() && !serveur.session ? '<button class="lien ob-retrouver" id="ob-retrouver" type="button">J\'ai déjà un journal</button>' : ''}
          </div>`,
        z => {
          if ($('#ob-retrouver', z)) $('#ob-retrouver', z).addEventListener('click', () => feuilleSauvegarde({ retrouver: true }));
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
            <div class="ob-logo">${sceau(80)}</div>
            <h1 class="ob-titre">On se retrouve bientôt !</h1>
            <p class="ob-texte">Yori est pensé pour les 15 ans et plus. Ton enveloppe t'attendra le moment venu.</p>
          </div>
          ${OUTILS_DE_TEST ? '<div class="ob-bas"><button class="lien" id="ob-test-reset" type="button">Test : recommencer</button></div>' : ''}`,
        z => { const b = $('#ob-test-reset', z); if (b) b.addEventListener('click', () => { etat = etatInitial(); sauver(); onboarding.demarrer(); }); });
      },

      // Après la première page : le prénom, et c'est tout.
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
          const suite = () => { etat.profil.pseudo = champ.value.trim(); sauver(); terminer(); };
          $('#ob-suite', z).addEventListener('click', suite);
          champ.addEventListener('keydown', e => { if (e.key === 'Enter') suite(); });
          $('#ob-passer', z).addEventListener('click', () => { etat.profil.pseudo = ''; sauver(); terminer(); });
        });
      },
    };

    function terminer() {
      etat.profil.onboardingFini = true;
      etat.profil.etape = null;
      sauver();
      suivre('onboarding_fini');
      aller('accueil');
      toast(etat.profil.pseudo ? `Bienvenue ${etat.profil.pseudo} !` : 'Bienvenue sur Yori !');
      setTimeout(montrerCadeau, 1600); // si elle est arrivée par un lien cadeau
    }

    return {
      demarrer(reprendre) {
        if (etat.profil.refuse) { etapes.tropJeune(); return; }
        const e = reprendre ? etat.profil.etape : null;
        const pageFaite = etat.pages.some(p => p.date === aujourdhui() && (p.texte.trim() || p.stickers.length));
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
  if (etat.profil.onboardingFini) { aller('accueil'); setTimeout(montrerCadeau, 500); }
  else onboarding.demarrer(true);
  demarrerSauvegarde();
})();
