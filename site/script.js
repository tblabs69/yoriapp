// Site getyori.app : sceau, défilé des stickers, apparitions, vidéo, inscription.
(() => {
  'use strict';

  /* Le contour du sceau de cire (le même que dans l'app) */
  const pts = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const r = 46 + 2.6 * Math.sin(a * 16) + 1.2 * Math.sin(a * 5 + 1);
    pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`);
  }
  document.getElementById('sceau-forme').setAttribute('d', 'M' + pts.join('L') + 'Z');

  /* Collections */
  const COLLECTIONS = [
    ['Ma journée', 'Météo, repas, lieux, petites victoires'],
    ['Forêt féerique', 'Champignons lumineux, lucioles, porte de fée'],
    ['À rembobiner', 'Cassette, téléphone à clapet, journal à cadenas'],
    ['Rubans & petits trésors', 'Nœud de satin, perles, coiffeuse'],
    ['Grimoire & bougies', 'Vieux grimoire, jeu d’oracle, chat noir'],
    ['Courrier & petits papiers', 'Timbres, tickets, cachets de cire'],
    ['Herbier', 'Fleurs séchées et feuilles pressées'],
    ['Petites bêtes des bois', 'Faon, renard, mésange, libellule'],
    ['Fait main', 'Laine, broderie, boutons'],
    ['Coin lecture', 'Livres, fauteuil, marque-page'],
    ['Ciel & astres', 'Lune, constellations, cristaux'],
    ['Café & matcha maison', 'Latte, matcha glacé, croissant'],
    ['Carnet du Japon', 'Sakura, onigiri, ruelles de Tokyo'],
    ['Émotions', 'Des images pour dire comment ça va'],
  ];
  document.querySelector('[data-collections]').innerHTML = COLLECTIONS.map(([n, d]) => `<li><b>${n}</b><span>${d}</span></li>`).join('');

  const DEFILE = ['amanite', 'cassette_audio', 'noeud_de_satin', 'chat_noir', 'pizza', 'timbre_fleuri', 'coquelicot', 'faon', 'tambour_broderie', 'pile_de_livres', 'croissant_de_lune', 'latte_art', 'sakura', 'bubble_tea',
    'lettre_cachetee', 'ginkgo', 'mesange', 'pelote_laine', 'fauteuil_lecture', 'amethyste', 'croissant', 'rosette', 'billet_de_concert', 'lavande', 'libellule', 'cookie'];
  const piste = document.querySelector('[data-defile]');
  piste.innerHTML = [...DEFILE, ...DEFILE].map(id => `<img src="app/assets/stickers/${id}.webp" alt="" loading="lazy" width="112" height="112">`).join('');

  /* Apparition douce des blocs au défilement */
  const cibles = document.querySelectorAll('.apparait');
  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver(entrees => entrees.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vu'); obs.unobserve(e.target); } }), { threshold: 0.15 });
    cibles.forEach((c, i) => { c.style.transitionDelay = `${(i % 3) * 80}ms`; obs.observe(c); });
  } else cibles.forEach(c => c.classList.add('vu'));

  /* Vidéo : pause possible, et pas de lecture automatique si l'utilisatrice préfère moins d'animations */
  const video = document.getElementById('pub');
  const bouton = document.getElementById('pub-pause');
  const maj = () => { bouton.classList.toggle('en-pause', video.paused); bouton.setAttribute('aria-label', video.paused ? 'Lire la vidéo' : 'Mettre la vidéo en pause'); };
  bouton.addEventListener('click', () => { if (video.paused) video.play(); else video.pause(); });
  video.addEventListener('play', maj); video.addEventListener('pause', maj);
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { video.removeAttribute('autoplay'); video.pause(); }
  maj();

  /* Inscription à la liste d'attente, sur le serveur de Yori (Supabase).
     La clé ci-dessous est la clé publique : elle permet d'ajouter une adresse, jamais de lire la liste. */
  const SERVEUR = { url: 'https://evjrfgwwmbmaszwdsong.supabase.co', cle: 'sb_publishable_soMdgMRZLMmKKYaq452gGQ_LJMFXKsw' };
  const MENTION_LISTE = 'lancement-v1'; // version du texte affiché sous le formulaire

  /* Lien d'une vidéo : getyori.app/?v=souvenirs. On le garde pour l'inscription et on le transmet à la démo. */
  const videoValide = v => /^[a-z0-9_-]{1,40}$/.test(v || '');
  let origineVideo = '';
  try { origineVideo = (new URLSearchParams(location.search).get('v') || '').toLowerCase(); } catch { /* rien */ }
  if (videoValide(origineVideo)) { try { localStorage.setItem('yori_v', origineVideo); } catch { /* rien */ } }
  else { try { origineVideo = localStorage.getItem('yori_v') || ''; } catch { origineVideo = ''; } if (!videoValide(origineVideo)) origineVideo = ''; }
  if (origineVideo) document.querySelectorAll('a[href="app/"]').forEach(a => { a.href = 'app/?v=' + encodeURIComponent(origineVideo); });

  const dejaInscrite = () => { try { return localStorage.getItem('yori_subscribed') === 'true'; } catch { return false; } };
  const noter = () => { try { localStorage.setItem('yori_subscribed', 'true'); localStorage.setItem('yori_last_submit', String(Date.now())); } catch { /* rien */ } };
  const tropTot = () => { try { return Date.now() - Number(localStorage.getItem('yori_last_submit') || 0) < 30000; } catch { return false; } };
  const emailValide = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254;

  document.querySelectorAll('[data-inscription]').forEach(form => {
    const champ = form.querySelector('input'), btn = form.querySelector('button'), retour = form.querySelector('.retour');
    const reussite = () => { document.querySelectorAll('[data-inscription]').forEach(f => { f.classList.add('reussie'); f.querySelector('.retour').textContent = 'C\u2019est noté ! On te prévient dès que Yori est prêt.'; }); };
    if (dejaInscrite()) reussite();
    form.addEventListener('submit', e => {
      e.preventDefault();
      const email = champ.value.trim().toLowerCase();
      if (dejaInscrite()) { reussite(); return; }
      if (!emailValide(email)) { retour.textContent = 'Vérifie ton adresse, par exemple marie@email.com.'; champ.focus(); return; }
      if (tropTot()) { retour.textContent = 'Encore un instant, puis réessaie.'; return; }
      const texte = btn.textContent;
      btn.disabled = true; btn.textContent = 'Inscription…'; retour.textContent = '';
      // « C'est noté » ne s'affiche qu'une fois l'adresse vraiment enregistrée.
      fetch(`${SERVEUR.url}/rest/v1/rpc/rejoindre_liste_attente`, { method: 'POST', headers: { apikey: SERVEUR.cle, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_email: email, p_origine: 'site', p_video: origineVideo || null, p_consentement: MENTION_LISTE }) })
        .then(r => { if (!r.ok) throw new Error('refus ' + r.status); noter(); reussite(); })
        .catch(() => { retour.textContent = 'Ça n\u2019a pas marché cette fois. Réessaie dans un instant.'; btn.disabled = false; btn.textContent = texte; });
    });
  });
})();
