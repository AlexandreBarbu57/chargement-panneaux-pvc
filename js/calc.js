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
    const longueur = lireNombre(ligne.longueur);
    return { epaisseur, nombre, exact, juste, erreur, complete, hauteur, largeur, longueur };
  }

  function calculCommande(commande) {
    const lignes = commande.lignes.map(calculLigne);
    const hauteur = Math.round(lignes.reduce((t, l) => t + l.hauteur, 0) * 100) / 100;
    const panneaux = lignes.reduce((t, l) => t + (l.complete ? l.nombre : 0), 0);
    const completes = lignes.filter(l => l.complete);
    const largeur = Math.max(0, ...completes.map(l => l.largeur));
    // Longueur des panneaux : connue seulement si elle est saisie sur toutes les lignes
    const longueur = completes.length && completes.every(l => l.longueur) ? Math.max(...completes.map(l => l.longueur)) : null;
    return { lignes, hauteur, panneaux, largeur, longueur, complete: lignes.every(l => l.complete) };
  }

  /*
   * Emplacements d'un chargement (camion + palettes fer). Longueurs le long du camion depuis l'avant.
   * piles : [{ id, nom, court, sens ("long" | "travers" | "fers"), hMax, base, longueurMax, longueurRequise,
   *            groupe, voie, x0, x1 }]
   * groupes : piles qui se partagent une dimension : la somme de leurs largeurs de palette ne dépasse pas « max »
   *   (côte à côte dans la largeur du camion, ou à la suite dans la longueur libre pour les piles en travers).
   */
  function plan(id) {
    const cle = CONFIG.chargements[id] ? id : CONFIG.chargementDefaut, ch = CONFIG.chargements[cle];
    const cam = CONFIG.camions[ch.camion], F = CONFIG.fer;
    const debut = ch.fersAvant ? F.longueur : 0, fin = ch.fersArriere ? cam.longueur - F.longueur : cam.longueur;
    const libre = Math.max(0, fin - debut), mini = Math.min(...CONFIG.largeursPanneaux);
    const piles = [], groupes = [];
    const cotes = (sens, prefixe, nomBase, hMax, base, x0, x1, longueurMax) => {
      const g = groupes.push({ piles: [], max: cam.largeur, sens }) - 1;
      ["gauche", "droite"].forEach((cote, voie) => {
        groupes[g].piles.push(piles.length);
        piles.push({ id: prefixe + cote[0], court: (prefixe + cote[0]).toUpperCase(), nom: nomBase + cote, sens, hMax, base, x0, x1,
          longueurMax, longueurRequise: false, groupe: g, voie });
      });
    };
    if (!ch.fersArriere && libre >= CONFIG.paletteBois.longueur) {
      cotes("long", "", "", CONFIG.hauteurMaxChargement, 0, debut, fin, libre);
      piles.forEach(p => { p.nom = p.nom[0].toUpperCase() + p.nom.slice(1); });
    } else if (libre >= mini) {
      const n = Math.floor(libre / mini), g = groupes.push({ piles: [], max: libre, sens: "travers" }) - 1;
      for (let k = 0; k < n; k++) {
        const lettre = n > 1 ? "ABCDEFGH"[k] : "";
        groupes[g].piles.push(piles.length);
        piles.push({ id: "t" + lettre.toLowerCase(), court: "T" + lettre, nom: "En travers" + (lettre ? " " + lettre : ""), sens: "travers",
          hMax: CONFIG.hauteurMaxChargement, base: 0, x0: debut, x1: fin, longueurMax: cam.largeur, longueurRequise: true, groupe: g, voie: k });
      }
    }
    if (ch.fersArriere && ch.surFers) {
      const base = ch.fersArriere * F.hauteur;
      if (cam.hauteur - base > CONFIG.hauteurPaletteBois) cotes("fers", "f", "Sur les fers, ", cam.hauteur - base, base, fin, cam.longueur, F.longueur);
    }
    return { id: cle, nom: ch.nom, camion: cam, fersAvant: ch.fersAvant, fersArriere: ch.fersArriere, debut, fin, piles, groupes };
  }

  // Piles comptées pour les maximums : dans la longueur libre, autant de piles en travers que de palettes de largeur courante
  function pilesComptees(pl) {
    return pl.groupes.flatMap(g => g.sens === "travers" ? g.piles.slice(0, Math.max(1, Math.floor(g.max / CONFIG.largeurDefaut))) : g.piles)
      .map(k => pl.piles[k]);
  }
  // Hauteur de panneaux maximum dans une pile, avec le nombre de palettes qui en laisse le plus
  function capacitePile(hMax) {
    const { hauteurMaxPanneaux: cap, hauteurPaletteBois: bois } = CONFIG;
    let pile = 0;
    for (let k = 1; k * bois < hMax; k++) pile = Math.max(pile, Math.min(k * cap, hMax - k * bois));
    return pile;
  }
  // Hauteur de panneaux maximum dans le camion. Semi 9 fers : 2 x 2540 - 4 palettes de 150 = 4 x 1120 = 4480 mm
  const capaciteCamion = id => pilesComptees(plan(id)).reduce((t, p) => t + capacitePile(p.hMax), 0);
  // Hauteur maximum, palettes comprises. Semi 9 fers : 2 x 2540 = 5080 mm
  const hauteurMaxTotale = id => pilesComptees(plan(id)).reduce((t, p) => t + p.hMax, 0);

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
   * Répartit les commandes sur les piles du chargement (voir plan) :
   * - une commande qui tient sur une palette y reste entière ; une commande plus haute que « capacite »
   *   est scindée par panneaux entiers sur plusieurs palettes, et chargée en totalité ou pas du tout ;
   * - une palette porte au maximum « capacite » mm de panneaux ;
   * - une pile (palettes bois comprises) ne dépasse pas sa hauteur maximum ;
   * - les piles d'un même groupe tiennent dans sa dimension (une pile a la largeur de ses panneaux les plus larges) ;
   * - en travers, la longueur des panneaux doit être connue et tenir dans la largeur du camion ;
   * - le nombre de palettes par pile est libre, les plus larges en bas.
   * commandes : [{ id, hauteur, largeur, longueur, place, lignes }]
   *   place : identifiant de pile imposé (ou « cote » : numéro de pile), sinon null
   * Les commandes sont acceptées dans l'ordre de saisie : une nouvelle commande ne fait jamais
   * sortir une commande précédente, mais les palettes peuvent être réorganisées pour lui faire place.
   * Ensuite, on utilise le moins de palettes possible.
   */
  function repartir(commandes, options) {
    const o = options || {};
    const pl = o.plan || plan(o.chargement);
    const cap = o.capacite || CONFIG.hauteurMaxPanneaux;
    const bois = o.bois || CONFIG.hauteurPaletteBois;
    const limite = o.limite || 400000, limiteEssai = o.limiteEssai || 40000;
    const PI = pl.piles, N = PI.length, hMax = PI.map(p => p.hMax);
    const groupes = pl.groupes.map(g => ({ piles: g.piles, max: o.sansLargeur ? Infinity : g.max }));
    const large = c => c.largeur || CONFIG.largeurDefaut;
    const longueurOk = (c, k) => PI[k].longueurRequise ? c.longueur != null && c.longueur <= PI[k].longueurMax + EPS
      : c.longueur == null || c.longueur <= PI[k].longueurMax + EPS;
    const refus = {}, candidates = [], liste = [];

    for (const c of commandes) {
      if (!(c.hauteur > 0)) continue;
      const pin = c.place != null ? PI.findIndex(p => p.id === c.place) : c.cote != null && c.cote < N ? c.cote : -1;
      const x = { id: c.id, hauteur: c.hauteur, largeur: large(c), longueur: c.longueur == null ? null : c.longueur, pin };
      const possibles = PI.map((_, k) => k).filter(k => (pin < 0 || pin === k) && longueurOk(x, k));
      if (!possibles.length) { refus[c.id] = "longueur"; continue; }
      if (!possibles.some(k => large(x) <= groupes[PI[k].groupe].max + EPS)) { refus[c.id] = "largeur"; continue; }
      const max = Math.min(cap, Math.max(...possibles.map(k => hMax[k])) - bois);
      const d = c.hauteur <= max + EPS ? [[{ hauteur: c.hauteur, largeur: large(c), lignes: c.lignes }]]
        : c.lignes ? decoupes(c.lignes, max) : [];
      const place = possibles.reduce((t, k) => t + hMax[k], 0);
      if (!d.length || c.hauteur + Math.ceil(c.hauteur / cap - EPS) * bois > place + EPS) refus[c.id] = "trop-haute";
      else candidates.push({ c: x, decoupes: d });
    }

    // État courant : liste de palettes { pile, charge, rangs }, hauteur et largeur de chaque pile
    let pals = [], haut = Array(N).fill(0), larg = Array(N).fill(0);
    const groupeOk = (k, w) => {
      const g = groupes[PI[k].groupe];
      return g.piles.reduce((t, j) => t + (j === k ? Math.max(larg[k], w) : larg[j]), 0) <= g.max + EPS;
    };
    const admet = (c, k) => (c.pin < 0 || c.pin === k) && longueurOk(c, k) && groupeOk(k, large(c));
    const accepte = (p, c) => admet(c, p.pile) && p.charge + c.hauteur <= cap + EPS && haut[p.pile] + c.hauteur <= hMax[p.pile] + EPS;
    const ouvrable = (c, k) => admet(c, k) && haut[k] + bois + c.hauteur <= hMax[k] + EPS;
    const copie = l => l.map(p => ({ pile: p.pile, charge: p.charge, rangs: p.rangs.slice() }));
    const minPalettes = rangs => Math.ceil(rangs.reduce((t, i) => t + liste[i].hauteur, 0) / cap - EPS);
    // Deux piles vides d'un même groupe sont interchangeables : on n'essaie que la première
    const doublon = k => !haut[k] && groupes[PI[k].groupe].piles.some(j => j < k && !haut[j]);
    const recalculer = () => {
      haut = Array(N).fill(0); larg = Array(N).fill(0);
      for (const x of pals) {
        haut[x.pile] += bois + x.charge;
        larg[x.pile] = Math.max(larg[x.pile], ...x.rangs.map(k => large(liste[k])));
      }
    };

    // Cherche une répartition de toutes les commandes « rangs » en moins de « borne » palettes.
    // premier : s'arrête à la première trouvée, sinon continue jusqu'à la meilleure.
    function chercher(rangs, borne, premier, max) {
      const ordre = rangs.slice().sort((a, b) => liste[b].hauteur - liste[a].hauteur || a - b);
      const libre = rangs.every(i => liste[i].pin < 0), mini = minPalettes(rangs);
      const avant = [pals, haut, larg];
      let trouvee = null, noeuds = 0, fini = false;
      pals = []; haut = Array(N).fill(0); larg = Array(N).fill(0);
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
          if (!accepte(p, c) || vues.some(v => v.pile === p.pile && Math.abs(v.charge - p.charge) < EPS)) continue;
          vues.push({ pile: p.pile, charge: p.charge });
          const l = larg[p.pile];
          p.charge += c.hauteur; haut[p.pile] += c.hauteur; p.rangs.push(i); larg[p.pile] = Math.max(l, large(c));
          explorer(k + 1);
          p.charge -= c.hauteur; haut[p.pile] -= c.hauteur; p.rangs.pop(); larg[p.pile] = l;
        }
        for (let j = 0; j < N; j++) {
          if (!ouvrable(c, j) || (libre && doublon(j))) continue;
          const l = larg[j];
          pals.push({ pile: j, charge: c.hauteur, rangs: [i] }); haut[j] += bois + c.hauteur; larg[j] = Math.max(l, large(c));
          explorer(k + 1);
          pals.pop(); haut[j] -= bois + c.hauteur; larg[j] = l;
        }
      })(0);
      [pals, haut, larg] = avant;
      return trouvee;
    }

    // Sans rien bouger : première palette qui convient, sinon nouvelle palette sur la pile la moins remplie
    function poser(i) {
      const c = liste[i];
      let p = pals.find(x => accepte(x, c));
      if (!p) {
        const ordre = PI.map((_, k) => k).sort((a, b) => haut[a] / hMax[a] - haut[b] / hMax[b] || a - b);
        const k = ordre.find(j => ouvrable(c, j));
        if (k === undefined) return false;
        p = { pile: k, charge: 0, rangs: [] };
        pals.push(p); haut[k] += bois;
      }
      p.charge += c.hauteur; haut[p.pile] += c.hauteur; p.rangs.push(i);
      larg[p.pile] = Math.max(larg[p.pile], large(c));
      return true;
    }

    // Une par une, dans l'ordre de saisie
    const total = hMax.reduce((t, h) => t + h, 0);
    let acceptees = [], amelioree = false;
    for (const { c, decoupes: essais } of candidates) {
      const debut = liste.length;
      for (const reorganiser of [false, true]) {
        for (const parties of essais) {
          parties.forEach((p, k) => liste.push(Object.assign({ id: c.id, pin: c.pin, longueur: c.longueur, partie: k }, p)));
          const rangs = parties.map((_, k) => debut + k), essai = acceptees.concat(rangs);
          if (!reorganiser) {
            const avant = [copie(pals), haut.slice(), larg.slice()];
            if (rangs.every(poser)) { acceptees = essai; break; }
            [pals, haut, larg] = avant;
          } else {
            const hauteur = essai.reduce((t, k) => t + liste[k].hauteur, 0) + minPalettes(essai) * bois;
            const s = hauteur <= total + EPS ? chercher(essai, Infinity, true, limiteEssai) : null;
            if (s) { pals = s; recalculer(); amelioree = true; acceptees = essai; break; }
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
    if (amelioree) equilibrer(solution, liste, bois, PI, groupes);
    solution.sort((a, b) => b.largeur - a.largeur || a.premier - b.premier);

    const piles = PI.map((_, k) => solution.filter(p => p.pile === k).map(p => ({
      charge: Math.round(p.charge * 100) / 100, largeur: p.largeur,
      parts: p.rangs.map(i => ({ id: liste[i].id, partie: liste[i].partie, hauteur: liste[i].hauteur, lignes: liste[i].lignes }))
    })));
    const largeurs = piles.map(pile => Math.max(0, ...pile.map(p => p.largeur)));
    const affectation = {};
    piles.forEach((pile, k) => pile.forEach((p, niveau) => p.parts.forEach(x => {
      (affectation[x.id] = affectation[x.id] || []).push({ pile: k, cote: k, niveau, partie: x.partie, hauteur: x.hauteur, lignes: x.lignes });
    })));
    for (const id in affectation) affectation[id].sort((a, b) => a.partie - b.partie);
    const exclues = candidates.map(x => x.c).filter(c => !affectation[c.id]);
    // La largeur est en cause si la commande passerait sans cette limite
    const sansLargeur = exclues.length && !o.sansLargeur ? repartir(commandes, Object.assign({}, o, { plan: pl, sansLargeur: true })) : null;
    for (const c of exclues) refus[c.id] = sansLargeur && sansLargeur.affectation[c.id] ? "largeur" : c.pin < 0 ? "plus-de-place" : "place-imposee";
    const hauteurs = piles.map(pile => Math.round(pile.reduce((t, p) => t + bois + p.charge, 0) * 100) / 100);
    return { affectation, refus, piles, hauteurs, largeurs, plan: pl };
  }

  // Répartit les palettes déjà composées entre les piles de chaque groupe, pour des piles de hauteur proche
  function equilibrer(pals, liste, bois, PI, groupes) {
    for (const g of groupes) {
      const n = g.piles.length, ici = pals.filter(p => g.piles.includes(p.pile));
      if (n < 2 || !ici.length || Math.pow(n, ici.length) > 4096) continue;
      const impose = ici.map(p => { const c = p.rangs.map(i => liste[i]).find(x => x.pin >= 0); return c ? c.pin : null; });
      let choix = null, mini = Infinity;
      for (let m = 0; m < Math.pow(n, ici.length); m++) {
        const h = Array(n).fill(0), w = Array(n).fill(0), pile = [];
        let ok = true;
        ici.forEach((p, i) => {
          const k = Math.floor(m / Math.pow(n, i)) % n;
          pile.push(g.piles[k]);
          if (impose[i] != null && impose[i] !== g.piles[k]) ok = false;
          h[k] += bois + p.charge; w[k] = Math.max(w[k], p.largeur);
        });
        const max = Math.max(...h);
        if (ok && w.reduce((t, x) => t + x, 0) <= g.max + EPS && h.every((x, k) => x <= PI[g.piles[k]].hMax + EPS) && max < mini - EPS) {
          mini = max; choix = pile;
        }
      }
      if (choix) ici.forEach((p, i) => { p.pile = choix[i]; });
    }
  }

  return { lireNombre, surfacePanneau, m2DepuisPanneaux, panneauxDepuisM2, calculLigne, calculCommande, plan, capaciteCamion, capacitePile, hauteurMaxTotale, decoupes, repartir };
});
