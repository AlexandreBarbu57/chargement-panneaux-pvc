/* Calculs purs : aucune dépendance au navigateur, testés dans tests/calc.test.js */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./config.js"));
  else root.Calc = factory(root.CONFIG);
})(typeof self !== "undefined" ? self : this, function (CONFIG) {
  const EPS = 1e-6;

  // Accepte « 12,5 », « 1 200 », « 12.5 ». Renvoie null si vide, négatif ou illisible.
  function lireNombre(v) {
    if (typeof v === "number") return isFinite(v) && v > 0 ? v : null;
    const s = String(v == null ? "" : v).replace(/[\s  ]/g, "").replace(",", ".");
    if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
    const n = Number(s);
    return n > 0 ? n : null;
  }

  const surfacePanneau = (longueur, largeur) => (longueur * largeur) / 1e6;
  const m2DepuisPanneaux = (longueur, largeur, nombre) => (longueur * largeur * nombre) / 1e6;

  // Si la surface ne tombe pas juste, on arrondit au panneau supérieur.
  function panneauxDepuisM2(longueur, largeur, m2) {
    const exact = m2 / surfacePanneau(longueur, largeur);
    const proche = Math.round(exact);
    const juste = proche >= 1 && Math.abs(exact - proche) <= CONFIG.toleranceM2;
    return { exact, juste, nombre: juste ? proche : Math.ceil(exact) };
  }

  function calculLigne(ligne) {
    const epaisseur = lireNombre(ligne.ep === "autre" ? ligne.epAutre : ligne.ep);
    let nombre = null, exact = null, juste = true, erreur = null;
    if (ligne.mode === "m2") {
      const L = lireNombre(ligne.longueur), l = lireNombre(ligne.largeur), m2 = lireNombre(ligne.m2);
      if (L && l && m2) ({ nombre, exact, juste } = panneauxDepuisM2(L, l, m2));
    } else {
      nombre = lireNombre(ligne.nombre);
      if (nombre && !Number.isInteger(nombre)) { nombre = null; erreur = "Le nombre de panneaux doit être entier."; }
    }
    const complete = !!(epaisseur && nombre);
    const hauteur = complete ? Math.round(epaisseur * nombre * 100) / 100 : 0;
    const largeur = lireNombre(ligne.largeurPanneau) || CONFIG.largeurDefaut;
    return { epaisseur, nombre, exact, juste, erreur, complete, hauteur, largeur };
  }

  function calculCommande(commande) {
    const lignes = commande.lignes.map(calculLigne);
    const hauteur = Math.round(lignes.reduce((t, l) => t + l.hauteur, 0) * 100) / 100;
    const panneaux = lignes.reduce((t, l) => t + (l.complete ? l.nombre : 0), 0);
    const largeur = Math.max(0, ...lignes.filter(l => l.complete).map(l => l.largeur));
    return { lignes, hauteur, panneaux, largeur, complete: lignes.every(l => l.complete) };
  }

  /*
   * Répartit les commandes sur 2 piles de palettes (0 = gauche, 1 = droite).
   * - une commande n'est jamais coupée : elle est entière sur une palette ;
   * - une palette porte au maximum « capacite » mm de panneaux ;
   * - une pile (palettes bois comprises) ne dépasse pas « hauteurMax » ;
   * - les deux piles tiennent côte à côte dans « largeurMax » (une pile a la largeur de ses panneaux les plus larges) ;
   * - le nombre de palettes par pile est libre, les plus larges en bas.
   * commandes : [{ id, hauteur, largeur, cote }] (cote : 0 ou 1 si imposé, sinon null)
   * Les commandes sont acceptées dans l'ordre de saisie : une nouvelle commande ne fait jamais
   * sortir une commande précédente, mais les palettes peuvent être réorganisées pour lui faire place.
   * Ensuite, on utilise le moins de palettes possible.
   */
  function repartir(commandes, options) {
    const o = options || {};
    const cap = o.capacite || CONFIG.hauteurMaxPanneaux;
    const bois = o.bois || CONFIG.hauteurPaletteBois;
    const hMax = o.hauteurMax || CONFIG.hauteurMaxChargement;
    const limite = o.limite || 400000, limiteEssai = o.limiteEssai || 40000;
    const lMax = o.largeurMax || CONFIG.remorque.largeur;
    const large = c => c.largeur || CONFIG.largeurDefaut;
    const refus = {}, liste = [];

    for (const c of commandes) {
      if (!(c.hauteur > 0)) continue;
      if (c.hauteur > cap + EPS || c.hauteur + bois > hMax + EPS) refus[c.id] = "trop-haute";
      else if (large(c) > lMax + EPS) refus[c.id] = "largeur";
      else liste.push(c);
    }

    // État courant : liste de palettes { cote, charge, rangs } et hauteur des 2 piles
    let pals = [], haut = [0, 0], larg = [0, 0];
    const admet = (c, cote) => (c.cote == null || c.cote === cote) && Math.max(larg[cote], large(c)) + larg[1 - cote] <= lMax + EPS;
    const accepte = (p, c) => admet(c, p.cote) && p.charge + c.hauteur <= cap + EPS && haut[p.cote] + c.hauteur <= hMax + EPS;
    const ouvrable = (c, cote) => admet(c, cote) && haut[cote] + bois + c.hauteur <= hMax + EPS;
    const copie = l => l.map(p => ({ cote: p.cote, charge: p.charge, rangs: p.rangs.slice() }));
    const minPalettes = rangs => Math.ceil(rangs.reduce((t, i) => t + liste[i].hauteur, 0) / cap - EPS);

    // Cherche une répartition de toutes les commandes « rangs » en moins de « borne » palettes.
    // premier : s'arrête à la première trouvée, sinon continue jusqu'à la meilleure.
    function chercher(rangs, borne, premier, max) {
      const ordre = rangs.slice().sort((a, b) => liste[b].hauteur - liste[a].hauteur || a - b);
      const coteLibre = rangs.every(i => liste[i].cote == null), mini = minPalettes(rangs);
      const avant = [pals, haut, larg];
      let trouvee = null, noeuds = 0, fini = false;
      pals = []; haut = [0, 0]; larg = [0, 0];
      (function explorer(k) {
        if (fini || pals.length >= borne) return;
        if (noeuds++ > max) { fini = true; return; }
        if (k === ordre.length) {
          trouvee = copie(pals); borne = pals.length;
          if (premier || borne <= mini) fini = true;
          return;
        }
        const i = ordre[k], c = liste[i], vues = [];
        for (const p of pals.slice()) {
          if (!accepte(p, c) || vues.some(v => v.cote === p.cote && Math.abs(v.charge - p.charge) < EPS)) continue;
          vues.push({ cote: p.cote, charge: p.charge });
          const l = larg[p.cote];
          p.charge += c.hauteur; haut[p.cote] += c.hauteur; p.rangs.push(i); larg[p.cote] = Math.max(l, large(c));
          explorer(k + 1);
          p.charge -= c.hauteur; haut[p.cote] -= c.hauteur; p.rangs.pop(); larg[p.cote] = l;
        }
        for (const cote of [0, 1]) {
          if (!ouvrable(c, cote) || (cote === 1 && coteLibre && !pals.length)) continue;
          const l = larg[cote];
          pals.push({ cote, charge: c.hauteur, rangs: [i] }); haut[cote] += bois + c.hauteur; larg[cote] = Math.max(l, large(c));
          explorer(k + 1);
          pals.pop(); haut[cote] -= bois + c.hauteur; larg[cote] = l;
        }
      })(0);
      [pals, haut, larg] = avant;
      return trouvee;
    }

    // Une par une, dans l'ordre de saisie
    const acceptees = [];
    let amelioree = false;
    liste.forEach((c, i) => {
      // Sans rien bouger : première palette qui convient, sinon nouvelle palette sur la pile la plus basse
      let p = pals.find(x => accepte(x, c));
      if (!p) {
        const cote = (haut[0] <= haut[1] + EPS ? [0, 1] : [1, 0]).find(k => ouvrable(c, k));
        if (cote !== undefined) {
          p = { cote, charge: 0, rangs: [] };
          pals.push(p); haut[cote] += bois;
        }
      }
      if (p) {
        p.charge += c.hauteur; haut[p.cote] += c.hauteur; p.rangs.push(i);
        larg[p.cote] = Math.max(larg[p.cote], large(c));
        acceptees.push(i);
        return;
      }
      // Sinon en réorganisant tout, si le volume total le permet
      const essai = acceptees.concat(i);
      const hauteur = essai.reduce((t, k) => t + liste[k].hauteur, 0) + minPalettes(essai) * bois;
      const s = hauteur <= 2 * hMax + EPS ? chercher(essai, Infinity, true, limiteEssai) : null;
      if (!s) return;
      pals = s; haut = [0, 0]; larg = [0, 0]; amelioree = true;
      for (const x of pals) {
        haut[x.cote] += bois + x.charge;
        larg[x.cote] = Math.max(larg[x.cote], ...x.rangs.map(k => large(liste[k])));
      }
      acceptees.push(i);
    });
    let solution = copie(pals);

    // Puis le moins de palettes possible pour les commandes acceptées
    if (solution.length > minPalettes(acceptees)) {
      const s = chercher(acceptees, solution.length, false, limite);
      if (s) { solution = s; amelioree = true; }
    }

    // De bas en haut : les plus larges d'abord, puis l'ordre de saisie. Pareil pour les commandes d'une palette.
    for (const p of solution) {
      p.rangs.sort((a, b) => large(liste[b]) - large(liste[a]) || a - b);
      p.largeur = large(liste[p.rangs[0]]);
      p.premier = Math.min(...p.rangs);
    }
    solution.sort((a, b) => a.premier - b.premier);
    if (amelioree) equilibrer(solution, liste, bois, hMax, lMax);
    solution.sort((a, b) => b.largeur - a.largeur || a.premier - b.premier);

    const piles = [0, 1].map(cote => solution.filter(p => p.cote === cote).map(p => ({
      charge: Math.round(p.charge * 100) / 100, largeur: p.largeur, ids: p.rangs.map(i => liste[i].id)
    })));
    const largeurs = piles.map(pile => Math.max(0, ...pile.map(p => p.largeur)));
    const affectation = {};
    piles.forEach((pile, cote) => pile.forEach((p, niveau) => p.ids.forEach(id => { affectation[id] = { cote, niveau }; })));
    const exclues = liste.filter(c => !affectation[c.id]);
    // La largeur est en cause si la commande passerait sans cette limite
    const sansLargeur = exclues.length && lMax !== Infinity ? repartir(commandes, Object.assign({}, o, { largeurMax: Infinity })) : null;
    for (const c of exclues) refus[c.id] = sansLargeur && sansLargeur.affectation[c.id] ? "largeur" : c.cote == null ? "plus-de-place" : "cote-impose";
    const hauteurs = piles.map(pile => Math.round(pile.reduce((t, p) => t + bois + p.charge, 0) * 100) / 100);
    return { affectation, refus, piles, hauteurs, largeurs };
  }

  // Répartit les palettes déjà composées pour que les deux piles soient de hauteur proche
  function equilibrer(pals, liste, bois, hMax, lMax) {
    if (pals.length > 12) return;
    const impose = pals.map(p => { const c = p.rangs.map(i => liste[i]).find(x => x.cote != null); return c ? c.cote : null; });
    let choix = null, mini = Infinity;
    for (let m = 0; m < 1 << pals.length; m++) {
      const h = [0, 0], w = [0, 0];
      let ok = true;
      pals.forEach((p, i) => {
        const k = (m >> i) & 1;
        if (impose[i] != null && impose[i] !== k) ok = false;
        h[k] += bois + p.charge; w[k] = Math.max(w[k], p.largeur);
      });
      const max = Math.max(h[0], h[1]);
      if (ok && w[0] + w[1] <= lMax + EPS && max <= hMax + EPS && max < mini - EPS) { mini = max; choix = m; }
    }
    if (choix != null) pals.forEach((p, i) => { p.cote = (choix >> i) & 1; });
  }

  return { lireNombre, surfacePanneau, m2DepuisPanneaux, panneauxDepuisM2, calculLigne, calculCommande, repartir };
});
