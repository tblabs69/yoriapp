// Yori · d'une adresse à l'autre.
//
// Yori vit à https://getyori.app/app/. Avant, il s'ouvrait aussi sur GitHub, et un navigateur range le journal
// par adresse : celui d'une ancienne visiteuse ne se voit pas depuis la nouvelle. Ce fichier le fait passer d'une
// page à l'autre, dans le même navigateur, sans serveur ni compte :
//  1. à l'ancienne adresse, on touche un bouton : la nouvelle s'ouvre à côté ;
//  2. elle dit « prête », et reçoit le journal puis ses photos, une par une ;
//  3. elle range tout, relit ce qu'elle a rangé, et seulement alors répond « rangé ».
// Rien n'est jamais effacé à l'ancienne adresse sans qu'on le demande.
// Les deux pages ne parlent qu'entre elles : chacune vérifie l'adresse et la fenêtre de l'autre à chaque message,
// et la connexion à la sauvegarde n'est jamais du voyage (on se reconnecte avec son code).
(function (racine) {
  'use strict';
  const ANCIENNE = 'https://tblabs69.github.io', NOUVELLE = 'https://getyori.app', APP = `${NOUVELLE}/app/`;
  const ANCIENNE_APP = `${ANCIENNE}/yoriapp/v2/`;
  const PHOTOS_MAX = 5000, OCTETS_MAX = 25e6; // par photo : large, l'app les réduit bien en dessous

  // Écoute une seule fenêtre, à une seule adresse. Renvoie de quoi arrêter.
  function ecouter(fenetre, origine, f) {
    const g = e => { if (e.origin === origine && e.source === fenetre && e.data && typeof e.data.yori === 'string') f(e.data); };
    racine.addEventListener('message', g);
    return () => racine.removeEventListener('message', g);
  }
  // Une attente qui repart à chaque signe de vie, et qui abandonne après un silence.
  function patience(ms, abandonner) {
    let t = 0;
    return { encore() { clearTimeout(t); t = setTimeout(abandonner, ms); }, fini() { clearTimeout(t); } };
  }

  // À l'ancienne adresse. À appeler directement depuis un clic, sinon le navigateur bloque l'ouverture.
  // Répond { pages } une fois le journal rangé là-bas ; sinon l'erreur dit pourquoi (« bloquee », « silence », « refus », « echec »).
  function envoyer({ adresse, journal, photos, lirePhoto, avance = () => {}, silence = 25000 }) {
    const fenetre = racine.open(adresse, '_blank');
    if (!fenetre) return Promise.reject(new Error('bloquee'));
    return new Promise((ok, ko) => {
      let parti = false;
      const finir = (f, v) => { arreter(); p.fini(); f(v); };
      const p = patience(silence, () => finir(ko, new Error('silence')));
      const dire = (m, aussi = []) => fenetre.postMessage(m, NOUVELLE, aussi);
      const arreter = ecouter(fenetre, NOUVELLE, async m => {
        p.encore();
        if (m.yori === 'range') return finir(ok, { pages: Number(m.pages) || 0 });
        if (m.yori === 'refus' || m.yori === 'echec') return finir(ko, new Error(m.yori));
        if (m.yori !== 'prete' || parti) return; // les autres messages disent seulement « je suis toujours là »
        parti = true;
        try {
          const cles = [...photos].slice(0, PHOTOS_MAX);
          dire({ yori: 'journal', journal, photos: cles.length });
          let n = 0;
          for (const cle of cles) {
            const blob = await lirePhoto(cle), octets = blob ? await blob.arrayBuffer() : null;
            dire({ yori: 'photo', cle, type: blob ? blob.type : '', octets }, octets ? [octets] : []);
            avance(++n, cles.length); p.encore();
          }
          dire({ yori: 'fin' });
        } catch { finir(ko, new Error('echec')); }
      });
      p.encore();
    });
  }

  // À la nouvelle adresse, ouverte par l'ancienne. Répond { journal, photos, repondre } ; rien n'est encore rangé.
  // « journal » arrive tel quel : c'est à l'app de le remettre en forme (formats.js) avant de s'en servir.
  function recevoir({ avance = () => {}, silence = 25000 } = {}) {
    const fenetre = racine.opener;
    if (!fenetre) return Promise.reject(new Error('seule'));
    return new Promise((ok, ko) => {
      const dire = m => { try { fenetre.postMessage(m, ANCIENNE); } catch { /* l'autre page est fermée */ } };
      const photos = new Map();
      let recu = null, vues = 0;
      const finir = (f, v) => { arreter(); p.fini(); clearInterval(appel); f(v); };
      const p = patience(silence, () => finir(ko, new Error('silence')));
      const arreter = ecouter(fenetre, ANCIENNE, m => {
        p.encore();
        if (m.yori === 'journal' && !recu) { recu = { journal: m.journal, attendues: Math.min(PHOTOS_MAX, Number(m.photos) || 0) }; clearInterval(appel); avance(0, recu.attendues); }
        else if (m.yori === 'photo' && recu && vues < PHOTOS_MAX) {
          if (m.octets instanceof ArrayBuffer && m.octets.byteLength <= OCTETS_MAX) photos.set(String(m.cle), new Blob([m.octets], { type: String(m.type) }));
          avance(++vues, recu.attendues); dire({ yori: 'la' });
        } else if (m.yori === 'fin' && recu) {
          // Tant qu'on lui pose une question ou qu'on range, l'autre page doit savoir qu'on est toujours là.
          const la = setInterval(() => dire({ yori: 'la' }), 5000);
          finir(ok, { journal: recu.journal, photos, repondre: (yori, plus = {}) => { clearInterval(la); dire({ ...plus, yori }); } });
        }
      });
      const appel = setInterval(() => dire({ yori: 'prete' }), 400);
      dire({ yori: 'prete' });
      p.encore();
    });
  }

  racine.YoriDemenagement = { ANCIENNE, NOUVELLE, APP, ANCIENNE_APP, envoyer, recevoir };
})(window);
