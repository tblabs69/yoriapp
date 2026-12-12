/* Atelier de découpe : une photo, un tour du doigt, et le souvenir devient un sticker.
   Tout se passe sur le téléphone : la photo n'est envoyée nulle part.

   Le tracé n'a pas besoin d'être précis. On apprend les couleurs du fond juste à l'extérieur du tracé,
   celles de l'objet à l'intérieur, et la découpe se resserre sur l'objet. Si le résultat n'est pas
   crédible (fond trop proche de l'objet), on garde le tracé tel quel. */
(() => {
  'use strict';
  if (!document.getElementById('ecran-decoupe')) return;
  const $ = s => document.querySelector(s);
  const COTE = 560;   // plus grand côté du sticker, en pixels
  const FIN = 220;    // résolution de l'analyse des couleurs
  let dc = null;

  const toile = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const borner = (v, a, b) => Math.min(b, Math.max(a, v));
  const adoucir = (v, a, b) => { const t = borner((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* ---------- FORMES ---------- */
  function cheminCoeur(ctx, x, y, t) {
    const k = t / 2;
    ctx.moveTo(x, y + k * 0.92);
    ctx.bezierCurveTo(x - k * 1.45, y - k * 0.05, x - k * 0.95, y - k * 1.15, x, y - k * 0.45);
    ctx.bezierCurveTo(x + k * 0.95, y - k * 1.15, x + k * 1.45, y - k * 0.05, x, y + k * 0.92);
  }
  function chemin(ctx, forme, x, y, t) {
    ctx.beginPath();
    if (forme === 'rond') ctx.arc(x, y, t / 2, 0, Math.PI * 2);
    else if (forme === 'coeur') cheminCoeur(ctx, x, y, t);
    else ctx.rect(x - t * 0.4, y - t / 2, t * 0.8, t); // timbre
    ctx.closePath();
  }

  /* ---------- ANALYSE DES COULEURS ---------- */
  // Luminosité un peu allégée : une ombre sur la table reste de la table.
  const couleur = (d, i) => {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    return [(0.299 * r + 0.587 * g + 0.114 * b) * 0.62, (r - g) * 0.78, (0.5 * (r + g) - b) * 0.62];
  };
  const ecart2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;

  // Quelques couleurs types et leur dispersion (k-moyennes, départ sur les points les plus éloignés).
  function palette(points, K) {
    const pas = Math.max(1, Math.floor(points.length / 1500));
    const ech = points.filter((_, i) => i % pas === 0);
    const centres = [ech[0]];
    while (centres.length < Math.min(K, ech.length)) {
      let loin = ech[0], max = -1;
      for (const p of ech) { const m = Math.min(...centres.map(c => ecart2(p, c))); if (m > max) { max = m; loin = p; } }
      centres.push(loin);
    }
    let groupes = [];
    for (let tour = 0; tour < 9; tour++) {
      groupes = centres.map(() => ({ n: 0, s: [0, 0, 0], v: 0 }));
      for (const p of ech) {
        let k = 0, m = Infinity;
        centres.forEach((c, j) => { const e = ecart2(p, c); if (e < m) { m = e; k = j; } });
        const g = groupes[k];
        g.n++; g.v += m; g.s[0] += p[0]; g.s[1] += p[1]; g.s[2] += p[2];
      }
      groupes.forEach((g, j) => { if (g.n) centres[j] = g.s.map(v => v / g.n); });
    }
    return centres.map((c, j) => ({ c, v: groupes[j].n ? groupes[j].v / groupes[j].n / 3 + 14 : 14, n: groupes[j].n / ech.length })).filter(g => g.n > 0.01);
  }
  const eloignement = (p, pal) => { let m = Infinity; for (const g of pal) { const e = ecart2(p, g.c) / (2 * g.v) + 1.5 * Math.log(g.v); if (e < m) m = e; } return m; };

  // Une ombre portée, c'est la couleur du fond en plus sombre : elle doit partir avec lui.
  function commeOmbre(d, i, fonds) {
    let m = Infinity;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    for (const f of fonds) {
      const k = borner((r * f[0] + g * f[1] + b * f[2]) / (f[0] ** 2 + f[1] ** 2 + f[2] ** 2 + 1), 0.36, 1);
      const e = (r - k * f[0]) ** 2 + (g - k * f[1]) ** 2 + (b - k * f[2]) ** 2;
      const v = e / 190 + 4.4 + (1 - k) * 3.2;
      if (v < m) m = v;
    }
    return m;
  }

  // Bouche les petites morsures puis retire les petites excroissances du contour.
  function lisser(m, w, h, boucher, raboter) {
    const etendre = (a, d) => distances(a, w, h).map(v => (v <= d * d ? 1 : 0));
    const inverse = a => a.map(v => (v ? 0 : 1));
    let a = inverse(etendre(inverse(etendre(m, boucher)), boucher));
    a = etendre(inverse(etendre(inverse(a), raboter)), raboter);
    return a;
  }

  function flouBoite(a, w, h, r) {
    const t = new Float32Array(a.length), b = new Float32Array(a.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) { const u = x + k; if (u >= 0 && u < w) { s += a[y * w + u]; n++; } }
      t[y * w + x] = s / n;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) { const u = y + k; if (u >= 0 && u < h) { s += t[u * w + x]; n++; } }
      b[y * w + x] = s / n;
    }
    return b;
  }

  // Parcourt les zones qui se touchent à partir des points de départ.
  function remplir(w, h, departs, ok) {
    const vu = new Uint8Array(w * h), pile = [];
    departs.forEach(i => { if (!vu[i] && ok(i)) { vu[i] = 1; pile.push(i); } });
    while (pile.length) {
      const i = pile.pop(), x = i % w, y = (i - x) / w;
      const voisins = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
      for (const v of voisins) if (v >= 0 && !vu[v] && ok(v)) { vu[v] = 1; pile.push(v); }
    }
    return vu;
  }

  // Distance de chaque pixel au masque (transformée exacte, Felzenszwalb).
  function distances(masque, w, h) {
    const GRAND = 1e9, f = new Float64Array(Math.max(w, h)), v = new Int32Array(Math.max(w, h)), z = new Float64Array(Math.max(w, h) + 1);
    const d = new Float64Array(w * h);
    for (let i = 0; i < d.length; i++) d[i] = masque[i] ? 0 : GRAND;
    const passe = (n, lire, ecrire) => {
      for (let q = 0; q < n; q++) f[q] = lire(q);
      let k = 0; v[0] = 0; z[0] = -GRAND; z[1] = GRAND;
      for (let q = 1; q < n; q++) {
        let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
        k++; v[k] = q; z[k] = s; z[k + 1] = GRAND;
      }
      k = 0;
      for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; ecrire(q, (q - v[k]) ** 2 + f[v[k]]); }
    };
    for (let x = 0; x < w; x++) passe(h, q => d[q * w + x], (q, val) => { d[q * w + x] = val; });
    for (let y = 0; y < h; y++) passe(w, q => d[y * w + q], (q, val) => { d[y * w + q] = val; });
    return d; // au carré
  }

  // Renvoie le masque resserré sur l'objet (0 à 1), ou null si ce n'est pas crédible.
  function suivreObjet(img, lasso, w, h) {
    const N = w * h, pts = new Array(N);
    for (let i = 0; i < N; i++) pts[i] = couleur(img, i * 4);
    const dehors = distances(lasso, w, h), dedans = distances(lasso.map(v => (v ? 0 : 1)), w, h);
    const anneau = (Math.max(w, h) * 0.07) ** 2, exterieur = [], interieur = [];
    for (let i = 0; i < N; i++) { if (!lasso[i] && dehors[i] <= anneau) exterieur.push(i); if (lasso[i]) interieur.push(i); }
    if (exterieur.length < 60 || interieur.length < 200) return null;
    const fondPal = palette(exterieur.map(i => pts[i]), 6);
    const dFond = new Float32Array(N);
    // les couleurs types du fond, en RVB, pour reconnaître leurs ombres
    const types = fondPal.filter(g => g.n > 0.06).map(g => {
      const s = [0, 0, 0]; let n = 0;
      exterieur.forEach(i => { if (ecart2(pts[i], g.c) < 260) { s[0] += img[i * 4]; s[1] += img[i * 4 + 1]; s[2] += img[i * 4 + 2]; n++; } });
      return n ? s.map(v => v / n) : null;
    }).filter(Boolean);
    for (let i = 0; i < N; i++) dFond[i] = Math.min(eloignement(pts[i], fondPal), commeOmbre(img, i * 4, types));
    // premiers pixels « objet » : les plus étrangers au fond, loin du tracé
    const tries = interieur.map(i => dFond[i]).sort((a, b) => a - b);
    let seuil = tries[Math.floor(tries.length * 0.55)];
    let objet = new Uint8Array(N);
    interieur.forEach(i => { if (dFond[i] > seuil) objet[i] = 1; });
    const epaisseur = Math.sqrt(interieur.reduce((m, i) => Math.max(m, dedans[i]), 0));
    for (let tour = 0; tour < 4; tour++) {
      const ex = interieur.filter(i => objet[i]);
      if (ex.length < 80) return null;
      const objPal = palette(ex.map(i => pts[i]), 6);
      let score = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        if (!lasso[i]) { score[i] = -6; continue; }
        const bord = adoucir(Math.sqrt(dedans[i]) / epaisseur, 0, 0.35) * 2.2 - 1.1; // près du tracé, plutôt du fond
        score[i] = borner(dFond[i] - eloignement(pts[i], objPal), -7, 7) + bord;
      }
      score = flouBoite(score, w, h, 1);
      // les voisins de même couleur votent ensemble
      let etat = score.map(v => (v > 0 ? 1 : -1));
      for (let k = 0; k < 6; k++) {
        const suite = new Float32Array(N);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x;
          let s = score[i];
          if (x > 0) s += 1.5 * etat[i - 1] * Math.exp(-ecart2(pts[i], pts[i - 1]) / 260);
          if (x < w - 1) s += 1.5 * etat[i + 1] * Math.exp(-ecart2(pts[i], pts[i + 1]) / 260);
          if (y > 0) s += 1.5 * etat[i - w] * Math.exp(-ecart2(pts[i], pts[i - w]) / 260);
          if (y < h - 1) s += 1.5 * etat[i + w] * Math.exp(-ecart2(pts[i], pts[i + w]) / 260);
          suite[i] = s > 0 ? 1 : -1;
        }
        etat = suite;
      }
      objet = new Uint8Array(N);
      interieur.forEach(i => { if (etat[i] > 0) objet[i] = 1; });
    }
    // le fond est ce qui communique avec l'extérieur ; les trous à l'intérieur appartiennent à l'objet
    const departs = [];
    for (let i = 0; i < N; i++) if (!lasso[i]) departs.push(i);
    const fond = remplir(w, h, departs, i => !objet[i]);
    // on garde le plus gros morceau, et ceux qui comptent vraiment
    const vu = new Uint8Array(N), morceaux = [];
    for (let i = 0; i < N; i++) if (!fond[i] && !vu[i]) {
      const m = remplir(w, h, [i], j => !fond[j]);
      let n = 0;
      for (let j = 0; j < N; j++) if (m[j]) { vu[j] = 1; n++; }
      morceaux.push({ m, n });
    }
    if (!morceaux.length) return null;
    morceaux.sort((a, b) => b.n - a.n);
    const res = new Float32Array(N);
    let total = 0;
    morceaux.forEach(({ m, n }) => { if (n < morceaux[0].n * 0.12) return; total += n; for (let j = 0; j < N; j++) if (m[j]) res[j] = 1; });
    const part = total / interieur.length;
    if (part < 0.14 || part > 0.985) return null;
    return flouBoite(Float32Array.from(lisser(res, w, h, 6, 2.5)), w, h, 2);
  }

  // Pour un ticket ou un petit mot : le plus petit rectangle (même penché) autour de l'objet.
  // Le rectangle de départ est approximatif : on le penche et on pousse chaque côté jusqu'à l'arête
  // la plus franche. La moyenne le long du côté efface la trame du tissu et les ombres floues.
  function calerSurAretes(zone, rect, w, h) {
    const e = 240 / Math.max(w, h), p = toile(w * e, h * e), pc = p.getContext('2d');
    pc.imageSmoothingQuality = 'high';
    pc.drawImage(zone, 0, 0, p.width, p.height);
    const d = pc.getImageData(0, 0, p.width, p.height).data, pw = p.width, ph = p.height;
    const depart = Math.atan2(rect.si, rect.c);
    const cu = (rect.u1 + rect.u2) / 2, cv = (rect.v1 + rect.v2) / 2;
    const cx = (cu * rect.c - cv * rect.si) * e, cy = (cu * rect.si + cv * rect.c) * e; // centre, en pixels réduits
    const du = (rect.u2 - rect.u1) / 2 * e, dv = (rect.v2 - rect.v1) / 2 * e;
    // écart de couleur moyen de part et d'autre d'un côté placé à la distance « dist » du centre
    const arete = (a, dist, demi) => {
      const nx = Math.cos(a), ny = Math.sin(a), s = [0, 0, 0];
      let n = 0;
      for (let t = -0.84; t <= 0.84; t += 0.03) {
        const x = cx + nx * dist - ny * demi * t, y = cy + ny * dist + nx * demi * t;
        const x1 = Math.round(x + nx * 2), y1 = Math.round(y + ny * 2), x2 = Math.round(x - nx * 2), y2 = Math.round(y - ny * 2);
        if (x1 < 0 || y1 < 0 || x2 < 0 || y2 < 0 || x1 >= pw || x2 >= pw || y1 >= ph || y2 >= ph) continue;
        const i = (y1 * pw + x1) * 4, j = (y2 * pw + x2) * 4;
        s[0] += d[i] - d[j]; s[1] += d[i + 1] - d[j + 1]; s[2] += d[i + 2] - d[j + 2]; n++;
      }
      return n < 30 ? 0 : Math.hypot(s[0], s[1], s[2]) / n;
    };
    const cote = (a, base, demi) => {
      const marge = Math.max(5, base * 0.16);
      let m = { force: -1, dist: base };
      for (let o = -marge; o <= marge; o += 1) {
        const force = arete(a, base + o, demi) * (1 - 0.35 * Math.abs(o) / marge);
        if (force > m.force) m = { force, dist: base + o };
      }
      return m;
    };
    let mieux = null;
    for (let deg = -14; deg <= 14; deg += 0.7) {
      const a = depart + deg * Math.PI / 180;
      const c4 = [cote(a, du, dv), cote(a + Math.PI, du, dv), cote(a + Math.PI / 2, dv, du), cote(a - Math.PI / 2, dv, du)];
      const force = c4.reduce((t, x) => t + Math.min(x.force, 60), 0) * (1 - Math.abs(deg) * 0.006);
      if (!mieux || force > mieux.force) mieux = { force, a, c4 };
    }
    if (mieux.force < 24) return rect; // rien de franc : on garde le rectangle de départ
    const c = Math.cos(mieux.a), si = Math.sin(mieux.a), u0 = cx * c + cy * si, v0 = -cx * si + cy * c, [dr, ga, ba, ha] = mieux.c4;
    const rentre = 0.8; // un rien à l'intérieur, pour ne pas garder un liseré de table
    return { c, si, u1: (u0 - ga.dist + rentre) / e, u2: (u0 + dr.dist - rentre) / e, v1: (v0 - ha.dist + rentre) / e, v2: (v0 + ba.dist - rentre) / e };
  }

  function bordsDroits(masque, w, h, zone) {
    const pts = [];
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) if (masque[y * w + x] > 0.5) pts.push([x, y]);
    if (pts.length < 20) return masque;
    let mieux = null;
    for (let deg = 0; deg < 90; deg++) {
      const a = deg * Math.PI / 180, c = Math.cos(a), si = Math.sin(a);
      const u = pts.map(q => q[0] * c + q[1] * si).sort((m, n) => m - n), v = pts.map(q => -q[0] * si + q[1] * c).sort((m, n) => m - n);
      const bas = Math.floor(pts.length * 0.006), haut = pts.length - 1 - bas;
      const aire = (u[haut] - u[bas]) * (v[haut] - v[bas]);
      if (!mieux || aire < mieux.aire) mieux = { aire, c, si, u1: u[bas], u2: u[haut], v1: v[bas], v2: v[haut] };
    }
    mieux = calerSurAretes(zone, mieux, w, h);
    const t = toile(w, h), ctx = t.getContext('2d'), { c, si, u1, u2, v1, v2 } = mieux;
    ctx.beginPath();
    [[u1, v1], [u2, v1], [u2, v2], [u1, v2]].forEach(([m, n], i) => ctx[i ? 'lineTo' : 'moveTo'](m * c - n * si, m * si + n * c));
    ctx.closePath(); ctx.fill();
    const d = ctx.getImageData(0, 0, w, h).data;
    return Float32Array.from({ length: w * h }, (_, i) => d[i * 4 + 3] / 255);
  }

  /* ---------- FABRICATION DU STICKER ---------- */
  const alea = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  function bruit(x, y) {
    const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, f = t => t * t * (3 - 2 * t);
    return (alea(a, b) * (1 - f(u)) + alea(a + 1, b) * f(u)) * (1 - f(v)) + (alea(a, b + 1) * (1 - f(u)) + alea(a + 1, b + 1) * f(u)) * f(v);
  }

  // Prépare la zone utile de la photo et son masque (une fois par tracé).
  function preparer() {
    const { source, forme } = dc;
    let x1, y1, x2, y2;
    if (forme === 'libre') {
      const xs = dc.pts.map(p => p[0]), ys = dc.pts.map(p => p[1]);
      x1 = Math.min(...xs); x2 = Math.max(...xs); y1 = Math.min(...ys); y2 = Math.max(...ys);
      const marge = Math.max(x2 - x1, y2 - y1) * 0.09;
      x1 = Math.max(0, x1 - marge); y1 = Math.max(0, y1 - marge); x2 = Math.min(source.width, x2 + marge); y2 = Math.min(source.height, y2 + marge);
    } else {
      const t = dc.taille, l = forme === 'timbre' ? t * 0.8 : t * 1.16, h = t * 1.06;
      x1 = dc.cx - l / 2; x2 = dc.cx + l / 2; y1 = dc.cy - h / 2; y2 = dc.cy + h / 2;
    }
    const lw = x2 - x1, lh = y2 - y1, k = COTE / Math.max(lw, lh);
    const c = toile(lw * k, lh * k), ctx = c.getContext('2d');
    ctx.drawImage(source, -x1 * k, -y1 * k, source.width * k, source.height * k);
    const tracer = (cx, e) => {
      cx.beginPath();
      if (forme === 'libre') { dc.pts.forEach((p, i) => cx[i ? 'lineTo' : 'moveTo']((p[0] - x1) * e, (p[1] - y1) * e)); cx.closePath(); } else chemin(cx, forme, (dc.cx - x1) * e, (dc.cy - y1) * e, dc.taille * e);
      cx.fill();
    };
    const m = toile(c.width, c.height);
    tracer(m.getContext('2d'), k);
    const brut = m.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    dc.zone = c;
    dc.masqueTrace = new Float32Array(c.width * c.height);
    for (let i = 0; i < dc.masqueTrace.length; i++) dc.masqueTrace[i] = brut[i * 4 + 3] / 255;
    dc.masqueObjet = null;
    if (forme === 'libre') {
      const e = FIN / Math.max(c.width, c.height), petit = toile(c.width * e, c.height * e), pm = toile(petit.width, petit.height);
      const pc = petit.getContext('2d');
      pc.imageSmoothingQuality = 'high';
      pc.drawImage(c, 0, 0, petit.width, petit.height);
      pm.getContext('2d').drawImage(m, 0, 0, pm.width, pm.height);
      const ml = pm.getContext('2d').getImageData(0, 0, pm.width, pm.height).data, lasso = new Uint8Array(pm.width * pm.height);
      for (let i = 0; i < lasso.length; i++) lasso[i] = ml[i * 4 + 3] > 127 ? 1 : 0;
      const fin = suivreObjet(pc.getImageData(0, 0, petit.width, petit.height).data, lasso, petit.width, petit.height);
      if (fin) { // remis à l'échelle en douceur
        const g = new Float32Array(c.width * c.height), pw = petit.width, ph = petit.height;
        for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
          const u = borner((x + .5) * pw / c.width - .5, 0, pw - 1), v = borner((y + .5) * ph / c.height - .5, 0, ph - 1);
          const a = Math.floor(u), b = Math.floor(v), a2 = Math.min(pw - 1, a + 1), b2 = Math.min(ph - 1, b + 1), fu = u - a, fv = v - b;
          g[y * c.width + x] = (fin[b * pw + a] * (1 - fu) + fin[b * pw + a2] * fu) * (1 - fv) + (fin[b2 * pw + a] * (1 - fu) + fin[b2 * pw + a2] * fu) * fv;
        }
        dc.masqueObjet = flouBoite(flouBoite(g, c.width, c.height, 3), c.width, c.height, 2).map(v => adoucir(v, 0.46, 0.7));
      }
    }
    dc.masqueDroit = null;
    dc.contour = dc.masqueObjet ? 'objet' : 'trace';
  }

  function fabriquer() {
    const { zone, bord, effet, forme } = dc, zw = zone.width, zh = zone.height;
    if (dc.contour === 'droit' && !dc.masqueDroit) dc.masqueDroit = bordsDroits(dc.masqueObjet || dc.masqueTrace, zw, zh, zone);
    const masque = { objet: dc.masqueObjet, droit: dc.masqueDroit, trace: dc.masqueTrace }[dc.contour] || dc.masqueTrace;
    const timbre = forme === 'timbre';
    const R = bord === 'sans' && !timbre ? 0 : bord === 'dechire' ? 17 : 13, pad = timbre ? 34 : bord === 'dechire' ? 32 : R + 4;
    const w = zw + pad * 2, h = zh + pad * 2;
    const photo = zone.getContext('2d').getImageData(0, 0, zw, zh).data;
    const a = new Float32Array(w * h);
    for (let y = 0; y < zh; y++) for (let x = 0; x < zw; x++) a[(y + pad) * w + x + pad] = masque[y * zw + x];
    const d2 = distances(a.map(v => (v > 0.5 ? 1 : 0)), w, h);
    let dents = null;
    if (timbre) { // papier dentelé
      const t = toile(w, h), tc = t.getContext('2d'), m = 8;
      tc.fillRect(m, m, w - m * 2, h - m * 2);
      tc.globalCompositeOperation = 'destination-out';
      const nx = Math.round((w - m * 2) / 27), ny = Math.round((h - m * 2) / 27);
      const trou = (x, y) => { tc.beginPath(); tc.arc(x, y, 8, 0, 7); tc.fill(); };
      for (let i = 0; i <= nx; i++) { const x = m + i * (w - m * 2) / nx; trou(x, m); trou(x, h - m); }
      for (let i = 0; i <= ny; i++) { const y = m + i * (h - m * 2) / ny; trou(m, y); trou(w - m, y); }
      dents = tc.getImageData(0, 0, w, h).data;
    }
    const c = toile(w, h), ctx = c.getContext('2d'), sortie = ctx.createImageData(w, h), o = sortie.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, dist = Math.sqrt(d2[i]);
      const grain = (alea(x, y) - .5) * 2;
      // le papier sous la photo
      let papier;
      if (timbre) papier = dents[i * 4 + 3] / 255;
      else if (!R) papier = 0;
      else if (bord === 'dechire') papier = adoucir(R + (bruit(x / 16, y / 16) - .5) * 17 + (bruit(x / 5 + 40, y / 5) - .5) * 7 - dist, -0.8, 0.8);
      else papier = adoucir(R - dist, -0.9, 0.9);
      let pr = 255, pg = 253, pb = 247;
      if (bord === 'dechire' && !timbre) { const f = grain * 5 - borner(dist - 8, 0, 14) * 1.1; pr += f - 3; pg += f - 5; pb += f - 9; }
      // la photo
      let al = a[i], r = 0, g = 0, b = 0;
      if (al > 0) {
        const j = ((y - pad) * zw + x - pad) * 4;
        r = photo[j]; g = photo[j + 1]; b = photo[j + 2];
        if (effet === 'vieilli') {
          const l = 0.3 * r + 0.59 * g + 0.11 * b;
          r = (r * .48 + (l * 1.04 + 22) * .52) * .9 + 22; g = (g * .48 + (l * .95 + 10) * .52) * .9 + 16; b = (b * .48 + l * .76 * .52) * .88 + 14;
          const n = grain * 7 + (bruit(x / 46, y / 46) - .5) * 20; r += n; g += n; b += n;
        } else if (effet === 'imprime') {
          const l = 0.3 * r + 0.59 * g + 0.11 * b, n = grain * 11 + (bruit(x / 3, y / 3) - .5) * 13;
          r = l + (r - l) * .86; g = l + (g - l) * .86; b = l + (b - l) * .86;
          r = r * .93 + 15 + n; g = g * .93 + 14 + n; b = b * .93 + 11 + n;
        }
      }
      const total = al + papier * (1 - al);
      if (total <= 0) continue;
      o[i * 4] = (r * al + pr * papier * (1 - al)) / total;
      o[i * 4 + 1] = (g * al + pg * papier * (1 - al)) / total;
      o[i * 4 + 2] = (b * al + pb * papier * (1 - al)) / total;
      o[i * 4 + 3] = total * 255;
    }
    ctx.putImageData(sortie, 0, 0);
    // on rogne ce qui est vide
    let x1 = w, y1 = h, x2 = 0, y2 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (o[(y * w + x) * 4 + 3] > 8) { if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y; }
    if (x2 <= x1 || y2 <= y1) return c;
    const net = toile(x2 - x1 + 1, y2 - y1 + 1);
    net.getContext('2d').drawImage(c, -x1, -y1);
    return net;
  }

  /* ---------- ÉCRAN ---------- */
  function dessiner() {
    if (!dc) return;
    const zone = $('#dc-zone'), t = $('#dc-toile'), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = zone.clientWidth, h = zone.clientHeight;
    if (!w || !h) return;
    t.width = w * dpr; t.height = h * dpr; t.style.width = w + 'px'; t.style.height = h + 'px';
    const ctx = t.getContext('2d');
    ctx.scale(dpr, dpr);
    const im = dc.etape === 'resultat' ? dc.resultat : dc.source;
    const marge = dc.etape === 'resultat' ? 26 : 0;
    const k = Math.min((w - marge * 2) / im.width, (h - marge * 2) / im.height);
    const ox = (w - im.width * k) / 2, oy = (h - im.height * k) / 2;
    dc.vue = { k, ox, oy };
    ctx.imageSmoothingQuality = 'high';
    if (dc.etape === 'resultat') {
      ctx.shadowColor = 'rgba(40, 25, 15, .35)'; ctx.shadowBlur = 18 * dpr; ctx.shadowOffsetY = 8 * dpr;
      ctx.drawImage(im, ox, oy, im.width * k, im.height * k);
      return;
    }
    ctx.drawImage(im, ox, oy, im.width * k, im.height * k);
    const forme = dc.forme !== 'libre';
    if (!forme && dc.pts.length < 2) return;
    const tracer = () => {
      if (forme) { chemin(ctx, dc.forme, ox + dc.cx * k, oy + dc.cy * k, dc.taille * k); return; }
      ctx.beginPath();
      dc.pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](ox + p[0] * k, oy + p[1] * k));
    };
    if (forme) { // ce qui sera coupé s'assombrit
      ctx.save();
      ctx.fillStyle = 'rgba(28, 20, 16, .62)';
      ctx.fillRect(ox, oy, im.width * k, im.height * k);
      tracer(); ctx.clip();
      ctx.drawImage(im, ox, oy, im.width * k, im.height * k);
      ctx.restore();
    }
    ctx.lineJoin = ctx.lineCap = 'round';
    tracer(); ctx.strokeStyle = 'rgba(40, 25, 15, .55)'; ctx.lineWidth = 6; ctx.stroke();
    tracer(); ctx.strokeStyle = '#FFF8EA'; ctx.lineWidth = 3; ctx.setLineDash([9, 8]); ctx.stroke(); ctx.setLineDash([]);
  }

  const FORMES = [['libre', 'À main levée'], ['timbre', 'Timbre'], ['rond', 'Rond'], ['coeur', 'Cœur']];
  const choix = (attr, liste, actif) => `<div class="choix-ligne" role="radiogroup">${liste.map(([v, n]) => `<button type="button" role="radio" aria-checked="${v === actif}" class="${v === actif ? 'actif' : ''}" data-${attr}="${v}">${n}</button>`).join('')}</div>`;

  function etapeTracer() {
    dc.etape = 'tracer';
    dc.pts = [];
    const forme = dc.forme !== 'libre', petit = Math.min(dc.source.width, dc.source.height);
    $('#ecran-decoupe').classList.remove('resultat');
    $('#dc-consigne').textContent = forme ? 'Place la forme sur ton souvenir.' : 'Entoure ton souvenir du doigt, même à peu près.';
    $('#dc-bas').innerHTML = `${choix('forme', FORMES, dc.forme)}
      ${forme ? `<label class="dc-taille"><span>Taille</span><input type="range" id="dc-taille" min="25" max="100" value="${Math.round(dc.taille / petit * 100)}" aria-label="Taille de la forme"></label>
      <button class="bouton terracotta plein" id="dc-couper" type="button">Découper</button>` : ''}`;
    $('#dc-bas').querySelectorAll('[data-forme]').forEach(b => b.addEventListener('click', () => { dc.forme = b.dataset.forme; etapeTracer(); }));
    if (forme) {
      $('#dc-taille').addEventListener('input', e => { dc.taille = petit * Number(e.target.value) / 100; cadrer(); dessiner(); });
      $('#dc-couper').addEventListener('click', couper);
      cadrer();
    }
    dessiner();
  }
  function cadrer() { // la forme reste dans la photo
    const l = dc.forme === 'timbre' ? dc.taille * 0.4 : dc.taille / 2, h = dc.taille / 2;
    dc.cx = borner(dc.cx, Math.min(l, dc.source.width / 2), Math.max(dc.source.width - l, dc.source.width / 2));
    dc.cy = borner(dc.cy, Math.min(h, dc.source.height / 2), Math.max(dc.source.height - h, dc.source.height / 2));
  }

  function couper() {
    const ici = dc;
    $('#dc-consigne').textContent = 'Je découpe…';
    setTimeout(() => { // laisse le texte s'afficher avant le calcul
      if (dc !== ici) return;
      preparer();
      etapeResultat();
    }, 30);
  }

  function etapeResultat() {
    dc.etape = 'resultat';
    dc.resultat = fabriquer();
    $('#ecran-decoupe').classList.add('resultat');
    $('#dc-consigne').textContent = dc.forme === 'libre' && !dc.masqueObjet ? 'L’objet et le fond se ressemblent : j’ai gardé ton tracé.' : 'Et voilà, il est à toi.';
    const contours = [['objet', 'Suivre l’objet'], ['droit', 'Bords droits'], ['trace', 'Mon tracé']].filter(([v]) => v !== 'objet' || dc.masqueObjet);
    $('#dc-bas').innerHTML = `
      ${dc.forme === 'libre' ? choix('contour', contours, dc.contour) : ''}
      ${dc.forme === 'timbre' ? '' : choix('bord', [['blanc', 'Bord blanc'], ['dechire', 'Déchiré'], ['sans', 'Sans bord']], dc.bord)}
      ${choix('effet', [['naturel', 'Naturel'], ['vieilli', 'Vieilli'], ['imprime', 'Imprimé']], dc.effet)}
      <input class="dc-nom" id="dc-nom" type="text" maxlength="40" value="" aria-label="Nom du sticker">
      <div class="dc-actions"><button class="bouton contour" id="dc-refaire" type="button">Refaire</button><button class="bouton terracotta" id="dc-garder" type="button">Garder ce sticker</button></div>`;
    const nom = $('#dc-nom');
    nom.value = dc.nom;
    nom.addEventListener('input', () => { dc.nom = nom.value; });
    const brancher = (attr, f) => $('#dc-bas').querySelectorAll(`[data-${attr}]`).forEach(b => b.addEventListener('click', () => { f(b.dataset[attr]); etapeResultat(); }));
    brancher('contour', v => { dc.contour = v; });
    brancher('bord', v => { dc.bord = v; });
    brancher('effet', v => { dc.effet = v; });
    $('#dc-refaire').addEventListener('click', etapeTracer);
    $('#dc-garder').addEventListener('click', async e => {
      e.currentTarget.disabled = true;
      const ici = dc, c = dc.resultat;
      const blob = await new Promise(ok => c.toBlob(ok, 'image/webp', 0.9)); // Safari rend un PNG à la place, ça va aussi
      if (!blob || dc !== ici) return;
      dc = null;
      await ici.options.garder(blob, { nom: (ici.nom || '').trim() || ici.options.nom, forme: ici.forme, bord: ici.bord, ratio: c.height / c.width });
    });
    dessiner();
  }

  /* ---------- LE DOIGT ---------- */
  const t = $('#dc-toile');
  const versPhoto = e => { const r = t.getBoundingClientRect(), { k, ox, oy } = dc.vue; return [borner((e.clientX - r.left - ox) / k, 0, dc.source.width), borner((e.clientY - r.top - oy) / k, 0, dc.source.height)]; };
  let actif = null, prise = null;
  t.addEventListener('pointerdown', e => {
    if (!dc || dc.etape !== 'tracer' || actif !== null) return;
    e.preventDefault();
    actif = e.pointerId;
    try { t.setPointerCapture(actif); } catch { /* rien */ }
    const p = versPhoto(e);
    if (dc.forme === 'libre') dc.pts = [p]; else prise = [p[0] - dc.cx, p[1] - dc.cy];
    dessiner();
  });
  t.addEventListener('pointermove', e => {
    if (!dc || e.pointerId !== actif) return;
    const p = versPhoto(e);
    if (dc.forme === 'libre') {
      const d = dc.pts[dc.pts.length - 1];
      if (Math.hypot(p[0] - d[0], p[1] - d[1]) * dc.vue.k > 3) dc.pts.push(p);
    } else { dc.cx = p[0] - prise[0]; dc.cy = p[1] - prise[1]; cadrer(); }
    dessiner();
  });
  const lever = e => {
    if (e.pointerId !== actif) return;
    actif = null;
    if (!dc || dc.forme !== 'libre' || dc.etape !== 'tracer') return;
    let aire = 0;
    dc.pts.forEach((p, i) => { const q = dc.pts[(i + 1) % dc.pts.length]; aire += p[0] * q[1] - q[0] * p[1]; });
    if (e.type === 'pointercancel' || dc.pts.length < 8 || Math.abs(aire / 2) * dc.vue.k ** 2 < 1600) {
      dc.pts = [];
      $('#dc-consigne').textContent = 'Fais tout le tour de ton souvenir, sans lever le doigt.';
      dessiner();
      return;
    }
    couper();
  };
  t.addEventListener('pointerup', lever);
  t.addEventListener('pointercancel', lever);
  window.addEventListener('resize', () => { if (dc) dessiner(); });
  $('#dc-retour').addEventListener('click', () => {
    if (!dc) return;
    if (dc.etape === 'resultat') { etapeTracer(); return; }
    const o = dc.options;
    dc = null;
    o.annuler();
  });

  window.YORI_DECOUPE = {
    ouvrir(img, options) {
      const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
      const source = toile(img.naturalWidth * k, img.naturalHeight * k);
      source.getContext('2d').drawImage(img, 0, 0, source.width, source.height);
      actif = null;
      dc = { source, options, forme: 'libre', pts: [], cx: source.width / 2, cy: source.height / 2, taille: Math.min(source.width, source.height) * 0.7, bord: 'blanc', effet: 'naturel', contour: 'objet', nom: options.nom };
      etapeTracer();
    },
  };
})();
