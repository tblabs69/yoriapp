// Yori · compter les retours, sans savoir qui revient.
//
// Tout se calcule sur le téléphone : la semaine d'arrivée, les jours depuis, les étapes franchies.
// Ce qui part, une seule fois par étape : « une personne arrivée telle semaine a franchi telle étape ».
// Jamais de texte, d'humeur, de photo, d'adresse, de vidéo d'origine ni d'identifiant.
// Le serveur ne garde pas une ligne par personne : il ajoute 1 à un compteur (supabase/04_mesure.sql).
// Le même fichier sert dans l'app et dans les tests (Node).
(function (racine) {
  'use strict';
  const JOUR = 86400000;
  const jourDe = iso => { const [a, m, j] = iso.split('-').map(Number); return Date.UTC(a, m - 1, j) / JOUR; };
  const ecart = (a, b) => jourDe(b) - jourDe(a);
  // Semaine ISO (lundi en premier) : « 2026-50 ».
  function semaineDe(iso) {
    const [a, m, j] = iso.split('-').map(Number);
    const d = new Date(Date.UTC(a, m - 1, j));
    d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
    const debut = Date.UTC(d.getUTCFullYear(), 0, 1);
    return `${d.getUTCFullYear()}-${String(Math.ceil(((d - debut) / JOUR + 1) / 7)).padStart(2, '0')}`;
  }
  // Les périodes où tombe un jour d'ancienneté : un jour exact, et la période plus large qui l'entoure.
  function periodes(n) {
    const p = [];
    if (n === 1) p.push('j1');
    if (n === 7) p.push('j7');
    if (n === 30) p.push('j30');
    if (n === 90) p.push('j90');
    if (n >= 0 && n <= 6) p.push('s1');
    if (n >= 7 && n <= 13) p.push('s2');
    if (n >= 30 && n <= 59) p.push('m2');
    if (n >= 90 && n <= 119) p.push('m4');
    return p;
  }
  const NIVEAUX = ['visite', 'collection', 'creation', 'attachement'];

  // dep : { lire(), ecrire(v), envoyer(semaine, etapes, profil) -> Promise, aujourdhui() -> 'AAAA-MM-JJ', actif: bool }
  function creer(dep) {
    let m = null;
    try { m = dep.lire(); } catch { m = null; }
    const garder = () => { try { dep.ecrire(m); } catch { /* rien */ } };
    const enMarche = () => !!(dep.actif && m && m.j0 && !m.refus && !m.dehors);
    const anciennete = () => ecart(m.j0, dep.aujourdhui());

    // Ce qu'elle a fait de sa première semaine, une fois celle-ci passée : c3 = trois créations ou plus,
    // e4 = quatre enveloppes ou plus.
    function profil() {
      if (anciennete() < 7) return '';
      return ((m.c1 || []).length >= 3 ? 'c3' : '') + ((m.e1 || 0) >= 4 ? 'e4' : '') || 'ni';
    }
    function franchir(etape) {
      if (m.faits[etape]) return;
      m.faits[etape] = 1;
      m.file.push([etape, profil()]);
    }
    let enCours = null;
    async function vider() {
      if (!enMarche() || !m.file.length || enCours) return enCours;
      enCours = (async () => {
        const lot = m.file.slice(0, 20), p = lot[0][1];
        const memes = lot.filter(x => x[1] === p);
        try {
          await dep.envoyer(m.semaine, memes.map(x => x[0]), p);
          if (!m) return;
          m.file = (m.file || []).filter(x => !memes.includes(x));
          garder();
          enCours = null;
          if (m.file.length) await vider();
        } catch { /* hors connexion ou serveur fermé : on réessaiera à la prochaine ouverture */ }
      })().finally(() => { enCours = null; });
      return enCours;
    }

    // À chaque ouverture. « connue » : elle avait déjà un journal avant que la mesure existe, on ne la compte pas.
    function ouvrir({ connue = false } = {}) {
      if (!dep.actif || (m && m.refus)) return;
      const auj = dep.aujourdhui();
      if (!m || !m.j0) {
        m = { j0: auj, semaine: semaineDe(auj), faits: {}, file: [], vu: auj, c1: [], e1: 0, crees: [] };
        if (connue) m.dehors = 1;
      }
      m.faits = m.faits || {}; m.file = m.file || [];
      if (enMarche()) {
        franchir('arrivee');
        const absence = ecart(m.vu || auj, auj);
        if (absence >= 7 && absence <= 14) { franchir('retour'); m.retour = m.retour || auj; }
        noterNiveau('visite');
      }
      m.vu = auj;
      garder();
      vider();
    }
    function noterNiveau(niveau) {
      const n = anciennete();
      if (n < 0) return; // l'horloge du téléphone a reculé
      periodes(n).forEach(p => franchir(`${niveau}.${p}`));
      if (niveau === 'collection' && n <= 6) { m.e1 = (m.e1 || 0) + 1; if (m.e1 >= 4) franchir('enveloppes4.s1'); }
      if (niveau === 'creation') {
        const auj = dep.aujourdhui();
        if (!(m.crees || []).includes(auj)) m.crees = [...(m.crees || []), auj].slice(-7);
        if (n <= 6 && !(m.c1 || []).includes(auj)) m.c1 = [...(m.c1 || []), auj];
        if ((m.c1 || []).length >= 3 && n <= 6) franchir('creations3.s1');
        if (m.crees.filter(d => ecart(d, auj) <= 6).length >= 3) periodes(n).filter(p => /^[sm]/.test(p)).forEach(p => franchir(`troisjours.${p}`));
        if (m.retour && ecart(m.retour, auj) <= 3) franchir('retour.creation');
      }
      if ((m.c1 || []).length >= 3 && (m.e1 || 0) >= 4 && n <= 6) franchir('lesdeux.s1');
    }
    function noter(niveau) {
      if (!enMarche() || !NIVEAUX.includes(niveau)) return;
      noterNiveau(niveau); garder(); vider();
    }
    // La première fois qu'elle essaie quelque chose (une photo, une lettre, un bloc de texte…).
    function essai(nom) {
      if (!enMarche() || !/^[a-z0-9_]{2,30}$/.test(nom)) return;
      franchir(`essai.${nom}`); garder(); vider();
    }
    // Refuser efface tout ce qui avait été noté ici ; il ne reste que le refus.
    function refuser(oui) {
      m = oui ? { refus: 1 } : { dehors: 1, j0: dep.aujourdhui(), semaine: semaineDe(dep.aujourdhui()), faits: {}, file: [] };
      garder();
    }
    // Un journal retrouvé sur un autre téléphone : cette personne a déjà été comptée ailleurs.
    function dejaConnue() { if (m && !m.refus) { m.dehors = 1; m.file = []; garder(); } }

    return { ouvrir, noter, essai, refuser, dejaConnue, vider, get refusee() { return !!(m && m.refus); }, get notes() { return m; } };
  }
  racine.YoriMesure = { creer, semaineDe, periodes, ecart };
})(typeof window !== 'undefined' ? window : globalThis);
