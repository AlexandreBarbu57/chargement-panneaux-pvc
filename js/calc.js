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
   * Répartit les commandes sur les palettes. Une commande n'est jamais coupée.
   * commandes : [{ id, hauteur, palette }] (palette : 0..n-1 si imposée, sinon null)
   * Priorités : 1. charger le plus de commandes, 2. utiliser le moins de palettes,
   * 3. charger la plus grande hauteur, 4. garder l'ordre de saisie.
   */
  function repartir(commandes, options) {
    const cap = (options && options.capacite) || CONFIG.hauteurMaxPanneaux;
    const nb = (options && options.palettes) || CONFIG.nombrePalettes;
    const limite = (options && options.limite) || 200000;
    const charge = new Array(nb).fill(0);
    const affectation = {}, refus = {};
    const auto = [];

    for (const c of commandes) {
      if (!(c.hauteur > 0)) continue;
      if (c.hauteur > cap + EPS) refus[c.id] = "trop-haute";
      else if (c.palette != null) {
        if (charge[c.palette] + c.hauteur <= cap + EPS) {
          charge[c.palette] += c.hauteur;
          affectation[c.id] = c.palette;
        } else refus[c.id] = "palette-imposee";
      } else auto.push(c);
    }

    const note = (choix, ch) => {
      let restantes = 0, hauteur = 0;
      choix.forEach((p, i) => { if (p < 0) restantes++; else hauteur += auto[i].hauteur; });
      return [restantes, ch.filter(x => x > EPS).length, -hauteur];
    };
    const meilleur = (a, b) => {
      for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > EPS) return a[i] < b[i];
      return false;
    };

    // Départ : première palette qui convient, dans l'ordre de saisie.
    const ch0 = charge.slice();
    let solution = auto.map(c => {
      const p = ch0.findIndex(x => x + c.hauteur <= cap + EPS);
      if (p >= 0) ch0[p] += c.hauteur;
      return p;
    });
    let score = note(solution, ch0);

    // Puis recherche d'une meilleure répartition, du plus haut au plus petit.
    const total = charge.concat(auto.map(c => c.hauteur)).reduce((a, b) => a + b, 0);
    const minPalettes = Math.max(Math.ceil(total / cap - EPS), charge.filter(x => x > EPS).length);
    const ideal = s => s[0] === 0 && s[1] <= minPalettes;
    const ordre = auto.map((_, i) => i).sort((a, b) => auto[b].hauteur - auto[a].hauteur || a - b);
    const choix = new Array(auto.length).fill(-1);
    const ch = charge.slice();
    let noeuds = 0;

    (function explorer(k, restantes) {
      if (ideal(score) || noeuds++ > limite || restantes > score[0]) return;
      if (k === ordre.length) {
        const s = note(choix, ch);
        if (meilleur(s, score)) { score = s; solution = choix.slice(); }
        return;
      }
      const i = ordre[k], h = auto[i].hauteur, vues = [];
      for (let p = 0; p < nb; p++) {
        if (ch[p] + h > cap + EPS || vues.some(v => Math.abs(v - ch[p]) < EPS)) continue;
        vues.push(ch[p]);
        const avant = ch[p];
        ch[p] += h; choix[i] = p;
        explorer(k + 1, restantes);
        ch[p] = avant; choix[i] = -1;
      }
      explorer(k + 1, restantes + 1);
    })(0, 0);

    auto.forEach((c, i) => {
      if (solution[i] < 0) refus[c.id] = "plus-de-place";
      else { affectation[c.id] = solution[i]; charge[solution[i]] += c.hauteur; }
    });
    return { affectation, refus, charge: charge.map(x => Math.round(x * 100) / 100) };
  }

  return { lireNombre, surfacePanneau, m2DepuisPanneaux, panneauxDepuisM2, calculLigne, calculCommande, repartir };
});
