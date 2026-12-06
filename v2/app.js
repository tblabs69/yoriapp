(() => {
  'use strict';
  const D = window.YORI_DATA;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const STOCKAGE = 'yori.v2';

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
  const humeur = id => D.humeurs.find(h => h.id === id);
  const echappe = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- DATES ---------- */
  const isoDe = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const aujourdhui = () => isoDe(new Date());
  const dateDe = iso => { const [a, m, j] = iso.split('-').map(Number); return new Date(a, m - 1, j); };
  const dateLongue = iso => dateDe(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const dateCourte = iso => dateDe(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  const hachage = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const amorceDu = iso => D.amorces[hachage(iso) % D.amorces.length];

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
  etat.pages = (etat.pages || []).filter(p => (p.texte || '').trim() || (p.stickers || []).length || p.humeur);
  // Un visuel retiré du catalogue ne doit rien casser : on nettoie ce qui y fait encore référence.
  (() => {
    const stickersConnus = new Set(D.stickers.map(x => x.id)), fondsConnus = new Set(D.fonds.map(x => x.id));
    Object.keys(etat.stickers).forEach(id => { if (!stickersConnus.has(id)) delete etat.stickers[id]; });
    Object.keys(etat.fonds).forEach(id => { if (!fondsConnus.has(id)) delete etat.fonds[id]; });
    etat.dernierTirage = (etat.dernierTirage || []).filter(t => (t.type === 'fond' ? fondsConnus : stickersConnus).has(t.id));
    etat.pages.forEach(p => {
      if (!fondsConnus.has(p.fond)) p.fond = 'coton';
      p.stickers = (p.stickers || []).filter(x => x.id.startsWith('washi:') || stickersConnus.has(x.id));
    });
  })();
  const sauver = () => { try { localStorage.setItem(STOCKAGE, JSON.stringify(etat)); } catch { /* mode privé : on continue sans */ } };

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
    el.className = 'page' + (f.sombre ? ' sombre' : '');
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

  function rendreSticker(s, editable) {
    const el = document.createElement('div');
    el.className = 'p-sticker' + (estWashi(s.id) ? ' p-washi' : '');
    el.dataset.uid = s.uid;
    if (editable) {
      const info = estWashi(s.id) ? D.washis.find(w => 'washi:' + w.id === s.id) : sticker(s.id);
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', `${info ? info.nom : 'Sticker'} : flèches pour déplacer, + et − pour la taille, R pour tourner, Suppr pour retirer`);
    }
    el.innerHTML = (estWashi(s.id) ? visuelWashi(s.id) : `<img src="${imgSticker(s.id)}" alt=""${editable ? '' : ' loading="lazy" decoding="async"'}>`) + (editable ? `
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
  const ECRANS_ONBOARDING = ['onboarding', 'ouverture', 'editeur'];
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
    return `${h < 18 ? 'Bonjour' : 'Bonsoir'}${nom}.`;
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

  function texteRebours() {
    const maintenant = new Date();
    const demain = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + 1);
    const s = Math.max(0, Math.floor((demain - maintenant) / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return h > 0 ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min ${String(sec).padStart(2, '0')} s`;
  }

  let jourAffiche = null;
  function rendreAccueil() {
    const iso = aujourdhui();
    jourAffiche = iso;
    $('#accueil-date').textContent = dateLongue(iso);
    $('#accueil-salut').textContent = salut();

    // Enveloppe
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
    } else {
      zoneEnv.innerHTML = `
        <div class="enveloppe-carte ouverte">
          <p class="surtitre">Ouverte aujourd'hui</p>
          <h2 class="titre-2" style="margin-top:0">Prochaine enveloppe dans <span class="compte-rebours" id="rebours">${texteRebours()}</span></h2>
          <div class="recap-tirage">${etat.dernierTirage.map(miniTirage).join('')}</div>
          <button class="lien" id="btn-demo-env" type="button" style="margin-top:8px">Démo : rouvrir une enveloppe</button>
        </div>`;
      $('#btn-demo-env').addEventListener('click', () => { etat.derniereEnveloppe = null; sauver(); rendreAccueil(); });
    }

    // Page du jour
    const page = etat.pages.find(p => p.date === iso);
    const zonePage = $('#accueil-page');
    zonePage.innerHTML = `
      <button class="carte page-du-jour" id="btn-page-jour" type="button">
        ${page ? '<div class="vignette-cadre"></div>' : `<div class="page-vide">${CRAYON}</div>`}
        <div>
          <h2 class="titre-2">${page ? 'Ta page du jour' : 'Écrire ma page'}</h2>
          ${page ? '<p class="discret">Continuer</p>' : `<p class="amorce">${echappe(amorceDu(iso))}</p>`}
        </div>
        <span class="fleche">${FLECHE}</span>
      </button>`;
    if (page) $('.vignette-cadre', zonePage).appendChild(rendrePage(page, 74));
    $('#btn-page-jour').addEventListener('click', () => ouvrirEditeur(aujourdhui()));

    verifierBonusSemaine();
    rendreBonus();
    rendreRecapAccueil();
    rendreSouvenir();

    rendreMois();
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
    if (ecranCourant !== 'accueil') return;
    if (jourAffiche !== aujourdhui() || (enveloppeDispo() && $('#rebours'))) { rendreAccueil(); return; }
    const r = $('#rebours');
    if (r) r.textContent = texteRebours();
  }
  setInterval(verifierJour, 1000);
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
  function appliquerTirage(res, bonus) {
    res.forEach(t => {
      const cle = t.type === 'sticker' ? 'stickers' : 'fonds';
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
    const res = options.premiere ? tirerPremiere() : tirer();
    if (options.premiere) { etat.profil.premiereOuverte = true; }
    appliquerTirage(res, options.bonus); // acquis même si on ferme en cours de route
    const collectionsFinies = verifierCollections();
    res.forEach(t => { const i = new Image(); i.src = t.type === 'fond' ? imgFond(t.id) : imgSticker(t.id); });
    ouverture = { res, index: 0, phase: 'enveloppe', onboarding: !!options.onboarding, collections: collectionsFinies };
    $('#ouverture-fermer').hidden = !!options.onboarding;

    const ecran = $('#ecran-ouverture');
    ecran.classList.remove('halo');
    $('#ouverture-scene').innerHTML = `<div class="rayons" id="rayons"></div>${dessinEnveloppe()}`;
    $('#ouverture-plateau').innerHTML = res.map(() => '<div class="emplacement"></div>').join('');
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
    consigne('Touche pour retourner', `1 / ${ouverture.res.length}`);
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

  function toucherCarte(i, place) {
    if (!ouverture || ouverture.phase !== 'cartes' || i !== ouverture.index) return;
    const t = ouverture.res[i];
    const carte = $('.tirage', place);
    if (!carte.classList.contains('retournee')) {
      ouverture.phase = 'anim';
      const retourner = () => {
        carte.classList.add('retournee', 'r-' + t.rarete);
        effets(t.rarete);
        consigne('Touche pour continuer', `${i + 1} / ${ouverture.res.length}`);
        setTimeout(() => { ouverture.phase = 'cartes'; }, 450);
      };
      if (t.rarete === 'legendaire') {
        carte.classList.add('tremble');
        vibrer([20, 40, 20]);
        setTimeout(retourner, 520);
      } else retourner();
      return;
    }
    // carte déjà retournée : on la range
    ouverture.phase = 'anim';
    carte.classList.add('vers-plateau');
    $('#ecran-ouverture').classList.remove('halo');
    $('#rayons').classList.remove('visible');
    setTimeout(() => {
      place.remove();
      const emp = $$('#ouverture-plateau > *')[i];
      const tmp = document.createElement('div');
      tmp.innerHTML = miniTirage(t);
      emp.replaceWith(tmp.firstElementChild);
      ouverture.index++;
      if (ouverture.index >= ouverture.res.length) montrerBilan();
      else {
        ouverture.phase = 'cartes';
        consigne('Touche pour retourner', `${ouverture.index + 1} / ${ouverture.res.length}`);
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

  $('#ouverture-fermer').addEventListener('click', () => aller('accueil'));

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
    if (edition.onboarding) { astuce = 'ecrire'; montrerAstuce('Écris quelques mots, même une seule ligne suffit.'); }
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
    if (edition.onboarding) {
      if (!edition.page.texte.trim() && !edition.page.stickers.length) { toast('Écris quelques mots pour ta première page'); return; }
      clearTimeout(minuterieSauvegarde);
      sauver();
      edition = null;
      cacherAstuce();
      onboarding.apresPage();
      return;
    }
    const page = edition.page;
    const vide = !page.texte.trim() && !page.stickers.length && !page.humeur;
    quitterEditeur(!vide);
    if (!vide) feuillePageRangee(page);
  });

  $$('.outil').forEach(b => b.addEventListener('click', () => {
    choisir(null);
    const o = b.dataset.outil;
    if (o === 'stickers') feuilleStickers();
    if (o === 'fonds') feuilleFonds();
    if (o === 'ecriture') feuilleEcriture();
    if (o === 'humeur') feuilleHumeur();
    if (o === 'amorce') ajouterAmorce();
  }));

  function feuilleStickers() {
    const washis = `<div class="titre-groupe">Masking tape</div>
      <div class="grille-choix washis">${D.washis.map(w => `<button type="button" data-id="washi:${w.id}" aria-label="${echappe(w.nom)}">${visuelWashi('washi:' + w.id)}</button>`).join('')}</div>`;
    const html = D.collections.map(c => {
      const possedes = D.stickers.filter(s => s.collection === c.id && etat.stickers[s.id]);
      if (!possedes.length) return '';
      return `<div class="titre-groupe">${c.nom}</div>
        <div class="grille-choix">${possedes.map(s => `<button type="button" data-id="${s.id}" aria-label="${echappe(s.nom)}"><img src="${imgSticker(s.id)}" alt=""></button>`).join('')}</div>`;
    }).join('');
    ouvrirFeuille(`<h3>Stickers</h3><p class="discret">Touche pour coller, puis fais glisser. La poignée ronde sert à tourner et agrandir.</p>${washis}${html}`, el => {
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

  function ajouterAmorce() {
    const ta = $('textarea', edition.el);
    const dispo = D.amorces.filter(a => !ta.value.includes(a));
    const a = dispo.length ? dispo[Math.floor(Math.random() * dispo.length)] : D.amorces[0];
    ta.value = ta.value.trim() ? ta.value.replace(/\s*$/, '') + '\n\n' + a + ' ' : a + ' ';
    edition.page.texte = ta.value;
    ajusterTexte();
    modifie();
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }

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
    } else {
      const items = [...D.fonds].sort((a, b) => ORDRE_RARETE[a.rarete] - ORDRE_RARETE[b.rarete]);
      zone.innerHTML = `<div class="serie">
        <div class="serie-entete"><div><h2 class="titre-2">Fonds de page</h2></div><span class="serie-compte">${nbF} / ${items.length}</span></div>
        <div class="progression"><i style="width:${nbF / items.length * 100}%"></i></div>
        <div class="grille-collection fonds">${items.map(f => caseHTML(f, 'fond')).join('')}</div></div>`;
    }
    $$('.case', zone).forEach(b => b.addEventListener('click', () => detail(b.dataset.type, b.dataset.id)));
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
        <p class="discret">${n ? (n > 1 ? `Tu l'as en ${n} exemplaires.` : 'Dans ta collection.') : `Il peut tomber dans ton enveloppe. Sinon, tu peux le prendre avec tes pétales.`}</p>
        <div class="actions">
          ${n ? `<button class="bouton terracotta plein" id="d-utiliser" type="button">${type === 'fond' ? 'Mettre en fond de ma page' : 'Coller dans ma page'}</button>
                 ${n > 1 ? '<button class="bouton contour plein" id="d-offrir" type="button">Offrir un exemplaire à une amie</button>' : ''}`
              : `<button class="bouton plein" id="d-echanger" type="button" ${etat.petales < cout ? 'disabled' : ''}>Choisir pour ${cout} pétales</button>
                 <p class="discret" style="font-size:13px">Tu as ${etat.petales} pétales.</p>`}
        </div></div>`, el => {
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
  async function imageDePage(page, W = 1080, signature = true) {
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
    ctx.fillText(dateLongue(page.date), W * 0.07, H * 0.045);

    const taille = W * 0.068 * pol.taille * (page.taille || 1) * (page.fit || 1);
    ctx.font = `500 ${taille}px ${pol.famille}`;
    const hl = taille * 1.3, bas = H * 0.89;
    let y = H * 0.13;
    for (const l of lignesTexte(ctx, page.texte, W * 0.86)) {
      if (y + hl > bas + 2) break;
      ctx.fillText(l, W * 0.07, y + (hl - taille) / 2);
      y += hl;
    }

    const hum = humeur(page.humeur);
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

  async function partagerPage(page) {
    toast('Ton image se prépare…');
    try {
      const c = await imageDePage(page);
      const r = await partagerCanvas(c, `yori-${page.date}.png`, 'Ma page du jour');
      if (r === 'enregistre') toast('Image enregistrée');
    } catch {
      toast('Un petit souci, réessaie dans un instant');
    }
  }

  function feuillePageRangee(page) {
    ouvrirFeuille(`<div class="detail">
        <div class="apercu-page" id="apercu-page"></div>
        <h3>Page rangée dans ton journal</h3>
        <p class="discret">Envie de la montrer ? Tu peux la partager en image.</p>
        <div class="actions">
          <button class="bouton terracotta plein" id="pr-partager" type="button">Partager en image</button>
          <button class="lien" id="pr-fermer" type="button">Plus tard</button>
        </div></div>`, el => {
      $('#apercu-page', el).appendChild(rendrePage(page, 150));
      $('#pr-partager', el).addEventListener('click', () => partagerPage(page));
      $('#pr-fermer', el).addEventListener('click', fermerFeuille);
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
      p.stickers.forEach(s => { if (!estWashi(s.id)) stickers[s.id] = (stickers[s.id] || 0) + 1; });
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

  function feuilleRecap(an, mois) {
    const st = statsMois(an, mois);
    if (!st.pages.length) { toast('Écris une première page pour voir ton récap'); return; }
    ouvrirFeuille(`<div class="recap">
        <p class="surtitre">Ton récap</p>
        <h3 style="text-transform:capitalize">${st.nom} ${st.an}</h3>
        <div class="recap-chiffres">
          <div><b>${st.pages.length}</b><span>page${st.pages.length > 1 ? 's' : ''}</span></div>
          <div><b>${st.mots}</b><span>mot${st.mots > 1 ? 's' : ''}</span></div>
          <div><b>${new Set(st.pages.flatMap(p => p.stickers.map(s => s.id))).size}</b><span>stickers différents</span></div>
        </div>
        ${barreHumeurs(st)}
        ${st.top.length ? `<div class="titre-groupe">Tes stickers du mois</div>
          <div class="recap-top">${st.top.map(id => `<img src="${imgSticker(id)}" alt="${echappe(sticker(id).nom)}">`).join('')}</div>` : ''}
        <div class="titre-groupe">Tes pages</div>
        <div class="recap-pages" id="recap-pages"></div>
        <div class="actions" style="margin-top:18px">
          <button class="bouton terracotta plein" id="recap-partager" type="button">Partager mon récap</button>
        </div></div>`, el => {
      const zone = $('#recap-pages', el);
      st.pages.slice(-8).forEach(p => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-label', `Ouvrir la page du ${dateLongue(p.date)}`);
        b.appendChild(rendrePage(p, 70));
        b.addEventListener('click', () => ouvrirEditeur(p.date));
        zone.appendChild(b);
      });
      $('#recap-partager', el).addEventListener('click', () => partagerRecap(st));
    });
  }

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
        const img = await imageDePage(dernieres[i], 540, false);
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
    z.innerHTML = `<div class="carte carte-bonus">
        <div class="points-semaine" aria-hidden="true">${[0, 1, 2].map(i => `<i class="${i < n ? 'plein' : ''}"></i>`).join('')}</div>
        <p class="discret">${gagnee ? 'Enveloppe bonus de la semaine ouverte. La prochaine arrive lundi.'
          : n === 0 ? `${PAGES_POUR_BONUS} pages cette semaine, et une enveloppe bonus est à toi.`
          : `${n} page${n > 1 ? 's' : ''} cette semaine. Encore ${PAGES_POUR_BONUS - n} pour une enveloppe bonus.`}</p></div>`;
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

  /* ---------- DÉMO : PAGES D'EXEMPLE ---------- */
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
      <button class="carte carte-recap" id="moi-recap" type="button">
        <div><p class="surtitre">Ce mois-ci</p><h2 class="titre-2">Voir mon récap</h2></div>
        <span class="fleche">${FLECHE}</span>
      </button>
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
          <span>Garder mes humeurs<small>Elles colorent ton calendrier et restent sur ce téléphone. Désactiver efface celles déjà enregistrées.</small></span>
          <input type="checkbox" id="reglage-humeur" ${etat.profil.consentHumeur ? 'checked' : ''}>
        </label>
      </div>
      <div class="carte bientot">
        <div class="logo">${sceau(34)}<span>Yori<b>+</b></span><em>Bientôt</em></div>
        <p class="discret">Yori reste gratuit, enveloppe du jour comprise. Plus tard, Yori+ ajoutera de quoi aller plus loin :</p>
        <ul class="avantages">
          <li><svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z"/></svg><div><b>Une collection signée chaque mois</b><span>Dessinée par une artiste, à voir en entier avant de choisir.</span></div></li>
          <li><svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 16l4.5-4 4 3.5 2.5-2 5 4"/></svg><div><b>Tes photos dans ton journal</b><span>En polaroïd ou en sticker.</span></div></li>
          <li><svg viewBox="0 0 24 24"><path d="M7 18a4 4 0 0 1-.6-8A6 6 0 0 1 18 9.5a4.2 4.2 0 0 1-.5 8.5z"/><path d="M12 11v5M9.8 13.2L12 11l2.2 2.2"/></svg><div><b>Ton journal en sécurité</b><span>Sauvegarde et retrouvailles sur tous tes appareils.</span></div></li>
          <li><svg viewBox="0 0 24 24"><path d="M6 4h9a3 3 0 0 1 3 3v13H9a3 3 0 0 1-3-3z"/><path d="M6 17a3 3 0 0 1 3-3h9"/></svg><div><b>Ton année en livre</b><span>Tes pages imprimées, à garder.</span></div></li>
        </ul>
      </div>
      <div class="reglages">
        <button class="lien" id="voir-chances" type="button">Voir les chances de l'enveloppe</button>
        <button class="lien" id="demo-pages" type="button">Démo : ajouter des pages d'exemple</button>
        <button class="lien" id="revoir-accueil" type="button">Démo : revoir l'accueil</button>
        <button class="lien" id="reinit" type="button">Démo : tout réinitialiser</button>
      </div>`;
    const d = new Date();
    $('#moi-recap', z).addEventListener('click', () => feuilleRecap(d.getFullYear(), d.getMonth()));
    $('#voir-chances', z).addEventListener('click', montrerChances);
    $$('[data-theme-choix]', z).forEach(b => b.addEventListener('click', () => {
      themeChoisi = b.dataset.themeChoix || null;
      try { if (themeChoisi) localStorage.setItem('yori.theme', themeChoisi); else localStorage.removeItem('yori.theme'); } catch { /* rien */ }
      appliquerTheme(); rendrePlus();
    }));
    $$('[data-rappel]', z).forEach(b => b.addEventListener('click', () => { etat.profil.rappel = b.dataset.rappel || null; sauver(); rendrePlus(); }));
    $('#reglage-humeur', z).addEventListener('change', e => {
      definirConsentHumeur(e.target.checked);
      toast(e.target.checked ? 'Tes humeurs seront gardées' : 'Humeurs effacées');
    });
    $('#demo-pages', z).addEventListener('click', () => {
      const n = creerPagesExemple();
      verifierBonusSemaine();
      rendrePlus();
      toast(n ? `${n} pages d'exemple ajoutées` : 'Les pages d’exemple sont déjà là');
    });
    $('#revoir-accueil', z).addEventListener('click', () => { Object.assign(etat.profil, { onboardingFini: false, etape: null, premiereOuverte: false }); sauver(); onboarding.demarrer(); });
    $('#reinit', z).addEventListener('click', () => {
      if (!confirm('Effacer toutes les pages et la collection de cette démo ?')) return;
      etat = etatInitial(); sauver(); onboarding.demarrer();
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
    const ETAPES = ['accueil', 'age', 'pseudo', 'concept', 'intention', 'celebration', 'rappel'];
    const INTENTIONS = [
      { id: 'souvenir', nom: 'Garder un souvenir', sticker: 'porte_torii', amorce: 'Un moment que je veux garder :' },
      { id: 'confier', nom: 'Me confier', sticker: 'amour', amorce: 'Ce que j’ai envie de raconter aujourd’hui :' },
      { id: 'creer', nom: 'Créer quelque chose', sticker: 'creativite', amorce: 'Aujourd’hui, j’ai envie de créer…' },
    ];
    let tirage = null; // résultat de la première enveloppe
    const zone = () => $('#ob-contenu');

    function progression(nom) {
      const i = ETAPES.indexOf(nom);
      $('#ob-barre').style.width = i <= 0 ? '0%' : `${Math.round(i / (ETAPES.length - 1) * 100)}%`;
      $('.ob-progression').style.visibility = i <= 0 ? 'hidden' : 'visible';
    }
    function afficher(nom, html, monter) {
      progression(nom);
      etat.profil.etape = nom;
      sauver();
      zone().innerHTML = `<div class="ob-etape">${html}</div>`;
      if (ecranCourant !== 'onboarding') aller('onboarding');
      $('#ecran-onboarding').scrollTop = 0;
      if (monter) monter(zone());
    }

    const etapes = {
      accueil() {
        afficher('accueil', `
          <div class="ob-haut">
            <div class="ob-logo">${sceau(104)}</div>
            <h1 class="ob-marque">Yori</h1>
            <p class="ob-texte">Chaque jour, une enveloppe à ouvrir et une page rien qu'à toi.</p>
          </div>
          <div class="ob-bas"><button class="bouton terracotta plein" id="ob-go" type="button">Commencer</button></div>`,
        z => $('#ob-go', z).addEventListener('click', () => etapes.age()));
      },

      age() {
        const an = new Date().getFullYear();
        afficher('age', `
          <div class="ob-haut">
            <h1 class="ob-titre">Quelle est ton année de naissance ?</h1>
            <p class="ob-texte">Yori est pensé pour les 15 ans et plus.</p>
            <input class="champ" id="ob-annee" type="text" inputmode="numeric" maxlength="4" placeholder="${an - 18}" autocomplete="bday-year" aria-label="Année de naissance">
          </div>
          <div class="ob-bas"><button class="bouton terracotta plein" id="ob-suite" type="button" disabled>Continuer</button></div>`,
        z => {
          const champ = $('#ob-annee', z), suite = $('#ob-suite', z);
          const valide = () => { const v = Number(champ.value); return champ.value.length === 4 && v > an - 100 && v <= an; };
          champ.addEventListener('input', () => { champ.value = champ.value.replace(/\D/g, ''); suite.disabled = !valide(); });
          suite.disabled = !valide();
          suite.addEventListener('click', () => {
            const age = an - Number(champ.value);
            etat.profil.annee = Number(champ.value);
            etat.profil.mineure = age < 18;
            sauver();
            if (age < 15) { etat.profil.refuse = true; sauver(); etapes.tropJeune(); } else etapes.pseudo();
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
          <div class="ob-bas"><button class="lien" id="ob-demo-reset" type="button">Démo : recommencer</button></div>`,
        z => $('#ob-demo-reset', z).addEventListener('click', () => { etat = etatInitial(); sauver(); onboarding.demarrer(); }));
      },

      pseudo() {
        afficher('pseudo', `
          <div class="ob-haut">
            <h1 class="ob-titre">Comment aimerais-tu qu'on t'appelle ?</h1>
            <p class="ob-texte">Ton prénom ou un pseudo, comme tu préfères.</p>
            <input class="champ" id="ob-pseudo" type="text" maxlength="20" placeholder="Prénom ou pseudo" autocomplete="nickname" aria-label="Prénom ou pseudo" value="${echappe(etat.profil.pseudo || '')}">
          </div>
          <div class="ob-bas">
            <button class="bouton terracotta plein" id="ob-suite" type="button">Continuer</button>
            <button class="lien" id="ob-passer" type="button">Passer</button>
          </div>`,
        z => {
          const champ = $('#ob-pseudo', z);
          const suite = () => { etat.profil.pseudo = champ.value.trim(); sauver(); etapes.concept(); };
          $('#ob-suite', z).addEventListener('click', suite);
          champ.addEventListener('keydown', e => { if (e.key === 'Enter') suite(); });
          $('#ob-passer', z).addEventListener('click', () => { etat.profil.pseudo = ''; sauver(); etapes.concept(); });
        });
      },

      concept() {
        // un nuage de visuels qui tourne autour de l'enveloppe
        const ext = ['rue_de_tokyo', 'sakura', 'guerison', 'onigiri', 'cozy_bedroom', 'imagination', 'lanterne_de_rue', 'joie', 'protection'];
        const fondsNuage = ['gold', 'candy', 'water', 'midnight', 'goldenhour'];
        const anneau = (ids, r, classe, decal) => ids.map((id, i) => {
          const a = (i / ids.length) * Math.PI * 2 + decal;
          return `<div class="item" style="left:${(50 + r * Math.cos(a)).toFixed(1)}%;top:${(50 + r * Math.sin(a)).toFixed(1)}%"><img class="${classe}" src="${imgSticker(id)}" alt=""></div>`;
        }).join('');
        const fondsHTML = fondsNuage.map((id, i) => {
          const a = (i / fondsNuage.length) * Math.PI * 2 + .35;
          return `<div class="item" style="left:${(50 + 30 * Math.cos(a)).toFixed(1)}%;top:${(50 + 30 * Math.sin(a)).toFixed(1)}%"><span class="mini-fond" style="background-image:url(${imgFond(id)});--r:${(i % 2 ? 8 : -8)}deg"></span></div>`;
        }).join('');
        const nom = etat.profil.pseudo ? `${echappe(etat.profil.pseudo)}, chaque` : 'Chaque';
        afficher('concept', `
          <div class="ob-haut">
            <div class="nuage">
              <div class="anneau a">${anneau(ext, 44, 'st', 0)}</div>
              <div class="anneau b">${fondsHTML}</div>
              <div class="coeur">${dessinEnveloppe()}</div>
            </div>
            <h1 class="ob-titre">${nom} jour, une enveloppe</h1>
            <p class="ob-texte">Dedans, 3 cartes : des stickers et des fonds de page pour décorer ton journal, dessinés par des artistes. Certains sont rares, d'autres légendaires, et de nouvelles collections arrivent tout au long de l'année.</p>
            <div class="ob-raretes">
              <span class="etiquette" style="--c:var(--commun)">Commun</span>
              <span class="etiquette" style="--c:var(--rare)">Rare</span>
              <span class="etiquette legendaire">Légendaire</span>
            </div>
          </div>
          <div class="ob-bas">
            <button class="bouton terracotta plein" id="ob-ouvrir" type="button">${etat.profil.premiereOuverte ? 'Continuer' : 'Ouvrir ma première enveloppe'}</button>
            <p class="ob-note">${etat.profil.premiereOuverte ? 'Ta première enveloppe est déjà ouverte.' : 'Pour ta première, que des nouveautés, dont une carte rare.'}</p>
          </div>`,
        z => $('#ob-ouvrir', z).addEventListener('click', () => {
          // La première enveloppe ne s'ouvre qu'une fois, même après un rechargement.
          if (etat.profil.premiereOuverte) etapes.intention(etat.dernierTirage);
          else lancerOuverture({ premiere: true, onboarding: true });
        }));
      },

      intention(res) {
        if (res) tirage = res;
        afficher('intention', `
          <div class="ob-haut">
            <h1 class="ob-titre">Aujourd'hui, tu as envie de…</h1>
            <div class="ob-choix">${INTENTIONS.map(x => `
              <button class="choix" type="button" data-i="${x.id}"><img src="${imgSticker(x.sticker)}" alt=""><span>${x.nom}</span>${FLECHE}</button>`).join('')}
            </div>
          </div>`,
        z => $$('[data-i]', z).forEach(b => b.addEventListener('click', () => {
          const x = INTENTIONS.find(i => i.id === b.dataset.i);
          etat.profil.intention = x.id;
          sauver();
          const dejaCommencee = etat.pages.some(p => p.date === aujourdhui() && (p.texte.trim() || p.stickers.length));
          const stickers = tirage && !dejaCommencee ? tirage.filter(t => t.type === 'sticker').map(t => t.id) : [];
          const fondTire = tirage ? [...tirage].reverse().find(t => t.type === 'fond') : null;
          ouvrirEditeur(aujourdhui(), stickers, { onboarding: true, amorce: x.amorce, fond: fondTire && fondTire.id });
        })));
      },

      celebration() {
        const page = etat.pages.find(p => p.date === aujourdhui());
        afficher('celebration', `
          <div class="ob-haut">
            <div class="ob-fete">${PETALE}</div>
            <h1 class="ob-titre">Ta première page est dans ton journal !</h1>
            <div class="ob-calendrier" id="ob-mois" inert>${htmlMois()}</div>
            <div class="ob-couleur">
              <h2 class="titre-2">Et la couleur de ta journée ?</h2>
              ${blocConsentement()}
              <div class="humeurs">${D.humeurs.map(h => `<button type="button" class="humeur${page && page.humeur === h.id ? ' actif' : ''}" data-h="${h.id}" style="--c:${h.couleur}">${h.nom}</button>`).join('')}</div>
            </div>
          </div>
          <div class="ob-bas">
            <p class="ob-note">Ta prochaine enveloppe arrive demain.</p>
            <button class="bouton terracotta plein" id="ob-suite" type="button">Continuer</button>
          </div>`,
        z => {
          brancherConsentement(z, ok => $$('[data-h]', z).forEach(b => { b.disabled = !ok; }));
          $$('[data-h]', z).forEach(b => b.addEventListener('click', () => {
            if (!page) return;
            page.humeur = b.dataset.h;
            sauver();
            $$('[data-h]', z).forEach(x => x.classList.toggle('actif', x === b));
            $('#ob-mois', z).innerHTML = htmlMois();
            const jour = $('#ob-mois .jour.aujourdhui', z);
            if (jour) jour.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 500, easing: 'cubic-bezier(.3,1.4,.5,1)' });
          }));
          $('#ob-suite', z).addEventListener('click', () => etapes.rappel());
        });
      },

      rappel() {
        const heures = ['19:00', '20:00', '21:00', '22:00'];
        let choix = etat.profil.rappel || null;
        afficher('rappel', `
          <div class="ob-haut">
            <div class="ob-cloche"><svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg></div>
            <h1 class="ob-titre">Un petit rappel le soir ?</h1>
            <p class="ob-texte">Un message tout doux pour penser à ton enveloppe et à ta page. Tu choisis l'heure et tu peux l'arrêter quand tu veux.</p>
            <div class="ob-heures">${heures.map(h => `<button type="button" class="heure${choix === h ? ' actif' : ''}" data-t="${h}">${h.replace(':00', ' h')}</button>`).join('')}</div>
          </div>
          <div class="ob-bas">
            <button class="bouton terracotta plein" id="ob-oui" type="button" ${choix ? '' : 'disabled'}>Oui, me le rappeler</button>
            <button class="lien" id="ob-non" type="button">Plus tard</button>
          </div>`,
        z => {
          $$('[data-t]', z).forEach(b => b.addEventListener('click', () => {
            choix = b.dataset.t;
            $$('[data-t]', z).forEach(x => x.classList.toggle('actif', x === b));
            $('#ob-oui', z).disabled = false;
          }));
          $('#ob-oui', z).addEventListener('click', async () => {
            etat.profil.rappel = choix; sauver();
            try { if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); } catch { /* rien */ }
            terminer();
          });
          $('#ob-non', z).addEventListener('click', () => { etat.profil.rappel = null; sauver(); terminer(); });
        });
      },

    };

    function terminer() {
      etat.profil.onboardingFini = true;
      sauver();
      aller('accueil');
      toast(etat.profil.pseudo ? `Bienvenue ${etat.profil.pseudo} !` : 'Bienvenue sur Yori !');
      setTimeout(montrerCadeau, 1600); // si elle est arrivée par un lien cadeau
    }

    return {
      demarrer(reprendre) {
        tirage = null;
        if (etat.profil.refuse) { etapes.tropJeune(); return; }
        let e = reprendre ? etat.profil.etape : null;
        if (e === 'plus') e = 'rappel'; // ancienne étape, retirée
        if (!e || e === 'accueil' || !etapes[e]) { etat.profil.etape = null; etapes.accueil(); return; }
        if (e === 'intention') { etapes.intention(etat.dernierTirage); return; }
        etapes[e]();
      },
      apresEnveloppe(res) { etapes.intention(res); },
      apresPage() { etapes.celebration(); },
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
  if (etat.profil.onboardingFini) { aller('accueil'); setTimeout(montrerCadeau, 500); }
  else onboarding.demarrer(true);
})();
