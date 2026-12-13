// Yori · la sauvegarde du journal.
//
// Le journal vit d'abord sur le téléphone. Ce fichier en garde une copie sur le serveur et la
// rapproche de ce qui se trouve sur un autre appareil, sans jamais rien perdre :
//  - chaque page, chaque lettre et l'état de la collection sont des « éléments » qui ont chacun
//    leur numéro de version sur le serveur ;
//  - on n'envoie un élément que si le serveur a encore la version que l'on connaît ;
//  - si une page a changé des deux côtés, on garde les deux : celle du téléphone reste en place,
//    celle du serveur est « mise de côté » et l'utilisatrice est prévenue.
// Ce qui revient du serveur est d'abord remis en forme (formats.js), comme n'importe quelle donnée venue d'ailleurs.
// Le même fichier sert dans l'app et dans les tests (Node) ; formats.js doit être chargé avant.
(function (racine) {
  'use strict';
  const F = racine.YoriFormats;

  const ACCORD = 'sauvegarde-v1'; // version du texte accepté en créant la sauvegarde

  /* ---------- OUTILS ---------- */
  // Une écriture stable d'un objet (clés triées), pour pouvoir comparer deux contenus.
  const canon = v => {
    if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  };
  const empreinte = v => {
    const s = canon(v);
    let a = 0xdeadbeef ^ s.length, b = 0x41c6ce57 ^ s.length;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (b >>> 0).toString(36) + (a >>> 0).toString(36) + s.length.toString(36);
  };
  const copie = v => JSON.parse(JSON.stringify(v));
  const cleDe = (genre, cle) => genre + '|' + cle;
  const pageVide = p => !String(p.texte || '').trim() && !(p.stickers || []).length && !p.humeur;

  /* ---------- CE QUI PART SUR LE SERVEUR ---------- */
  // Une page, telle qu'on l'envoie. Sans accord séparé, l'humeur ne quitte pas le téléphone.
  function pagePourServeur(p, humeurs) {
    const c = copie(p);
    if (!humeurs) c.humeur = null;
    return c;
  }
  // Ce que l'on garde du profil : de quoi retrouver son journal ailleurs, rien de plus
  // (ni année de naissance, ni accord local, ni provenance).
  const PROFIL_GARDE = ['pseudo', 'intention', 'rappel', 'rappelPropose', 'lettreProposee', 'onboardingFini', 'premiereOuverte', 'sansSouvenirs', 'sansCartes'];
  const ETAT_GARDE = ['stickers', 'fonds', 'petales', 'derniereEnveloppe', 'dernierTirage', 'bonus', 'collectionsFinies', 'cadeauxRecus', 'inspirations', 'carteDuJour', 'persos', 'decouvertes', 'carnet', 'projet', 'ateliers', 'rituels'];
  function etatPourServeur(etat) {
    const c = {};
    ETAT_GARDE.forEach(k => { if (etat[k] !== undefined) c[k] = copie(etat[k]); });
    c.profil = {};
    PROFIL_GARDE.forEach(k => { if (etat.profil && etat.profil[k] !== undefined) c.profil[k] = etat.profil[k]; });
    return c;
  }
  // Tout le journal du téléphone, découpé en éléments : Map « genre|cle » -> { genre, cle, contenu, h }.
  function elementsDe(etat, humeurs) {
    const m = new Map();
    const ajouter = (genre, cle, contenu) => m.set(cleDe(genre, cle), { genre, cle: String(cle), contenu, h: empreinte(contenu) });
    (etat.pages || []).forEach(p => { const c = pagePourServeur(p, humeurs); if (!pageVide(c)) ajouter('page', p.date, c); });
    (etat.lettres || []).forEach(l => ajouter('lettre', l.id, copie(l)));
    (etat.copies || []).forEach(x => ajouter('copie', x.cle, { de: x.de, ref: x.ref, le: x.le, contenu: copie(x.contenu) }));
    ajouter('etat', 'etat', etatPourServeur(etat));
    return m;
  }
  // Les photos et stickers faits maison auxquels le journal fait référence.
  function photosDe(etat) {
    const s = new Set();
    const dePage = p => (p.stickers || []).forEach(x => { if (/^(photo|perso):/.test(x.id)) s.add(x.id.slice(6)); });
    (etat.pages || []).forEach(dePage);
    (etat.copies || []).forEach(x => { if (x.de === 'page' && x.contenu) dePage(x.contenu); });
    (etat.persos || []).forEach(x => s.add(x.cle));
    return s;
  }

  /* ---------- RAPPROCHER DEUX ÉTATS DE COLLECTION ---------- */
  // Quand la collection a changé des deux côtés, on ne retire rien : on garde le plus de chaque chose.
  function fusionnerEtat(ici, la) {
    const r = copie(ici);
    const maxParCle = (a = {}, b = {}) => { const o = { ...a }; Object.keys(b).forEach(k => { o[k] = Math.max(o[k] || 0, b[k] || 0); }); return o; };
    const union = (a = [], b = []) => [...new Set([...a, ...b])];
    r.stickers = maxParCle(ici.stickers, la.stickers);
    r.fonds = maxParCle(ici.fonds, la.fonds);
    r.inspirations = maxParCle(ici.inspirations, la.inspirations);
    r.petales = Math.max(ici.petales || 0, la.petales || 0);
    r.collectionsFinies = union(ici.collectionsFinies, la.collectionsFinies);
    r.cadeauxRecus = union(ici.cadeauxRecus, la.cadeauxRecus);
    const persos = new Map();
    [...(la.persos || []), ...(ici.persos || [])].forEach(x => persos.set(x.cle, x));
    r.persos = [...persos.values()];
    r.decouvertes = { ...(la.decouvertes || {}) };
    Object.entries(ici.decouvertes || {}).forEach(([k, d]) => { if (!r.decouvertes[k] || d < r.decouvertes[k]) r.decouvertes[k] = d; });
    // L'enveloppe du jour : celle ouverte le plus récemment fait foi.
    const plusRecent = (la.derniereEnveloppe || '') > (ici.derniereEnveloppe || '') ? la : ici;
    r.derniereEnveloppe = plusRecent.derniereEnveloppe || null;
    r.dernierTirage = copie(plusRecent.dernierTirage || []);
    const bi = ici.bonus || {}, bl = la.bonus || {};
    r.bonus = (bl.semaine || '') > (bi.semaine || '') ? copie(bl) : (bl.semaine || '') === (bi.semaine || '') ? { ...bi, dispo: Math.max(bi.dispo || 0, bl.dispo || 0) } : copie(bi);
    r.carteDuJour = ((la.carteDuJour || {}).date || '') > ((ici.carteDuJour || {}).date || '') ? copie(la.carteDuJour) : copie(ici.carteDuJour || null);
    // Le carnet : son nom et sa couverture d'ici s'il en a, sinon ceux de la sauvegarde ; les couvertures gagnées s'ajoutent.
    if (ici.carnet || la.carnet) {
      const ci = ici.carnet || {}, cl = la.carnet || {}, choisi = ci.nom || (ci.couv && ci.couv !== 'terracotta') ? ci : cl;
      r.carnet = { nom: choisi.nom || '', couv: choisi.couv || 'terracotta', gagnees: union(ci.gagnees, cl.gagnees) };
    }
    if (ici.projet || la.projet) {
      const pi = ici.projet || {}, pl = la.projet || {};
      r.projet = { etapes: { ...(pl.etapes || {}), ...(pi.etapes || {}) }, recompense: !!(pi.recompense || pl.recompense), ferme: !!(pi.ferme || pl.ferme) };
    }
    if (ici.ateliers || la.ateliers) r.ateliers = maxParCle(ici.ateliers, la.ateliers);
    if (ici.rituels || la.rituels) {
      r.rituels = { ...(la.rituels || {}) };
      Object.entries(ici.rituels || {}).forEach(([k, v]) => { if (k !== 'carteMois' && String(v) >= String(r.rituels[k] || '')) { r.rituels[k] = v; if (k === 'mois') r.rituels.carteMois = ici.rituels.carteMois; } });
    }
    r.profil = { ...(la.profil || {}) };
    Object.entries(ici.profil || {}).forEach(([k, v]) => { if (v !== null && v !== '' && v !== false && v !== undefined) r.profil[k] = v; });
    return r;
  }

  /* ---------- CE QUI REVIENT DU SERVEUR ---------- */
  // Applique au journal du téléphone ce que la sauvegarde a décidé. Chaque changement dit quel contenu
  // il s'attendait à trouver ici (« attendu ») : si le journal a bougé entre-temps, ou si l'élément
  // est en cours d'écriture (« occupes »), on n'y touche pas et il sera revu à la passe suivante.
  function appliquerAuJournal(etat, changements, { humeurs = false, occupes = new Set(), maintenant = () => Date.now() } = {}) {
    const refuses = [];
    let copies = 0;
    const locaux = elementsDe(etat, humeurs);
    etat.copies = etat.copies || [];
    const mettreDeCote = (de, ref, contenu) => {
      const h = empreinte(contenu);
      if (etat.copies.some(x => x.de === de && x.ref === ref && empreinte(x.contenu) === h)) return;
      const t = maintenant();
      etat.copies.push({ cle: `${ref}.${t.toString(36)}${Math.random().toString(36).slice(2, 5)}`, de, ref: String(ref), le: new Date(t).toISOString().slice(0, 10), contenu: copie(contenu) });
      copies++;
    };
    for (const change of changements) {
      const c = change.contenu ? { ...change, contenu: F.element(change.genre, change.cle, change.contenu) } : change;
      if (change.contenu && !c.contenu) { refuses.push(c.k); continue; }
      const L = locaux.get(c.k) || null;
      if (occupes.has(c.k) || (L ? L.h : null) !== (c.attendu || null)) { refuses.push(c.k); continue; }
      if (c.action === 'mettre-de-cote') { mettreDeCote(c.genre, c.cle, c.contenu); continue; }
      if (c.genre === 'page') {
        const i = etat.pages.findIndex(p => p.date === c.cle);
        const ici = i >= 0 ? etat.pages[i] : null;
        if (c.action === 'supprimer') {
          if (!ici) continue;
          // Une humeur restée sur ce téléphone (jamais envoyée) ne disparaît pas avec la page.
          if (!humeurs && ici.humeur) { ici.texte = ''; ici.stickers = []; } else etat.pages.splice(i, 1);
        } else {
          const p = copie(c.contenu);
          if (!humeurs) p.humeur = ici ? ici.humeur || null : null;
          if (ici) etat.pages[i] = p; else etat.pages.push(p);
        }
      } else if (c.genre === 'lettre') {
        const i = (etat.lettres = etat.lettres || []).findIndex(l => String(l.id) === c.cle);
        if (c.action === 'supprimer') { if (i >= 0) etat.lettres.splice(i, 1); }
        else if (i >= 0) etat.lettres[i] = copie(c.contenu); else etat.lettres.push(copie(c.contenu));
      } else if (c.genre === 'copie') {
        const i = etat.copies.findIndex(x => x.cle === c.cle);
        if (c.action === 'supprimer') { if (i >= 0) etat.copies.splice(i, 1); }
        else {
          const x = { cle: c.cle, de: c.contenu.de, ref: c.contenu.ref, le: c.contenu.le, contenu: copie(c.contenu.contenu) };
          if (i >= 0) etat.copies[i] = x; else etat.copies.push(x);
        }
      } else if (c.genre === 'etat' && c.action === 'recevoir') {
        ETAT_GARDE.forEach(k => { if (c.contenu[k] !== undefined) etat[k] = copie(c.contenu[k]); });
        etat.profil = etat.profil || {};
        PROFIL_GARDE.forEach(k => { if (c.contenu.profil && c.contenu.profil[k] !== undefined) etat.profil[k] = c.contenu.profil[k]; });
      }
    }
    return { refuses, copies };
  }

  // Un journal entier qui arrive d'ailleurs (l'ancienne adresse de Yori) : ce qui manque ici s'ajoute, la collection
  // se réunit, et une page écrite des deux côtés est gardée en deux versions. Renvoie ce qu'il faut appliquer.
  function changementsPourReunir(etat, recu) {
    const ici = elementsDe(etat, true), changements = [];
    const dejaLa = new Set((etat.copies || []).map(x => `${x.de}|${x.ref}|${empreinte(x.contenu)}`));
    for (const [k, R] of elementsDe(recu, true)) {
      const L = ici.get(k) || null, c = { k, genre: R.genre, cle: R.cle, contenu: R.contenu, attendu: L ? L.h : null };
      if (L && L.h === R.h) continue;
      if (R.genre === 'etat') changements.push({ ...c, action: 'recevoir', contenu: fusionnerEtat(L.contenu, R.contenu) });
      else if (!L) changements.push({ ...c, action: 'recevoir' });
      else if (R.genre !== 'copie' && !dejaLa.has(`${R.genre}|${R.cle}|${R.h}`)) changements.push({ ...c, action: 'mettre-de-cote' });
    }
    return changements;
  }

  /* ---------- LE MOTEUR ---------- */
  // dep : { serveur, lireEtat(), appliquer(changements, { humeurs }) -> { refuses, copies }, lireMeta(), ecrireMeta(m),
  //         lirePhoto(cle) -> Blob|null, ecrirePhoto(cle, blob), aPhoto(cle) -> bool, maintenant() }
  function creer(dep) {
    const maintenant = dep.maintenant || (() => Date.now());
    const metaVide = id => ({ compte: id, humeurs: false, elements: {}, photos: {}, refus: {}, dernier: 0, menage: 0 });
    function meta() {
      const s = dep.serveur.session;
      let m = null;
      try { m = dep.lireMeta(); } catch { m = null; }
      if (!s) return m;
      if (!m || m.compte !== s.id) m = metaVide(s.id);
      m.elements = m.elements || {}; m.photos = m.photos || {}; m.refus = m.refus || {};
      return m;
    }

    // Une passe : regarde ce qui a changé de chaque côté et fait le nécessaire.
    // Renvoie { recus, envoyes, misDeCote: [...], reste } ; « reste » > 0 demande une nouvelle passe.
    async function passe(bilan) {
      const m = meta();
      const humeurs = !!m.humeurs;
      const index = new Map((await dep.serveur.lireIndex()).filter(l => F.cleValide(l.genre, l.cle)).map(l => [cleDe(l.genre, l.cle), l]));
      const etat = dep.lireEtat();
      const locaux = elementsDe(etat, humeurs);
      const cles = new Set([...locaux.keys(), ...index.keys(), ...Object.keys(m.elements)]);

      const aLire = [];        // éléments dont il faut le contenu du serveur
      const decisions = [];    // { k, genre, cle, L, M, S, quoi }
      for (const k of cles) {
        const [genre, ...reste] = k.split('|');
        const cle = reste.join('|');
        const L = locaux.get(k) || null, M = m.elements[k] || null, S = index.get(k) || null;
        const iciChange = M ? (M.s ? !!L : (!L || L.h !== M.h)) : !!L;
        const laChange = S ? (!M || S.version !== M.v) : !!M;
        if (!iciChange && !laChange) continue;
        const d = { k, genre, cle, L, M, S };
        if (!S) {
          // Le serveur n'a pas (ou plus) cet élément : on ne supprime jamais rien ici pour autant.
          if (L) d.quoi = 'envoyer-neuf'; else { delete m.elements[k]; continue; }
        } else if (iciChange && !laChange) {
          d.quoi = L ? 'envoyer' : 'envoyer-suppression';
        } else if (S.supprime) {
          // Supprimé ailleurs. Si on y a touché ici entre-temps, ce qui est ici l'emporte.
          d.quoi = !L ? 'noter-supprime' : iciChange && M ? 'envoyer' : iciChange ? 'envoyer' : 'supprimer-ici';
        } else {
          d.quoi = 'comparer'; aLire.push(d);
        }
        decisions.push(d);
      }

      // Contenus à aller chercher, genre par genre.
      const parGenre = {};
      aLire.forEach(d => { (parGenre[d.genre] = parGenre[d.genre] || []).push(d.cle); });
      const contenus = new Map();
      for (const [genre, liste] of Object.entries(parGenre)) {
        (await dep.serveur.lireContenus(genre, liste)).forEach(l => contenus.set(cleDe(l.genre, l.cle), l));
      }

      const changements = [];  // à appliquer au journal du téléphone
      const aEnvoyer = [];     // { genre, cle, version, contenu | supprime, h, k }
      for (const d of decisions) {
        const { k, genre, cle, L, M, S } = d;
        if (d.quoi === 'envoyer-neuf') aEnvoyer.push({ k, genre, cle, version: 0, contenu: L.contenu, h: L.h });
        else if (d.quoi === 'envoyer') aEnvoyer.push({ k, genre, cle, version: S.version, contenu: L.contenu, h: L.h });
        else if (d.quoi === 'envoyer-suppression') aEnvoyer.push({ k, genre, cle, version: S.version, supprime: true });
        else if (d.quoi === 'noter-supprime') m.elements[k] = { v: S.version, s: 1 };
        else if (d.quoi === 'supprimer-ici') changements.push({ k, genre, cle, action: 'supprimer', attendu: L.h, version: S.version });
        else if (d.quoi === 'comparer') {
          const R = contenus.get(k);
          if (!R || R.supprime || !R.contenu) continue; // a changé entre-temps : la prochaine passe s'en occupe
          const contenu = F.element(genre, cle, R.contenu);
          if (!contenu) { if (L) aEnvoyer.push({ k, genre, cle, version: R.version, contenu: L.contenu, h: L.h }); continue; } // illisible : ce qui est ici l'emporte
          // « hR » est l'empreinte de ce que le serveur a vraiment : si on a dû le remettre en forme,
          // la passe suivante verra une différence et lui renverra la version propre.
          const hR = empreinte(R.contenu), hC = empreinte(contenu);
          if (hC !== hR) bilan.reste++;
          const iciChange = M ? (M.s ? !!L : (!L || L.h !== M.h)) : !!L;
          if (L && L.h === hC) { m.elements[k] = { v: R.version, h: hR }; continue; }               // identiques
          if (!iciChange || !L) {                                                                    // seul le serveur a changé (ou effacé ici, modifié là-bas)
            changements.push({ k, genre, cle, action: 'recevoir', contenu, attendu: L ? L.h : null, version: R.version, h: hR });
          } else if (genre === 'etat') {                                                             // collection changée des deux côtés : on réunit
            const fusion = fusionnerEtat(L.contenu, contenu);
            changements.push({ k, genre, cle, action: 'recevoir', contenu: fusion, attendu: L.h, version: R.version, h: null, fusion: true });
            aEnvoyer.push({ k, genre, cle, version: R.version, contenu: null, h: null, apresChangement: true, relire: true });
          } else if (genre === 'copie') {
            changements.push({ k, genre, cle, action: 'recevoir', contenu, attendu: L.h, version: R.version, h: hR });
          } else {                                                                                   // page ou lettre changée des deux côtés : on garde les deux
            changements.push({ k, genre, cle, action: 'mettre-de-cote', contenu, attendu: L.h, version: R.version });
            aEnvoyer.push({ k, genre, cle, version: R.version, contenu: L.contenu, h: L.h, apresChangement: true });
          }
        }
      }

      // 1. On applique d'abord ce qui vient du serveur (l'app refuse ce qui a bougé entre-temps).
      let refuses = new Set();
      if (changements.length) {
        const res = dep.appliquer(changements, { humeurs }) || {};
        refuses = new Set(res.refuses || []);
        changements.forEach(c => {
          if (refuses.has(c.k)) return;
          if (c.action === 'recevoir' && !c.fusion) { m.elements[c.k] = { v: c.version, h: c.h }; bilan.recus++; }
          if (c.action === 'supprimer') { m.elements[c.k] = { v: c.version, s: 1 }; bilan.recus++; }
          if (c.action === 'mettre-de-cote') bilan.misDeCote.push({ genre: c.genre, cle: c.cle });
        });
        if ((res.copies || 0) > 0) bilan.reste++; // les versions mises de côté partent à la passe suivante
        dep.ecrireMeta(m);
      }

      // 2. Les photos partent avant les pages qui les montrent. Une photo refusée par le serveur
      //    (trop lourde, quota atteint) n'empêche pas de sauvegarder les pages : on réessaiera demain.
      const aMonter = [...photosDe(dep.lireEtat())].filter(c => !m.photos[c] && !(m.refus[c] && maintenant() - m.refus[c] < 24 * 3600 * 1000));
      for (const c of aMonter) {
        const blob = await dep.lirePhoto(c);
        if (!blob) continue; // pas (encore) sur ce téléphone
        try { await dep.serveur.envoyerPhoto(c, blob); m.photos[c] = 1; delete m.refus[c]; bilan.photosEnvoyees++; }
        catch (e) { if (e.genre !== 'refus') { dep.ecrireMeta(m); throw e; } m.refus[c] = maintenant(); bilan.photosRefusees++; }
      }
      if (aMonter.length) dep.ecrireMeta(m);

      // 3. Puis les éléments. Le serveur refuse ceux dont il a une version que l'on ne connaît pas.
      const lot = aEnvoyer.filter(e => !(e.apresChangement && refuses.has(e.k)));
      if (lot.some(e => e.relire)) {
        const frais = elementsDe(dep.lireEtat(), humeurs);
        lot.forEach(e => { if (e.relire) { const f = frais.get(e.k); e.contenu = f.contenu; e.h = f.h; } });
      }
      if (lot.length) {
        const reponses = await dep.serveur.pousser(lot.map(e => e.supprime
          ? { genre: e.genre, cle: e.cle, version: e.version, supprime: true }
          : { genre: e.genre, cle: e.cle, version: e.version, contenu: e.contenu }));
        reponses.forEach((r, i) => {
          const e = lot[i];
          if (r.ok) { m.elements[e.k] = e.supprime ? { v: r.version, s: 1 } : { v: r.version, h: e.h }; bilan.envoyes++; }
          else bilan.reste++; // quelqu'un est passé avant : on rapprochera à la passe suivante
        });
        dep.ecrireMeta(m);
      }
      bilan.reste += refuses.size;
    }

    // Les photos que les pages montrent mais que ce téléphone n'a pas encore.
    async function recevoirPhotos(bilan) {
      const m = meta();
      for (const c of photosDe(dep.lireEtat())) {
        if (await dep.aPhoto(c)) { continue; }
        const blob = await dep.serveur.telechargerPhoto(c);
        if (!blob) continue;
        await dep.ecrirePhoto(c, blob);
        m.photos[c] = 1;
        bilan.photosRecues++;
      }
      dep.ecrireMeta(m);
    }

    // Une fois par jour au plus, quand tout est à jour : on retire du serveur les photos que plus
    // aucune page ne montre. Seulement celles déposées depuis plus d'un jour, pour ne jamais
    // retirer la photo qu'un autre téléphone vient d'envoyer avec une page pas encore arrivée.
    async function menage(bilan) {
      const m = meta();
      if (maintenant() - (m.menage || 0) < 20 * 3600 * 1000) return;
      const utiles = photosDe(dep.lireEtat());
      const sur = await dep.serveur.listerPhotos();
      const perdues = sur.filter(p => !utiles.has(p.cle) && p.creeLe && maintenant() - p.creeLe > 24 * 3600 * 1000).map(p => p.cle);
      if (perdues.length) { await dep.serveur.effacerPhotos(perdues); perdues.forEach(c => { delete m.photos[c]; }); bilan.photosRetirees = perdues.length; }
      m.menage = maintenant();
      dep.ecrireMeta(m);
    }

    let enCours = null, redemander = false;
    const ecouteurs = new Set();
    let situation = { etat: dep.serveur.session ? 'attente' : 'sans-compte', dernier: 0 };
    const dire = s => { situation = { ...situation, ...s }; ecouteurs.forEach(f => { try { f(situation); } catch { /* rien */ } }); };

    async function synchroniser() {
      if (!dep.serveur.session) { dire({ etat: 'sans-compte' }); return null; }
      if (!acceptee()) { dire({ etat: 'a-confirmer' }); return null; }
      if (enCours) { redemander = true; return enCours; }
      enCours = (async () => {
        const bilan = { recus: 0, envoyes: 0, misDeCote: [], photosEnvoyees: 0, photosRecues: 0, photosRefusees: 0, photosRetirees: 0, reste: 0, passes: 0 };
        dire({ etat: 'en-cours' });
        try {
          const attente = meta().aOuvrir;
          if (attente) await ouvrir(attente);
          // Les accords font foi côté serveur : retirés sur un autre téléphone, ils le sont ici aussi.
          const compte = await dep.serveur.lireCompte();
          if (!compte) { const e = new Error('compte introuvable'); e.genre = 'session'; throw e; }
          const m0 = meta();
          if (m0.humeurs !== !!compte.accord_humeurs) { m0.humeurs = !!compte.accord_humeurs; dep.ecrireMeta(m0); }
          do {
            bilan.reste = 0; bilan.passes++;
            await passe(bilan);
          } while (bilan.reste > 0 && bilan.passes < 5);
          await recevoirPhotos(bilan);
          if (!bilan.reste) await menage(bilan);
          const m = meta(); m.dernier = maintenant(); dep.ecrireMeta(m);
          dire({ etat: bilan.reste ? 'attente' : 'a-jour', dernier: m.dernier, erreur: null });
          return bilan;
        } catch (e) {
          dire({ etat: e.genre === 'reseau' ? 'hors-ligne' : e.genre === 'session' ? 'sans-compte' : 'erreur', erreur: e });
          bilan.erreur = e;
          return bilan;
        }
      })().finally(() => { enCours = null; if (redemander) { redemander = false; synchroniser(); } });
      return enCours;
    }

    // Rien ne part tant que ce téléphone n'a pas été rattaché à ce compte-là : se connecter ne suffit pas.
    // « accepter » le fait, une fois qu'on sait à qui est le journal déjà présent (voir apresConnexion dans app.js).
    function acceptee() {
      const s = dep.serveur.session;
      let m = null;
      try { m = dep.lireMeta(); } catch { m = null; }
      return !!(s && m && m.compte === s.id);
    }
    // Si le réseau coupe avant que le compte soit prêt, « aOuvrir » garde l'accord pour la passe suivante.
    function accepter({ humeurs = false } = {}) {
      if (!dep.serveur.session) return;
      const m = meta(); m.aOuvrir = { humeurs: !!humeurs }; dep.ecrireMeta(m);
    }
    // Ce n'était pas le bon journal : on se déconnecte, sans rien changer à ce qui est ici.
    async function renoncer() {
      await dep.serveur.deconnecter();
      dire({ etat: 'sans-compte' });
    }

    // À la connexion : on retrouve les accords déjà donnés, ou on enregistre ceux d'aujourd'hui.
    // « humeurs » vaut vrai seulement si la case vient d'être cochée : on ne retire jamais un accord ici,
    // et on n'en invente jamais un.
    async function ouvrir({ humeurs = false } = {}) {
      const compte = await dep.serveur.lireCompte();
      const accordHumeurs = !!((compte && compte.accord_humeurs) || humeurs);
      if (!compte || compte.accord_humeurs !== accordHumeurs || compte.accord_sauvegarde !== ACCORD) {
        await dep.serveur.ecrireCompte({ accord: ACCORD, humeurs: accordHumeurs });
      }
      const m = meta();
      m.humeurs = accordHumeurs;
      delete m.aOuvrir;
      dep.ecrireMeta(m);
      return { dejaUnCompte: !!compte, humeurs: accordHumeurs };
    }
    async function reglerHumeurs(ok) {
      await dep.serveur.ecrireCompte({ accord: ACCORD, humeurs: !!ok });
      const m = meta(); m.humeurs = !!ok; dep.ecrireMeta(m);
      return synchroniser();
    }
    // Se déconnecter : le journal reste sur le téléphone, on oublie seulement ce que l'on savait du serveur.
    async function fermer() {
      await dep.serveur.deconnecter();
      try { dep.ecrireMeta(null); } catch { /* rien */ }
      dire({ etat: 'sans-compte', dernier: 0 });
    }

    return {
      synchroniser, ouvrir, accepter, renoncer, reglerHumeurs, fermer,
      get acceptee() { return acceptee(); },
      get situation() { return situation; },
      get humeurs() { const m = meta(); return !!(m && m.humeurs); },
      get dernier() { const m = meta(); return m ? m.dernier || 0 : 0; },
      ecouter(f) { ecouteurs.add(f); return () => ecouteurs.delete(f); },
    };
  }

  racine.YoriSauvegarde = { creer, ACCORD, elementsDe, photosDe, fusionnerEtat, changementsPourReunir, appliquerAuJournal, empreinte, pagePourServeur, etatPourServeur, pageVide, PROFIL_GARDE, ETAT_GARDE };
})(typeof window !== 'undefined' ? window : globalThis);
