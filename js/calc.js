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
    return { epaisseur, nombre, exact, juste, erreur, complete, hauteur };
  }

  function calculCommande(commande) {
    const lignes = commande.lignes.map(calculLigne);
    const hauteur = Math.round(lignes.reduce((t, l) => t + l.hauteur, 0) * 100) / 100;
    const panneaux = lignes.reduce((t, l) => t + (l.complete ? l.nombre : 0), 0);
    return { lignes, hauteur, panneaux, complete: lignes.every(l => l.complete) };
  }

  /*
   * Répartit les commandes sur 2 piles de palettes (0 = gauche, 1 = droite).
   * - une commande n'est jamais coupée : elle est entière sur une palette ;
   * - une palette porte au maximum « capacite » mm de panneaux ;
   * - une pile (palettes bois comprises) ne dépasse pas « hauteurMax » ;
   * - le nombre de palettes par pile est libre.
   * commandes : [{ id, hauteur, cote }] (cote : 0 ou 1 si imposé, sinon null)
   * Priorités : 1. charger le plus de commandes, 2. utiliser le moins de palettes,
   * 3. charger la plus grande hauteur, 4. garder l'ordre de saisie.
   */
  function repartir(commandes, options) {
    const o = options || {};
    const cap = o.capacite || CONFIG.hauteurMaxPanneaux;
    const bois = o.bois || CONFIG.hauteurPaletteBois;
    const hMax = o.hauteurMax || CONFIG.hauteurMaxChargement;
    const limite = o.limite || 400000;
    const refus = {}, liste = [];

    for (const c of commandes) {
      if (!(c.hauteur > 0)) continue;
      if (c.hauteur > cap + EPS || c.hauteur + bois > hMax + EPS) refus[c.id] = "trop-haute";
      else liste.push(c);
    }

    // État courant : liste de palettes { cote, charge, rangs } et hauteur des 2 piles
    let pals = [], haut = [0, 0];
    const admet = (c, cote) => c.cote == null || c.cote === cote;
    const accepte = (p, c) => admet(c, p.cote) && p.charge + c.hauteur <= cap + EPS && haut[p.cote] + c.hauteur <= hMax + EPS;
    const ouvrable = (c, cote) => admet(c, cote) && haut[cote] + bois + c.hauteur <= hMax + EPS;
    const copie = () => pals.map(p => ({ cote: p.cote, charge: p.charge, rangs: p.rangs.slice() }));
    const note = () => {
      const charges = pals.reduce((t, p) => t + p.rangs.length, 0);
      return [liste.length - charges, pals.length, -pals.reduce((t, p) => t + p.charge, 0)];
    };
    const meilleur = (a, b) => {
      for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > EPS) return a[i] < b[i];
      return false;
    };

    // Départ : dans l'ordre de saisie, première palette qui convient, sinon nouvelle palette sur la pile la plus basse
    liste.forEach((c, i) => {
      let p = pals.find(x => accepte(x, c));
      if (!p) {
        const cote = (haut[0] <= haut[1] + EPS ? [0, 1] : [1, 0]).find(k => ouvrable(c, k));
        if (cote === undefined) return;
        p = { cote, charge: 0, rangs: [] };
        pals.push(p); haut[cote] += bois;
      }
      p.charge += c.hauteur; haut[p.cote] += c.hauteur; p.rangs.push(i);
    });
    let solution = copie(), score = note(), amelioree = false;

    // Puis recherche d'une meilleure répartition, de la commande la plus haute à la plus petite
    const total = liste.reduce((t, c) => t + c.hauteur, 0);
    const minPalettes = Math.ceil(total / cap - EPS);
    const ordre = liste.map((_, i) => i).sort((a, b) => liste[b].hauteur - liste[a].hauteur || a - b);
    const coteLibre = liste.every(c => c.cote == null);
    let noeuds = 0;
    pals = []; haut = [0, 0];

    (function explorer(k, restantes) {
      if ((score[0] === 0 && score[1] <= minPalettes) || noeuds++ > limite) return;
      if (restantes > score[0]) return;
      if (restantes === score[0] && (pals.length > score[1] || (restantes === 0 && pals.length === score[1]))) return;
      if (k === ordre.length) {
        const s = note();
        if (meilleur(s, score)) { score = s; solution = copie(); amelioree = true; }
        return;
      }
      const i = ordre[k], c = liste[i], vues = [];
      for (const p of pals.slice()) {
        if (!accepte(p, c) || vues.some(v => v.cote === p.cote && Math.abs(v.charge - p.charge) < EPS)) continue;
        vues.push({ cote: p.cote, charge: p.charge });
        p.charge += c.hauteur; haut[p.cote] += c.hauteur; p.rangs.push(i);
        explorer(k + 1, restantes);
        p.charge -= c.hauteur; haut[p.cote] -= c.hauteur; p.rangs.pop();
      }
      for (const cote of [0, 1]) {
        if (!ouvrable(c, cote) || (cote === 1 && coteLibre && !pals.length)) continue;
        pals.push({ cote, charge: c.hauteur, rangs: [i] }); haut[cote] += bois + c.hauteur;
        explorer(k + 1, restantes);
        pals.pop(); haut[cote] -= bois + c.hauteur;
      }
      explorer(k + 1, restantes + 1);
    })(0, 0);

    // Les palettes suivent l'ordre de saisie, de bas en haut
    for (const p of solution) p.rangs.sort((a, b) => a - b);
    solution.sort((a, b) => a.rangs[0] - b.rangs[0]);
    if (amelioree) equilibrer(solution, liste, bois, hMax);

    const piles = [0, 1].map(cote => solution.filter(p => p.cote === cote).map(p => ({
      charge: Math.round(p.charge * 100) / 100, ids: p.rangs.map(i => liste[i].id)
    })));
    const affectation = {};
    piles.forEach((pile, cote) => pile.forEach((p, niveau) => p.ids.forEach(id => { affectation[id] = { cote, niveau }; })));
    for (const c of liste) if (!affectation[c.id]) refus[c.id] = c.cote == null ? "plus-de-place" : "cote-impose";
    const hauteurs = piles.map(pile => Math.round(pile.reduce((t, p) => t + bois + p.charge, 0) * 100) / 100);
    return { affectation, refus, piles, hauteurs };
  }

  // Répartit les palettes déjà composées pour que les deux piles soient de hauteur proche
  function equilibrer(pals, liste, bois, hMax) {
    if (pals.length > 12) return;
    const impose = pals.map(p => { const c = p.rangs.map(i => liste[i]).find(x => x.cote != null); return c ? c.cote : null; });
    let choix = null, mini = Infinity;
    for (let m = 0; m < 1 << pals.length; m++) {
      const h = [0, 0];
      let ok = true;
      pals.forEach((p, i) => { const k = (m >> i) & 1; if (impose[i] != null && impose[i] !== k) ok = false; h[k] += bois + p.charge; });
      const max = Math.max(h[0], h[1]);
      if (ok && max <= hMax + EPS && max < mini - EPS) { mini = max; choix = m; }
    }
    if (choix != null) pals.forEach((p, i) => { p.cote = (choix >> i) & 1; });
  }

  return { lireNombre, surfacePanneau, m2DepuisPanneaux, panneauxDepuisM2, calculLigne, calculCommande, repartir };
});
