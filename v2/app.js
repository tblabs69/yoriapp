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
  });
  function profilInitial() {
    return { onboardingFini: false, etape: null, premiereOuverte: false, refuse: false, annee: null, mineure: false, pseudo: '', intention: null, rappel: null, consentHumeur: false };
  }
  let etat;
  try { etat = Object.assign(etatInitial(), JSON.parse(localStorage.getItem(STOCKAGE)) || {}); }
  catch { etat = etatInitial(); }
  etat.profil = Object.assign(profilInitial(), etat.profil || {});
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
  function appliquerTirage(res) {
    res.forEach(t => {
      const cle = t.type === 'sticker' ? 'stickers' : 'fonds';
      etat[cle][t.id] = (etat[cle][t.id] || 0) + 1;
      etat.petales += t.petales;
    });
    etat.derniereEnveloppe = aujourdhui();
    etat.dernierTirage = res;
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
    appliquerTirage(res); // acquis même si on ferme en cours de route
    res.forEach(t => { const i = new Image(); i.src = t.type === 'fond' ? imgFond(t.id) : imgSticker(t.id); });
    ouverture = { res, index: 0, phase: 'enveloppe', onboarding: !!options.onboarding };
    $('#ouverture-fermer').hidden = !!options.onboarding;

    const ecran = $('#ecran-ouverture');
    ecran.classList.remove('halo');
    $('#ouverture-scene').innerHTML = `<div class="rayons" id="rayons"></div>${dessinEnveloppe()}`;
    $('#ouverture-plateau').innerHTML = res.map(() => '<div class="emplacement"></div>').join('');
    $('#ouverture-bas').innerHTML = `<button class="lien" id="btn-chances-ouv" type="button">Voir les chances</button>`;
    $('#btn-chances-ouv').addEventListener('click', montrerChances);
    consigne('Touche l’enveloppe', options.premiere ? `${D.cartesParEnveloppe} cartes, dont une rare offerte` : `${D.cartesParEnveloppe} cartes à l'intérieur`);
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
      ${petales ? `<div class="petales-gagnes">${PETALE} +${petales} pétales avec tes doublons</div>` : ''}`;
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
    aller(versJournal ? 'journal' : 'accueil');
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
    const vide = !edition.page.texte.trim() && !edition.page.stickers.length && !edition.page.humeur;
    quitterEditeur(!vide);
    if (!vide) toast('Page rangée dans ton journal');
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
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'item';
      item.appendChild(rendrePage(p, largeur));
      const q = document.createElement('div');
      q.className = 'quand';
      q.textContent = p.date === aujourdhui() ? 'Aujourd’hui' : dateCourte(p.date);
      item.appendChild(q);
      item.addEventListener('click', () => ouvrirEditeur(p.date));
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
          <div class="serie-entete"><div><h2 class="titre-2">${c.nom}</h2><p class="discret">${c.sousTitre}</p></div><span class="serie-compte">${eus} / ${items.length}</span></div>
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
          ${n ? `<button class="bouton terracotta plein" id="d-utiliser" type="button">${type === 'fond' ? 'Mettre en fond de ma page' : 'Coller dans ma page'}</button>`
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
      });
    });
  }

  /* ---------- YORI+ ---------- */
  let formule = 'an';
  // opts.conteneur : où afficher (écran Yori+ par défaut) ; opts.fin : appelé à la sortie (onboarding)
  function rendrePlus(opts = {}) {
    const coll = D.collections.find(c => c.id === 'emotions');
    const items = D.stickers.filter(s => s.collection === coll.id);
    const z = opts.conteneur || $('#plus-contenu');
    const enOnboarding = !!opts.fin;
    z.innerHTML = `
      ${enOnboarding ? '<div class="plus-fermer"><button class="lien" id="plus-plus-tard" type="button">Plus tard</button></div>' : ''}
      <div class="plus-hero">
        <div class="logo">${sceau(46)}<span>Yori<b>+</b></span></div>
        <p>Tu sais exactement ce que tu reçois, sans hasard.</p>
      </div>
      <div class="promesse">
        <svg viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>
        <span>L'enveloppe du jour reste offerte à tout le monde, avec les mêmes chances pour chacun.</span>
      </div>
      <div class="carte pack">
        <p class="surtitre">Collection du mois</p>
        <h2 class="titre-2">${coll.nom}, en entier</h2>
        <p class="discret">Les ${items.length} stickers, légendaires compris. Tu vois tout avant de t'abonner.</p>
        <div class="apercu">${items.map(s => `<img src="${imgSticker(s.id)}" alt="" loading="lazy">`).join('')}</div>
      </div>
      <div class="carte">
        <ul class="avantages">
          <li><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 15l4-3 4 3 3-2 5 4"/></svg><div><b>Les fonds qui vont avec</b><span>4 papiers assortis à la collection du mois.</span></div></li>
          <li><svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 19h14"/></svg><div><b>Tes pages en HD</b><span>Pour les imprimer ou les mettre en fond d'écran.</span></div></li>
        </ul>
      </div>
      ${etat.plus ? `
        <div class="carte" style="text-align:center">
          <h2 class="titre-2">Tu es Yori+</h2>
          <p class="discret">La collection ${coll.nom} est dans ta collection.</p>
          <button class="lien" id="plus-stop" type="button" style="margin-top:8px">Démo : arrêter Yori+</button>
        </div>` : `
        <div class="tarifs">
          <button type="button" class="tarif${formule === 'mois' ? ' actif' : ''}" data-f="mois"><span class="discret">Mensuel</span><div class="prix">3,99 €</div><span class="discret">par mois</span></button>
          <button type="button" class="tarif${formule === 'an' ? ' actif' : ''}" data-f="an"><span class="bulle">−37 %</span><span class="discret">Annuel</span><div class="prix">29,99 €</div><span class="discret">soit 2,50 €/mois</span></button>
        </div>
        <button class="bouton terracotta plein" id="plus-go" type="button">Essayer 7 jours gratuitement</button>
        <p class="conditions">7 jours offerts, puis ${formule === 'an' ? '29,99 € par an' : '3,99 € par mois'}, renouvelé automatiquement. Sans engagement : tu peux résilier à tout moment dans les réglages de ton téléphone, jusqu'à 24 h avant la fin de l'essai.</p>
        <p class="note-demo">Prototype : aucun paiement, l'activation est simulée.</p>`}
      ${enOnboarding ? '<div class="reglages"><button class="lien" id="plus-plus-tard-2" type="button">Continuer sans Yori+</button></div>' : `
      <div class="carte reglages-carte">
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
      <div class="reglages">
        <button class="lien" id="voir-chances" type="button">Voir les chances de l'enveloppe</button>
        <button class="lien" id="revoir-accueil" type="button">Démo : revoir l'accueil</button>
        <button class="lien" id="reinit" type="button">Démo : tout réinitialiser</button>
      </div>`}`;
    $$('.tarif', z).forEach(b => b.addEventListener('click', () => { formule = b.dataset.f; rendrePlus(opts); }));
    const go = $('#plus-go', z);
    if (go) go.addEventListener('click', () => {
      etat.plus = true;
      items.forEach(s => { etat.stickers[s.id] = etat.stickers[s.id] || 1; });
      sauver();
      if (enOnboarding) { opts.fin(); toast(`Collection ${coll.nom} débloquée`); return; }
      rendrePlus(opts);
      toast(`Collection ${coll.nom} débloquée`);
    });
    const stop = $('#plus-stop', z);
    if (stop) stop.addEventListener('click', () => { etat.plus = false; sauver(); rendrePlus(opts); });
    if (enOnboarding) {
      $('#plus-plus-tard', z).addEventListener('click', opts.fin);
      $('#plus-plus-tard-2', z).addEventListener('click', opts.fin);
      return;
    }
    $('#voir-chances', z).addEventListener('click', montrerChances);
    $$('[data-theme-choix]', z).forEach(b => b.addEventListener('click', () => {
      themeChoisi = b.dataset.themeChoix || null;
      try { if (themeChoisi) localStorage.setItem('yori.theme', themeChoisi); else localStorage.removeItem('yori.theme'); } catch { /* rien */ }
      appliquerTheme(); rendrePlus(opts);
    }));
    $$('[data-rappel]', z).forEach(b => b.addEventListener('click', () => { etat.profil.rappel = b.dataset.rappel || null; sauver(); rendrePlus(opts); }));
    $('#reglage-humeur', z).addEventListener('change', e => {
      definirConsentHumeur(e.target.checked);
      toast(e.target.checked ? 'Tes humeurs seront gardées' : 'Humeurs effacées');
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
    const ETAPES = ['accueil', 'age', 'pseudo', 'concept', 'intention', 'celebration', 'rappel', 'plus'];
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
            etapes.plus();
          });
          $('#ob-non', z).addEventListener('click', () => { etat.profil.rappel = null; sauver(); etapes.plus(); });
        });
      },

      plus() {
        afficher('plus', '<div class="ob-plus" id="ob-plus"></div>', z => rendrePlus({ conteneur: $('#ob-plus', z), fin: terminer }));
      },
    };

    function terminer() {
      etat.profil.onboardingFini = true;
      sauver();
      aller('accueil');
      toast(etat.profil.pseudo ? `Bienvenue ${etat.profil.pseudo} !` : 'Bienvenue sur Yori !');
    }

    return {
      demarrer(reprendre) {
        tirage = null;
        if (etat.profil.refuse) { etapes.tropJeune(); return; }
        const e = reprendre ? etat.profil.etape : null;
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
  if (etat.profil.onboardingFini) aller('accueil');
  else onboarding.demarrer(true);
})();
