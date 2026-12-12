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

  // Surface d'un panneau arrondie à 2 décimales, toujours au supérieur (6,2525 donne 6,26),
  // puis multipliée par le nombre. La marge évite qu'une surface juste (3,45) passe à 3,46.
  const arrondiDec = (x, d) => Math.round((x + 1e-9) * 10 ** d) / 10 ** d;
  const auSuperieur = (x, d) => Math.ceil(x * 10 ** d - 1e-6) / 10 ** d;
  const surfacePanneau = (longueur, largeur) => auSuperieur((longueur * largeur) / 1e6, CONFIG.decimalesSurface);
  const m2DepuisPanneaux = (longueur, largeur, nombre) => arrondiDec(surfacePanneau(longueur, largeur) * nombre, CONFIG.decimalesSurface);

  // Si la surface ne tombe pas juste, on arrondit au panneau supérieur.
  function panneauxDepuisM2(longueur, largeur, m2) {
    const surface = surfacePanneau(longueur, largeur);
    if (!(surface > 0)) return { exact: null, juste: false, nombre: null };
    const exact = m2 / surface;
    const proche = Math.round(exact);
    const juste = proche >= 1 && Math.abs(exact - proche) <= CONFIG.toleranceM2;
    return { exact, juste, nombre: juste ? proche : Math.ceil(exact - 1e-9) };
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

  // Hauteur de panneaux maximum dans le camion : 2 piles, avec le nombre de palettes qui en laisse le plus.
  // Par défaut : 2 x 2540 - 4 palettes de 150 = 4 x 1120 = 4480 mm
  function capaciteCamion() {
    const { hauteurMaxPanneaux: cap, hauteurPaletteBois: bois, hauteurMaxChargement: hMax } = CONFIG;
    let pile = 0;
    for (let k = 1; k * bois < hMax; k++) pile = Math.max(pile, Math.min(k * cap, hMax - k * bois));
    return 2 * pile;
  }

  const arrondir = x => Math.round(x * 100) / 100;

  // Regroupe des morceaux de lignes en une partie de commande (les plus larges d'abord)
  function partie(morceaux) {
    const lignes = morceaux.map(l => Object.assign({}, l, { hauteur: arrondir(l.epaisseur * l.nombre) }));
    return {
      lignes: lignes.sort((a, b) => b.largeur - a.largeur),
      hauteur: arrondir(lignes.reduce((t, l) => t + l.hauteur, 0)),
      largeur: Math.max(...lignes.map(l => l.largeur))
    };
  }

  // Remplit les palettes l'une après l'autre, dans l'ordre des lignes, par panneaux entiers
  function decouperSuite(lignes, max) {
    const parties = [];
    let courante = [], reste = max;
    for (const l of lignes) {
      let n = l.nombre;
      while (n > 0) {
        const k = Math.min(n, Math.floor((reste + EPS) / l.epaisseur));
        if (k > 0) { courante.push(Object.assign({}, l, { nombre: k })); reste -= k * l.epaisseur; n -= k; }
        if (n > 0) {
          if (!courante.length) return null; // un seul panneau dépasse la limite
          parties.push(courante); courante = []; reste = max;
        }
      }
    }
    if (courante.length) parties.push(courante);
    return parties.map(partie);
  }

  // Garde les lignes entières autant que possible, seules les lignes trop hautes sont coupées
  function decouperLignes(lignes, max) {
    const morceaux = [], parties = [];
    for (const l of lignes) {
      const k = Math.floor((max + EPS) / l.epaisseur);
      if (!k) return null;
      for (let n = l.nombre; n > 0; n -= k) morceaux.push(Object.assign({}, l, { nombre: Math.min(n, k) }));
    }
    const h = m => m.epaisseur * m.nombre;
    for (const m of morceaux.sort((a, b) => h(b) - h(a))) {
      const p = parties.find(x => x.reduce((t, y) => t + h(y), 0) + h(m) <= max + EPS);
      if (p) p.push(m); else parties.push([m]);
    }
    return parties.map(partie);
  }

  // Découpes possibles d'une commande trop haute, de la préférée à la dernière
  function decoupes(lignes, max) {
    const suite = decouperSuite(lignes, max), entieres = decouperLignes(lignes, max);
    if (!suite) return [];
    const n = Math.min(suite.length, entieres.length);
    const total = lignes.reduce((t, l) => t + l.epaisseur * l.nombre, 0), ep = Math.max(...lignes.map(l => l.epaisseur));
    const liste = [entieres.length === n ? entieres : suite, suite];
    // Parties de hauteur proche : utiles quand il ne reste que des emplacements moyens
    for (const k of [n, n + 1]) liste.push(decouperSuite(lignes, Math.min(max, total / k + ep)));
    const vues = [];
    return liste.filter(d => {
      const cle = d && JSON.stringify(d);
      if (!d || d.length > n + 1 || vues.includes(cle)) return false;
      vues.push(cle);
      return true;
    });
  }

  /*
   * Répartit les commandes sur 2 piles de palettes (0 = gauche, 1 = droite).
   * - une commande qui tient sur une palette y reste entière ; une commande plus haute que « capacite »
   *   est scindée par panneaux entiers sur plusieurs palettes, et chargée en totalité ou pas du tout ;
   * - une palette porte au maximum « capacite » mm de panneaux ;
   * - une pile (palettes bois comprises) ne dépasse pas « hauteurMax » ;
   * - les deux piles tiennent côte à côte dans « largeurMax » (une pile a la largeur de ses panneaux les plus larges) ;
   * - le nombre de palettes par pile est libre, les plus larges en bas.
   * commandes : [{ id, hauteur, largeur, cote, lignes }] (cote : 0 ou 1 si imposé, sinon null)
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
    const refus = {}, candidates = [], liste = [];

    for (const c of commandes) {
      if (!(c.hauteur > 0)) continue;
      if (large(c) > lMax + EPS) { refus[c.id] = "largeur"; continue; }
      const max = Math.min(cap, hMax - bois);
      const d = c.hauteur <= max + EPS ? [[{ hauteur: c.hauteur, largeur: large(c), lignes: c.lignes }]]
        : c.lignes ? decoupes(c.lignes, max) : [];
      if (!d.length || c.hauteur + Math.ceil(c.hauteur / cap - EPS) * bois > 2 * hMax + EPS) refus[c.id] = "trop-haute";
      else candidates.push({ c, decoupes: d });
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

    // Sans rien bouger : première palette qui convient, sinon nouvelle palette sur la pile la plus basse
    function poser(i) {
      const c = liste[i];
      let p = pals.find(x => accepte(x, c));
      if (!p) {
        const cote = (haut[0] <= haut[1] + EPS ? [0, 1] : [1, 0]).find(k => ouvrable(c, k));
        if (cote === undefined) return false;
        p = { cote, charge: 0, rangs: [] };
        pals.push(p); haut[cote] += bois;
      }
      p.charge += c.hauteur; haut[p.cote] += c.hauteur; p.rangs.push(i);
      larg[p.cote] = Math.max(larg[p.cote], large(c));
      return true;
    }

    // Une par une, dans l'ordre de saisie
    let acceptees = [], amelioree = false;
    for (const { c, decoupes: essais } of candidates) {
      const debut = liste.length;
      for (const reorganiser of [false, true]) {
        for (const parties of essais) {
          parties.forEach((p, k) => liste.push(Object.assign({ id: c.id, cote: c.cote, partie: k }, p)));
          const rangs = parties.map((_, k) => debut + k), essai = acceptees.concat(rangs);
          if (!reorganiser) {
            const avant = [copie(pals), haut.slice(), larg.slice()];
            if (rangs.every(poser)) { acceptees = essai; break; }
            [pals, haut, larg] = avant;
          } else {
            const hauteur = essai.reduce((t, k) => t + liste[k].hauteur, 0) + minPalettes(essai) * bois;
            const s = hauteur <= 2 * hMax + EPS ? chercher(essai, Infinity, true, limiteEssai) : null;
            if (s) {
              pals = s; haut = [0, 0]; larg = [0, 0]; amelioree = true; acceptees = essai;
              for (const x of pals) {
                haut[x.cote] += bois + x.charge;
                larg[x.cote] = Math.max(larg[x.cote], ...x.rangs.map(k => large(liste[k])));
              }
              break;
            }
          }
          liste.length = debut;
        }
        if (liste.length > debut) break;
      }
    }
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
      charge: Math.round(p.charge * 100) / 100, largeur: p.largeur,
      parts: p.rangs.map(i => ({ id: liste[i].id, partie: liste[i].partie, hauteur: liste[i].hauteur, lignes: liste[i].lignes }))
    })));
    const largeurs = piles.map(pile => Math.max(0, ...pile.map(p => p.largeur)));
    const affectation = {};
    piles.forEach((pile, cote) => pile.forEach((p, niveau) => p.parts.forEach(x => {
      (affectation[x.id] = affectation[x.id] || []).push({ cote, niveau, partie: x.partie, hauteur: x.hauteur, lignes: x.lignes });
    })));
    for (const id in affectation) affectation[id].sort((a, b) => a.partie - b.partie);
    const exclues = candidates.map(x => x.c).filter(c => !affectation[c.id]);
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

  return { lireNombre, surfacePanneau, m2DepuisPanneaux, panneauxDepuisM2, calculLigne, calculCommande, capaciteCamion, decoupes, repartir };
});
