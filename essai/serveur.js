// Yori · le lien avec le serveur (Supabase) : connexion par e-mail, journal sauvegardé, photos.
// Aucune bibliothèque : quelques appels HTTP. Le même fichier sert dans l'app et dans les tests (Node).
// La clé utilisée est la clé publique : ce sont les règles du serveur qui protègent les données.
(function (racine) {
  'use strict';

  class ErreurServeur extends Error {
    // genre : 'reseau' (pas de connexion), 'session' (il faut se reconnecter),
    //         'refus' (le serveur dit non), 'serveur' (le serveur a un souci)
    constructor(genre, message, statut, code) {
      super(message || genre);
      this.genre = genre;
      this.statut = statut || 0;
      this.code = code || '';
    }
  }

  function creer({ url, cle, stockage, aller = (...a) => fetch(...a), verrou }) {
    let session = null;
    try { session = stockage.lire(); } catch { session = null; }
    const ecouteurs = new Set();
    const prevenir = () => ecouteurs.forEach(f => { try { f(session); } catch { /* rien */ } });
    const garder = s => { session = s; try { if (s) stockage.ecrire(s); else stockage.effacer(); } catch { /* rien */ } prevenir(); };

    async function requete(chemin, { methode = 'GET', corps, entetes = {}, jeton, brut = false } = {}) {
      const h = { apikey: cle, ...entetes };
      if (jeton) h.Authorization = `Bearer ${jeton}`;
      let body;
      if (corps !== undefined) {
        if (typeof Blob !== 'undefined' && corps instanceof Blob) body = corps;
        else { body = JSON.stringify(corps); h['Content-Type'] = 'application/json'; }
      }
      let r;
      try { r = await aller(url + chemin, { method: methode, headers: h, body }); }
      catch (e) { throw new ErreurServeur('reseau', String(e && e.message || e)); }
      if (r.ok) {
        if (brut) return r;
        const texte = await r.text();
        if (!texte) return null;
        try { return JSON.parse(texte); } catch { return texte; }
      }
      let detail = {};
      try { detail = await r.json(); } catch { /* rien */ }
      const message = detail.msg || detail.message || detail.error_description || detail.error || `réponse ${r.status}`;
      const code = String(detail.error_code || detail.code || detail.statusCode || detail.error || '');
      if (r.status >= 500) throw new ErreurServeur('serveur', message, r.status, code);
      throw new ErreurServeur('refus', message, r.status, code);
    }

    /* ---------- CONNEXION ---------- */
    const sessionDepuis = j => ({
      jeton: j.access_token,
      suite: j.refresh_token,
      expire: j.expires_at ? j.expires_at * 1000 : Date.now() + (j.expires_in || 3600) * 1000,
      id: j.user.id,
      email: j.user.email || '',
    });

    // Envoie le code (ou le lien) de connexion. La réponse est la même que l'adresse soit connue ou non.
    async function demanderCode(email, retour) {
      const q = retour ? `?redirect_to=${encodeURIComponent(retour)}` : '';
      await requete(`/auth/v1/otp${q}`, { methode: 'POST', corps: { email, create_user: true } });
    }
    async function validerCode(email, code) {
      const j = await requete('/auth/v1/verify', { methode: 'POST', corps: { type: 'email', email, token: String(code).replace(/\s+/g, '') } });
      garder(sessionDepuis(j));
      return session;
    }
    // Retour d'un lien de connexion reçu par e-mail : les jetons arrivent dans l'adresse de la page.
    async function reprendreDepuisAdresse(fragment) {
      const p = new URLSearchParams(String(fragment || '').replace(/^#/, ''));
      if (p.get('error') || p.get('error_code')) throw new ErreurServeur('refus', p.get('error_description') || p.get('error'), 400, p.get('error_code') || '');
      const jeton = p.get('access_token'), suite = p.get('refresh_token');
      if (!jeton || !suite) return null;
      const u = await requete('/auth/v1/user', { jeton });
      garder({ jeton, suite, expire: Date.now() + Number(p.get('expires_in') || 3600) * 1000, id: u.id, email: u.email || '' });
      return session;
    }
    function adopter(j) { garder(sessionDepuis(j)); return session; } // pour les tests

    let renouvellement = null;
    async function renouveler() {
      if (renouvellement) return renouvellement;
      const faire = async () => {
        // Un autre onglet a peut-être déjà renouvelé la session : on relit avant d'agir.
        try { const s = stockage.lire(); if (s && session && s.id === session.id && s.expire > session.expire) { session = s; if (s.expire - Date.now() > 60000) return s; } } catch { /* rien */ }
        if (!session) throw new ErreurServeur('session', 'pas de session');
        try {
          const j = await requete('/auth/v1/token?grant_type=refresh_token', { methode: 'POST', corps: { refresh_token: session.suite } });
          garder(sessionDepuis(j));
          return session;
        } catch (e) {
          if (e.genre === 'refus') { garder(null); throw new ErreurServeur('session', e.message, e.statut, e.code); }
          throw e;
        }
      };
      renouvellement = (verrou ? verrou('yori-session', faire) : faire()).finally(() => { renouvellement = null; });
      return renouvellement;
    }
    async function jetonValide() {
      if (!session) throw new ErreurServeur('session', 'pas de session');
      if (session.expire - Date.now() < 60000) await renouveler();
      return session.jeton;
    }
    // Un appel fait au nom de la personne connectée ; si le jeton a expiré entre-temps, on le renouvelle une fois.
    async function appel(chemin, options = {}) {
      const jeton = await jetonValide();
      try { return await requete(chemin, { ...options, jeton }); }
      catch (e) {
        if (e.genre === 'refus' && e.statut === 401) {
          await renouveler();
          return requete(chemin, { ...options, jeton: session.jeton });
        }
        throw e;
      }
    }
    async function deconnecter() {
      const s = session;
      garder(null);
      if (s) { try { await requete('/auth/v1/logout?scope=local', { methode: 'POST', jeton: s.jeton }); } catch { /* la session locale est déjà oubliée */ } }
    }

    /* ---------- COMPTE (trace des accords) ---------- */
    async function lireCompte() {
      const l = await appel('/rest/v1/comptes?select=cree_le,accord_sauvegarde,accord_humeurs,accord_humeurs_le');
      return l && l[0] || null;
    }
    async function ecrireCompte({ accord, humeurs }) {
      const existant = await lireCompte();
      const quand = new Date().toISOString();
      if (!existant) {
        await appel('/rest/v1/comptes', { methode: 'POST', entetes: { Prefer: 'return=minimal' },
          corps: { accord_sauvegarde: accord, accord_humeurs: !!humeurs, accord_humeurs_le: humeurs ? quand : null } });
      } else if (existant.accord_humeurs !== !!humeurs || existant.accord_sauvegarde !== accord) {
        await appel(`/rest/v1/comptes?user_id=eq.${session.id}`, { methode: 'PATCH', entetes: { Prefer: 'return=minimal' },
          corps: { accord_sauvegarde: accord, accord_humeurs: !!humeurs, accord_humeurs_le: humeurs ? (existant.accord_humeurs ? existant.accord_humeurs_le : quand) : null } });
      }
    }

    /* ---------- JOURNAL ---------- */
    // La liste de tout ce que le serveur garde, sans le contenu : { genre, cle, version, supprime }.
    async function lireIndex() {
      const tout = [];
      for (let debut = 0; ; debut += 1000) {
        const l = await appel(`/rest/v1/journal_elements?select=genre,cle,version,supprime&order=genre.asc,cle.asc&limit=1000&offset=${debut}`);
        tout.push(...l);
        if (l.length < 1000) return tout;
      }
    }
    async function lireContenus(genre, cles) {
      const tout = [];
      for (let i = 0; i < cles.length; i += 60) {
        const liste = cles.slice(i, i + 60).map(c => `"${c}"`).join(',');
        const l = await appel(`/rest/v1/journal_elements?select=genre,cle,version,supprime,contenu&genre=eq.${genre}&cle=in.(${encodeURIComponent(liste)})`);
        tout.push(...l);
      }
      return tout;
    }
    // Chaque élément : { genre, cle, version (celle que l'on connaît, 0 si aucune), contenu, supprime }.
    // Réponse, dans le même ordre : { ok: true, version } ou { ok: false, version, supprime, contenu } (le serveur a autre chose).
    async function pousser(elements) {
      const reponses = [];
      let lot = [], poids = 0;
      const envoyer = async () => {
        if (!lot.length) return;
        reponses.push(...await appel('/rest/v1/rpc/pousser_journal', { methode: 'POST', corps: { p_elements: lot } }));
        lot = []; poids = 0;
      };
      for (const e of elements) {
        const p = JSON.stringify(e).length;
        if (lot.length >= 50 || poids + p > 400000) await envoyer();
        lot.push(e); poids += p;
      }
      await envoyer();
      return reponses;
    }

    /* ---------- PHOTOS ---------- */
    const cheminPhoto = c => `${session.id}/${c}`;
    async function envoyerPhoto(cleP, blob) {
      try {
        await appel(`/storage/v1/object/photos/${cheminPhoto(cleP)}`, { methode: 'POST', corps: blob,
          entetes: { 'Content-Type': blob.type || 'image/jpeg', 'x-upsert': 'false', 'cache-control': 'no-cache' } });
      } catch (e) {
        if (e.genre === 'refus' && (e.statut === 409 || /exist|duplicate/i.test(e.message + e.code))) return; // déjà là
        throw e;
      }
    }
    async function telechargerPhoto(cleP) {
      try {
        const r = await appel(`/storage/v1/object/authenticated/photos/${cheminPhoto(cleP)}`, { brut: true });
        return await r.blob();
      } catch (e) {
        if (e.genre === 'refus' && (e.statut === 404 || e.statut === 400)) return null; // elle n'y est pas (ou plus)
        throw e;
      }
    }
    // { cle, creeLe } pour chaque photo gardée par le serveur.
    async function listerPhotos() {
      const tout = [];
      for (let debut = 0; ; debut += 500) {
        const l = await appel('/storage/v1/object/list/photos', { methode: 'POST',
          corps: { prefix: `${session.id}/`, limit: 500, offset: debut, sortBy: { column: 'name', order: 'asc' } } });
        tout.push(...l.filter(o => o.id).map(o => ({ cle: o.name, creeLe: o.created_at ? Date.parse(o.created_at) : 0 })));
        if (l.length < 500) return tout;
      }
    }
    async function effacerPhotos(cles) {
      for (let i = 0; i < cles.length; i += 100) {
        await appel('/storage/v1/object/photos', { methode: 'DELETE', corps: { prefixes: cles.slice(i, i + 100).map(cheminPhoto) } });
      }
    }

    /* ---------- SUPPRIMER SON COMPTE ---------- */
    // D'abord les photos (seul le stockage sait retirer les fichiers), puis tout le reste d'un coup.
    async function supprimerCompte() {
      const photos = await listerPhotos();
      await effacerPhotos(photos.map(p => p.cle));
      await appel('/rest/v1/rpc/supprimer_mon_compte', { methode: 'POST', corps: {} });
      garder(null);
    }

    return {
      get session() { return session ? { id: session.id, email: session.email } : null; },
      ecouter(f) { ecouteurs.add(f); return () => ecouteurs.delete(f); },
      demanderCode, validerCode, reprendreDepuisAdresse, adopter, deconnecter,
      lireCompte, ecrireCompte,
      lireIndex, lireContenus, pousser,
      envoyerPhoto, telechargerPhoto, listerPhotos, effacerPhotos,
      supprimerCompte,
      requete, // appels sans compte (tests)
    };
  }

  racine.YoriServeur = { creer, ErreurServeur };
})(typeof window !== 'undefined' ? window : globalThis);
