(function () {
  const CONFIG = self.CONFIG, Calc = self.Calc;
  const $ = (s, r = document) => r.querySelector(s);
  const CLE = "chargement-panneaux-v1";
  const COULEURS = ["#2f6fde", "#c4620a", "#22835a", "#b8357a", "#7250cc", "#8a6d00", "#147f92", "#c8402f", "#5f7a1b", "#7d5237", "#4b5b8c", "#a0489b"];
  // Nom d'une palette : lettre de sa pile + niveau, de bas en haut (G1, D2, T1, FG1…)
  const nomPalette = (k, niveau) => planCourant().piles[k].court + (niveau + 1);

  const fmt = (n, d = 2, fixe = false) => n.toLocaleString("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: fixe ? d : 0 });
  const mm = n => fmt(n) + " mm";

  // ---------- État, gardé uniquement dans ce navigateur ----------
  let suivant = 1;
  const id = () => "c" + Date.now().toString(36) + suivant++;
  const nouvelleLigne = m => ({
    mode: m ? m.mode : "unite", ep: m ? m.ep : "24", epAutre: m ? m.epAutre : "",
    largeurPanneau: m && m.largeurPanneau || String(CONFIG.largeurDefaut),
    longueur: m ? m.longueur : "", largeur: m ? m.largeur : "", m2: "", nombre: ""
  });
  function nouvelleCommande() {
    const pris = etat.commandes.map(c => c.numero);
    let numero = 1;
    while (pris.includes(numero)) numero++;
    return { id: id(), numero, nom: "Commande " + numero, place: null, lignes: [nouvelleLigne()] };
  }
  const nouvelleHauteur = m => ({ mode: "unite", ep: m ? m.ep : "24", epAutre: m ? m.epAutre : "", nombre: "", palettes: 0 });
  const nouvelleConversion = m => ({ sens: m ? m.sens : "panneaux", longueur: m ? m.longueur : "", largeur: m ? m.largeur : "", nombre: "", m2: "" });

  const etat = { commandes: [], conversions: [nouvelleConversion()], hauteurs: [], reglages: {}, chargement: CONFIG.chargementDefaut };
  try {
    const lu = JSON.parse(localStorage.getItem(CLE));
    if (lu && Array.isArray(lu.commandes) && Array.isArray(lu.conversions)) Object.assign(etat, lu);
  } catch (e) { /* stockage indisponible : on repart de zéro */ }
  if (!etat.reglages || typeof etat.reglages !== "object") etat.reglages = {};
  delete etat.decimales;
  if (!Array.isArray(etat.hauteurs) || !etat.hauteurs.length) etat.hauteurs = [nouvelleHauteur()];
  for (const h of etat.hauteurs) if (!(h.palettes >= 0)) h.palettes = 0;
  if (!etat.conversions.length) etat.conversions = [nouvelleConversion()];
  for (const v of etat.conversions) { if (v.sens !== "m2") v.sens = "panneaux"; if (v.m2 == null) v.m2 = ""; }
  // Anciennes saisies : palettes 1 et 3 à gauche, 2 et 4 à droite, puis côté gauche / droite
  for (const c of etat.commandes) {
    if ("palette" in c) { c.cote = c.palette == null ? null : c.palette % 2; delete c.palette; }
    if ("cote" in c) { c.place = c.cote == null ? null : ["g", "d"][c.cote]; delete c.cote; }
    if (c.place === undefined) c.place = null;
  }
  if (!CONFIG.chargements[etat.chargement]) etat.chargement = CONFIG.chargementDefaut;
  for (const k of Object.keys(etat.reglages)) if (k.startsWith("remorque.")) delete etat.reglages[k];
  const planCourant = () => Calc.plan(etat.chargement);
  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) { /* ignoré */ } };
  const couleur = c => COULEURS[(c.numero - 1) % COULEURS.length];

  // ---------- Réglages : valeurs de config.js, remplacées par celles saisies ----------
  const GROUPES = [
    ["Semi, dimensions de chargement", [["camions.semi.longueur", "Longueur", 4000, 20000], ["camions.semi.largeur", "Largeur", 1500, 3500], ["camions.semi.hauteur", "Hauteur", 1500, 4000]]],
    ["Porteur, dimensions de chargement", [["camions.porteur.longueur", "Longueur", 4000, 20000], ["camions.porteur.largeur", "Largeur", 1500, 3500], ["camions.porteur.hauteur", "Hauteur", 1500, 4000]]],
    ["Palettes fer", [["fer.longueur", "Longueur", 1000, 14000], ["fer.largeur", "Largeur", 300, 2500], ["fer.hauteur", "Hauteur", 200, 2500]]],
    ["Palettes bois", [["paletteBois.longueur", "Longueur", 500, 14000], ["hauteurPaletteBois", "Hauteur", 20, 500]]],
    ["Hauteurs maximum", [["hauteurMaxPanneaux", "Panneaux par palette", 100, 3000], ["hauteurMaxChargement", "Pile au plancher", 300, 4000]]]
  ];
  const REGLAGES = GROUPES.flatMap(g => g[1]);
  const lire = chemin => chemin.split(".").reduce((o, k) => o[k], CONFIG);
  function ecrire(chemin, v) {
    const k = chemin.split("."), dernier = k.pop();
    k.reduce((o, x) => o[x], CONFIG)[dernier] = v;
  }
  const ORIGINE = Object.fromEntries(REGLAGES.map(r => [r[0], lire(r[0])]));
  const valide = (v, r) => { const n = Calc.lireNombre(v); return n && n >= r[2] && n <= r[3] ? n : null; };
  function appliquerReglages() {
    for (const r of REGLAGES) ecrire(r[0], valide(etat.reglages[r[0]], r) || ORIGINE[r[0]]);
  }
  appliquerReglages();

  function dessinerReglages() {
    $("#champs-reglages").replaceChildren(...GROUPES.map(([titre, champs]) => {
      const g = el("div", "groupe"), grille = el("div", "champs");
      for (const r of champs) {
        const lab = el("label", "", r[1]), x = el("input"), err = el("span", "erreur");
        x.inputMode = "decimal"; x.autocomplete = "off"; x.value = lire(r[0]); x.dataset.reglage = r[0];
        x.addEventListener("input", () => {
          const n = valide(x.value, r);
          x.setAttribute("aria-invalid", !n);
          err.textContent = n ? "" : `Entre ${fmt(r[2])} et ${fmt(r[3])}`;
          if (!n) return;
          if (n === ORIGINE[r[0]]) delete etat.reglages[r[0]]; else etat.reglages[r[0]] = n;
          reglagesChanges();
        });
        // Une valeur refusée n'est jamais appliquée : on réaffiche celle en vigueur
        x.addEventListener("blur", () => { x.value = lire(r[0]); x.removeAttribute("aria-invalid"); err.textContent = ""; });
        lab.append(x, err); grille.append(lab);
      }
      g.append(el("h3", "", titre), grille);
      return g;
    }));
    controler();
  }

  function reglagesChanges() {
    appliquerReglages();
    if (scene) scene.configurer(planCourant());
    dimensions();
    actualiser();
    actualiserHauteurs();
    controler();
  }

  // Contrôle de cohérence des dimensions, pour le chargement choisi
  function controler() {
    const pl = planCourant(), cam = pl.camion, f = CONFIG.fer, pb = [];
    const depasse = (utile, dispo, quoi) => { if (utile > dispo) pb.push(`${quoi} : ${mm(utile)} pour ${mm(dispo)} disponibles.`); };
    depasse(f.longueur * ((pl.fersAvant ? 1 : 0) + (pl.fersArriere ? 1 : 0)), cam.longueur, `Longueur, palettes fer (${pl.nom})`);
    depasse(f.largeur * f.enLargeur, cam.largeur, `Largeur, ${f.enLargeur} palettes fer`);
    depasse(f.hauteur * Math.max(pl.fersAvant, pl.fersArriere), cam.hauteur, `Hauteur, ${Math.max(pl.fersAvant, pl.fersArriere)} palettes fer empilées`);
    depasse(CONFIG.hauteurMaxChargement, cam.hauteur, "Hauteur, pile complète de panneaux");
    if (!pl.piles.length) pb.push(`${pl.nom} : plus de place pour une palette de panneaux.`);
    $("#controle").replaceChildren(...pb.map(t => el("p", "", t)));
  }

  $("#reinitialiser").addEventListener("click", () => {
    if (!confirm("Remettre toutes les dimensions d’origine ?")) return;
    etat.reglages = {};
    reglagesChanges();
    dessinerReglages();
  });

  // ---------- 3D ----------
  let scene = null;
  try {
    scene = new self.Scene3D($("#canvas"), $("#etiquettes"), planCourant());
    // Placement manuel : la commande lâchée sur un emplacement y est imposée, si elle y tient
    scene.depotPossible = (ids, pile) => !ids.some(i => repartirAvec(ids, pile).refus[i]);
    scene.surDepot = (ids, pile) => {
      const pl = planCourant(), nom = pl.piles.find(p => p.id === pile).nom.toLowerCase();
      const noms = ids.map(i => etat.commandes.find(c => c.id === i)).map(c => c.nom || "Commande " + c.numero).join(", ");
      if (!scene.depotPossible(ids, pile)) {
        const r = repartirAvec(ids, pile), raison = ids.map(i => r.refus[i]).find(Boolean);
        const pourquoi = { longueur: "longueur des panneaux inconnue ou trop grande", largeur: "pas assez de place en largeur" }[raison] || "pas assez de place";
        message(`${noms} : ne tient pas ${nom === "gauche" || nom === "droite" ? "à " + nom : nom.startsWith("sur") ? nom : "en travers"} (${pourquoi}).`);
        return;
      }
      for (const c of etat.commandes) if (ids.includes(c.id)) c.place = pile;
      dessinerCommandes();
      message("");
    };
    const bulle = $("#bulle");
    scene.surVisee = (zone, x, y) => {
      bulle.hidden = !zone;
      if (!zone) return;
      bulle.textContent = zone.texte;
      const l = $(".scene").clientWidth, gauche = x + 290 > l;
      bulle.style.transform = `translate(${gauche ? x - 14 : x + 14}px,${y + 14}px)` + (gauche ? " translateX(-100%)" : "");
    };
    document.querySelectorAll("[data-vue]").forEach(b => b.addEventListener("click", () => scene.vue(b.dataset.vue)));
  } catch (e) {
    $("#sans3d").hidden = false; $(".vues").hidden = true;
  }

  // ---------- Commandes ----------
  function dessinerCommandes() {
    $("#commandes").replaceChildren(...etat.commandes.map(carteCommande));
    $("#vider").hidden = !etat.commandes.length;
    $("#vide").hidden = !!etat.commandes.length;
    actualiser();
  }

  function carteCommande(c) {
    const n = $("#t-commande").content.firstElementChild.cloneNode(true);
    n.dataset.id = c.id;
    const pastille = $(".pastille", n);
    pastille.textContent = c.numero; pastille.style.background = couleur(c);
    const nom = $(".nom", n);
    nom.value = c.nom;
    nom.addEventListener("input", () => { c.nom = nom.value; actualiser(); });
    nom.addEventListener("focus", () => nom.select());
    const sel = $(".cote", n);
    sel.append(new Option("Auto", ""), ...planCourant().piles.map(p => new Option(p.nom, p.id)));
    sel.value = c.place || "";
    sel.addEventListener("change", () => { c.place = sel.value || null; actualiser(); });
    $(".commande-tete .suppr", n).addEventListener("click", () => {
      etat.commandes = etat.commandes.filter(x => x !== c);
      if (scene) scene.surbrillance = null;
      dessinerCommandes();
    });
    $(".lignes", n).append(...c.lignes.map(l => blocLigne(c, l)));
    $(".ajouter-ligne", n).addEventListener("click", () => ajouterLigne(c));
    n.addEventListener("mouseenter", () => scene && scene.surligner(c.id));
    n.addEventListener("mouseleave", () => scene && scene.surligner(null));
    return n;
  }

  function ajouterLigne(c) {
    c.lignes.push(nouvelleLigne(c.lignes[c.lignes.length - 1]));
    dessinerCommandes();
    $(`.commande[data-id="${c.id}"] .ligne:last-child [data-champ="ep"]`).focus();
  }

  function blocLigne(c, l) {
    const n = $("#t-ligne").content.firstElementChild.cloneNode(true);
    const ep = $('[data-champ="ep"]', n);
    remplirEpaisseurs(ep);
    // Cases de largeur : une seule cochée à la fois
    const groupe = "largeur-" + id();
    if (!CONFIG.largeursPanneaux.includes(Number(l.largeurPanneau))) l.largeurPanneau = String(CONFIG.largeurDefaut);
    for (const v of CONFIG.largeursPanneaux) {
      const lab = el("label"), x = el("input");
      x.type = "radio"; x.name = groupe; x.value = v; x.checked = String(v) === l.largeurPanneau;
      x.addEventListener("change", () => { l.largeurPanneau = x.value; actualiser(); });
      lab.append(x, String(v));
      $(".largeurs", n).append(lab);
    }
    const montrer = () => {
      n.querySelectorAll("[data-si]").forEach(x => { x.hidden = !(x.dataset.si === l.mode || (x.dataset.si === "autre" && l.ep === "autre")); });
      n.querySelectorAll("[data-mode]").forEach(b => b.setAttribute("aria-pressed", b.dataset.mode === l.mode));
    };
    n.querySelectorAll("[data-champ]").forEach(x => {
      x.value = l[x.dataset.champ];
      x.addEventListener("input", () => {
        l[x.dataset.champ] = x.value;
        // En m², une largeur connue coche la case correspondante
        if (x.dataset.champ === "largeur") {
          const r = [...n.querySelectorAll(".largeurs input")].find(k => Number(k.value) === Calc.lireNombre(x.value));
          if (r) { r.checked = true; l.largeurPanneau = r.value; }
        }
        if (x.dataset.champ === "ep") { montrer(); if (x.value === "autre") $('[data-champ="epAutre"]', n).focus(); }
        actualiser();
      });
      x.addEventListener("keydown", e => {
        if (e.key === "Enter" && ["nombre", "m2"].includes(x.dataset.champ) && Calc.calculLigne(l).complete) { e.preventDefault(); ajouterLigne(c); }
      });
    });
    n.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => { l.mode = b.dataset.mode; montrer(); actualiser(); }));
    const s = $(".suppr", n);
    s.hidden = c.lignes.length === 1;
    s.addEventListener("click", () => { c.lignes.splice(c.lignes.indexOf(l), 1); dessinerCommandes(); });
    montrer();
    return n;
  }

  const nomPlace = c => { const p = planCourant().piles.find(x => x.id === c.place); return p ? p.nom.toLowerCase() : ""; };
  const MESSAGES = {
    "trop-haute": (c, i) => `${mm(i.hauteur)} de panneaux : même scindée, cette commande ne tient pas dans le camion vide${c.place ? ` (emplacement imposé : ${nomPlace(c)})` : ""}.`,
    "place-imposee": c => `Pas assez de place à l’emplacement imposé (${nomPlace(c)}) pour cette commande.`,
    "largeur": (c, i) => `Panneaux de ${mm(i.largeur)} : plus de place en largeur (${mm(planCourant().camion.largeur)} pour les piles côte à côte, longueur libre pour les palettes en travers). Les commandes saisies avant sont prioritaires.`,
    "longueur": (c, i) => {
      const l = planCourant().camion.largeur;
      const quoi = i.longueur ? `Panneaux de ${mm(i.longueur)} de long : trop longs` : "Longueur des panneaux à saisir sur chaque ligne";
      return `${quoi} pour passer en travers (${mm(l)} maximum)` + (c.place ? `, à l’emplacement imposé (${nomPlace(c)}).` : ", seule place possible dans ce camion.");
    },
    "plus-de-place": () => "Plus assez de place dans le camion pour toute cette commande. Les commandes saisies avant sont prioritaires."
  };

  const versCalcul = (c, info, place = c.place) => ({ id: c.id, hauteur: info.hauteur, largeur: info.largeur, longueur: info.longueur, place,
    lignes: info.lignes.filter(l => l.complete).map(l => ({ epaisseur: l.epaisseur, nombre: l.nombre, largeur: l.largeur, longueur: l.longueur, hauteur: l.hauteur })) });
  // Répartition avec certaines commandes imposées sur une pile (pour tester un dépôt)
  function repartirAvec(ids, pile) {
    return Calc.repartir(etat.commandes.map(c => versCalcul(c, Calc.calculCommande(c), ids.includes(c.id) ? pile : c.place)), { chargement: etat.chargement });
  }
  let minuterie = 0;
  function message(texte) {
    const m = $("#message-3d");
    m.textContent = texte; m.hidden = !texte;
    clearTimeout(minuterie);
    if (texte) minuterie = setTimeout(() => { m.hidden = true; }, 5000);
  }

  // Recalcule tout sans recréer les champs, pour ne pas perdre le curseur pendant la saisie.
  function actualiser() {
    sauver();
    const infos = new Map(etat.commandes.map(c => [c.id, Calc.calculCommande(c)]));
    const pl = planCourant();
    const rep = Calc.repartir(etat.commandes.map(c => versCalcul(c, infos.get(c.id))), { plan: pl });

    for (const c of etat.commandes) {
      const n = $(`.commande[data-id="${c.id}"]`), info = infos.get(c.id);
      n.querySelectorAll(".ligne").forEach((bloc, k) => {
        const r = info.lignes[k], l = c.lignes[k], res = $(".ligne-resultat", bloc), al = $(".ligne-alerte", bloc);
        res.classList.toggle("vide", !r.complete);
        res.textContent = r.complete ? `${fmt(r.nombre)} ${r.nombre > 1 ? "panneaux" : "panneau"} = ${mm(r.hauteur)}`
          : r.nombre ? "Épaisseur à saisir" : "À compléter";
        const msg = r.erreur || (l.mode === "m2" && r.nombre && !r.juste
          ? `La surface ne tombe pas juste (${fmt(r.exact)} panneaux), arrondi à ${fmt(r.nombre)}.` : "");
        al.hidden = !msg; al.textContent = msg;
      });
      const refus = rep.refus[c.id];
      n.classList.toggle("refusee", !!refus);
      const al = $(".commande-alerte", n);
      al.hidden = !refus; al.textContent = refus ? MESSAGES[refus](c, info) : "";
      const ou = rep.affectation[c.id];
      $(".commande-total", n).textContent = !info.hauteur ? "" : `${mm(info.hauteur)}, ` + (!ou ? "non chargée"
        : ou.length > 1 ? `scindée sur ${ou.length} palettes` : `palette ${nomPalette(ou[0].pile, ou[0].niveau)}`);
      // Commande scindée : ce qui va sur chaque palette
      const sc = $(".commande-scission", n);
      sc.hidden = !(ou && ou.length > 1);
      sc.replaceChildren(...(sc.hidden ? [] : ou.map(x => {
        const li = el("li");
        li.append(el("b", "", nomPalette(x.pile, x.niveau)), el("span", "", x.lignes.map(l => `${fmt(l.nombre)} × ${fmt(l.epaisseur)} mm`).join(" + ")), el("span", "", mm(x.hauteur)));
        return li;
      })));
    }

    // Piles
    const parId = new Map(etat.commandes.map(c => [c.id, c]));
    if (scene) scene.afficher(rep.piles.map((pile, k) => pile.map((p, niveau) => ({
      nom: nomPalette(k, niveau), largeur: p.largeur,
      longueur: Math.max(0, ...p.parts.flatMap(x => x.lignes.map(l => l.longueur || 0))) || null,
      blocs: p.parts.flatMap(x => {
        const c = parId.get(x.id), nb = rep.affectation[x.id].length;
        return x.lignes.slice().sort((a, b) => b.largeur - a.largeur).map(l => ({
          commandeId: x.id, couleur: couleur(c), hauteur: l.hauteur, epaisseur: l.epaisseur, largeur: l.largeur, longueur: l.longueur,
          texte: `${c.nom || "Commande " + c.numero}${nb > 1 ? ` (partie ${x.partie + 1} sur ${nb})` : ""}\n${fmt(l.nombre)} × ${fmt(l.epaisseur)} mm = ${mm(l.hauteur)}\nLargeur ${mm(l.largeur)}${l.longueur ? `, longueur ${mm(l.longueur)}` : ""}`
        }));
      })
    }))));

    const cap = CONFIG.hauteurMaxPanneaux, bois = CONFIG.hauteurPaletteBois;
    $("#palettes").replaceChildren(...rep.piles.map((pile, k) => {
      const pp = pl.piles[k], hMax = pp.hMax, g = pl.groupes[pp.groupe];
      const carte = el("div", "pile"), haut = el("div", "pile-tete"), libre = hMax - rep.hauteurs[k];
      const pan = pile.reduce((t, p) => t + p.charge, 0);
      haut.append(el("b", "", pp.nom), el("small", "", `Panneaux ${mm(pan)}`),
        el("span", "", `Avec palettes ${fmt(rep.hauteurs[k])} / ${mm(hMax)}`));
      carte.append(haut);
      if (pp.sens !== "long") carte.append(el("p", "pile-note", pp.sens === "travers"
        ? `En travers, panneaux de ${mm(pp.longueurMax)} de long au maximum`
        : `Sur ${pl.fersArriere} ${pl.fersArriere > 1 ? "niveaux" : "niveau"} de palettes fer, jusqu’à ${mm(pl.camion.hauteur)} du plancher`));
      // De haut en bas, comme dans le camion
      pile.map((p, niveau) => {
        const l = el("div", "pal"), jauge = el("div", "jauge");
        for (const x of p.parts) {
          const c = parId.get(x.id), h = x.hauteur, nb = rep.affectation[x.id].length;
          const part = el("i", "", h / cap > 0.06 ? c.numero + (nb > 1 && h / cap > 0.2 ? ` (${x.partie + 1}/${nb})` : "") : "");
          part.style.width = (h / cap) * 100 + "%"; part.style.background = couleur(c);
          part.title = `${c.nom} : ${mm(h)}`;
          jauge.append(part);
        }
        const reste = Math.min(cap - p.charge, libre);
        l.append(el("b", "", nomPalette(k, niveau)), el("small", "larg", `l. ${fmt(p.largeur)}`), jauge,
          el("span", "", mm(p.charge)), el("small", "", reste < 0.005 ? "pleine" : `reste ${fmt(reste)}`));
        return l;
      }).reverse().forEach(l => carte.append(l));
      // Une pile en travers vide n'a de place que s'il reste assez de longueur libre
      const enLongueur = g.max - g.piles.reduce((t, j) => t + rep.largeurs[j], 0);
      const nouvelle = Math.min(cap, libre - bois);
      carte.append(el("p", "reste", pp.sens === "travers" && !pile.length && enLongueur < Math.min(...CONFIG.largeursPanneaux)
        ? "Plus de longueur libre pour une autre pile en travers"
        : nouvelle < 0.005 ? "Plus de place pour une nouvelle palette" : `Nouvelle palette possible : ${mm(nouvelle)} de panneaux`));
      return carte;
    }));

    // Hauteurs de l'ensemble du chargement
    const nbPal = rep.piles.reduce((t, p) => t + p.length, 0);
    const panneaux = rep.piles.flat().reduce((t, p) => t + p.charge, 0);
    const indic = (titre, valeur, detail) => {
      const d = el("div", "indic");
      d.append(el("span", "", titre), el("b", "", mm(valeur)), el("small", "", detail));
      return d;
    };
    const hors = etat.commandes.filter(c => rep.refus[c.id]);
    const horsMm = hors.reduce((t, c) => t + infos.get(c.id).hauteur, 0);
    $("#totaux").replaceChildren(
      indic("Hauteur des panneaux", panneaux, horsMm ? `${mm(horsMm)} non chargés, non comptés` : `${pl.piles.length} piles cumulées`),
      indic("Hauteur panneaux + palettes", rep.hauteurs.reduce((t, h) => t + h, 0),
        `${nbPal} ${nbPal > 1 ? "palettes" : "palette"} de ${mm(bois)}, maximum ${mm(Calc.hauteurMaxTotale(pl.id))}`)
    );

    // Panneaux larges côte à côte : ce que l'autre pile peut encore recevoir
    const infosLargeur = [];
    for (const g of pl.groupes) {
      if (g.sens === "travers") continue;
      const w = g.piles.map(k => rep.largeurs[k]), maxi = Math.max(...w);
      const autre = CONFIG.largeursPanneaux.filter(v => v <= g.max - maxi).pop();
      if (maxi && (!autre || autre < maxi))
        infosLargeur.push(`${g.sens === "fers" ? "Sur les fers, p" : "P"}anneaux de ${mm(maxi)} : une seule pile de cette largeur. `
          + (autre ? `L’autre pile est limitée à ${mm(autre)} de large.` : "Pas de seconde pile possible."));
    }
    $("#info-largeur").textContent = infosLargeur.join(" ");

    $("#alerte").replaceChildren(...hors.map(c => {
      const l = el("p");
      l.append(el("b", "", `${c.nom || "Commande " + c.numero} non chargée. `), MESSAGES[rep.refus[c.id]](c, infos.get(c.id)));
      return l;
    }));
    $("#auto").hidden = !etat.commandes.some(c => c.place);
  }

  function el(balise, classe, texte) {
    const n = document.createElement(balise);
    if (classe) n.className = classe;
    if (texte != null) n.textContent = texte;
    return n;
  }

  $("#ajouter-commande").addEventListener("click", () => {
    const c = nouvelleCommande();
    etat.commandes.push(c);
    dessinerCommandes();
    const n = $(`.commande[data-id="${c.id}"]`);
    $('[data-champ="nombre"]', n).focus({ preventScroll: true });
    $("#ajouter-commande").scrollIntoView({ block: "nearest" });
  });
  const choix = $("#choix-chargement");
  choix.append(...Object.entries(CONFIG.chargements).map(([k, ch]) => new Option(ch.nom, k)));
  choix.value = etat.chargement;
  const dimensions = () => {
    const cam = planCourant().camion;
    $("#dimensions-camion").textContent = `${fmt(cam.longueur / 1000)} × ${fmt(cam.largeur / 1000)} × ${fmt(cam.hauteur / 1000)} m`;
  };
  dimensions();
  choix.addEventListener("change", () => {
    etat.chargement = choix.value;
    // Les emplacements imposés qui n'existent pas dans ce chargement repassent en automatique
    const ids = planCourant().piles.map(p => p.id);
    for (const c of etat.commandes) if (c.place && !ids.includes(c.place)) c.place = null;
    if (scene) scene.configurer(planCourant());
    dimensions();
    dessinerCommandes();
    actualiserHauteurs();
    controler();
  });
  $("#auto").addEventListener("click", () => {
    for (const c of etat.commandes) c.place = null;
    dessinerCommandes();
  });

  $("#vider").addEventListener("click", () => {
    if (!confirm("Effacer toutes les commandes de ce chargement ?")) return;
    etat.commandes = [];
    if (scene) scene.surbrillance = null;
    dessinerCommandes();
  });

  // ---------- Hauteur totale ----------
  function remplirEpaisseurs(sel) {
    for (const e of CONFIG.epaisseurs) sel.append(new Option(e + " mm", e));
    sel.append(new Option("Autre", "autre"));
  }

  function dessinerHauteurs() {
    $("#hauteurs").replaceChildren(...etat.hauteurs.map(h => {
      const n = $("#t-hauteur").content.firstElementChild.cloneNode(true);
      const autre = $("[data-autre]", n);
      remplirEpaisseurs($('[data-champ="ep"]', n));
      const montrer = () => { autre.hidden = h.ep !== "autre"; };
      n.querySelectorAll("[data-champ]").forEach(x => {
        x.value = h[x.dataset.champ];
        x.addEventListener("input", () => {
          h[x.dataset.champ] = x.value;
          if (x.dataset.champ === "ep") { montrer(); if (h.ep === "autre") $("input", autre).focus(); }
          actualiserHauteurs();
        });
        x.addEventListener("keydown", e => {
          if (e.key === "Enter" && x.dataset.champ === "nombre" && Calc.calculLigne(h).complete) { e.preventDefault(); ajouterHauteur(); }
        });
      });
      const plus = $(".plus-palette", n), moins = $(".moins-palette", n);
      plus.addEventListener("click", () => { h.palettes++; actualiserHauteurs(); });
      moins.addEventListener("click", () => {
        h.palettes = Math.max(0, h.palettes - 1);
        actualiserHauteurs();
        (h.palettes ? moins : plus).focus();
      });
      const s = $(".suppr", n);
      s.hidden = etat.hauteurs.length === 1;
      s.addEventListener("click", () => { etat.hauteurs.splice(etat.hauteurs.indexOf(h), 1); dessinerHauteurs(); });
      montrer();
      return n;
    }));
    actualiserHauteurs();
  }

  const palettes = n => `${fmt(n)} ${n > 1 ? "palettes" : "palette"}`;

  function actualiserHauteurs() {
    sauver();
    const bois = CONFIG.hauteurPaletteBois;
    let hPanneaux = 0, nombre = 0, nbPalettes = 0;
    document.querySelectorAll(".rang").forEach((n, k) => {
      const h = etat.hauteurs[k], r = Calc.calculLigne(h), hPal = h.palettes * bois;
      const zone = $(".palettes", n);
      zone.hidden = !h.palettes;
      $("span", zone).textContent = h.palettes ? `${palettes(h.palettes)} · ${mm(hPal)}` : "";
      const hLigne = (r.complete ? r.hauteur : 0) + hPal;
      $("output", n).textContent = r.complete || h.palettes ? mm(hLigne) : "";
      $(".detail", n).textContent = h.palettes && r.complete ? `dont ${mm(hPal)} de palette` : "";
      $(".erreur", n).textContent = r.erreur || "";
      if (r.complete) { hPanneaux += r.hauteur; nombre += r.nombre; }
      nbPalettes += h.palettes;
    });
    hPanneaux = Math.round(hPanneaux * 100) / 100;
    const hPalettes = nbPalettes * bois, total = Math.round((hPanneaux + hPalettes) * 100) / 100;
    // Simple alerte : la saisie reste possible au-delà des limites
    // Maximums du chargement choisi dans l'onglet Chargement
    const pl = planCourant(), max = Calc.capaciteCamion(pl.id), maxTotal = Calc.hauteurMaxTotale(pl.id);
    const tropPanneaux = hPanneaux > max, tropTotal = total > maxTotal;
    $("#total-hauteur").textContent = mm(total);
    $("#total-palettes").textContent = nbPalettes ? `dont ${palettes(nbPalettes)} pour ${mm(hPalettes)} de hauteur` : "";
    $("#total-panneaux").textContent = (nombre ? `${mm(hPanneaux)} de panneaux (${fmt(nombre)} ${nombre > 1 ? "panneaux" : "panneau"}), ` : "")
      + `maximum dans le camion (${pl.nom}) ${mm(max)}` + (tropPanneaux || !nombre ? "" : `, reste ${mm(max - hPanneaux)}`);
    $(".grand-total").classList.toggle("depasse", tropPanneaux || tropTotal);
    const texte = tropPanneaux ? `Hauteur maximum du camion dépassée de ${mm(hPanneaux - max)} (${mm(hPanneaux)} de panneaux pour ${mm(max)} au maximum).`
      : tropTotal ? `Hauteur maximum du camion dépassée de ${mm(total - maxTotal)} avec les palettes (${mm(total)} pour ${mm(maxTotal)}, ${pl.nom}).`
      : "";
    if ($("#alerte-hauteur").textContent !== texte) $("#alerte-hauteur").textContent = texte;
  }

  function ajouterHauteur() {
    etat.hauteurs.push(nouvelleHauteur(etat.hauteurs[etat.hauteurs.length - 1]));
    dessinerHauteurs();
    $('.rang:last-child [data-champ="ep"]').focus();
  }

  $("#ajouter-hauteur").addEventListener("click", ajouterHauteur);
  $("#vider-hauteurs").addEventListener("click", () => {
    if (!confirm("Effacer toutes les lignes ?")) return;
    etat.hauteurs = [nouvelleHauteur()];
    dessinerHauteurs();
  });

  // ---------- Convertisseur ----------
  function dessinerConversions() {
    $("#conversions").replaceChildren(...etat.conversions.map(v => {
      const n = $("#t-conversion").content.firstElementChild.cloneNode(true);
      const montrer = () => {
        n.querySelectorAll("[data-sens-si]").forEach(x => { x.hidden = x.dataset.sensSi !== v.sens; });
        n.querySelectorAll("[data-sens]").forEach(b => b.setAttribute("aria-pressed", b.dataset.sens === v.sens));
      };
      n.querySelectorAll("[data-champ]").forEach(x => {
        x.value = v[x.dataset.champ];
        x.addEventListener("input", () => { v[x.dataset.champ] = x.value; actualiserConversions(); });
      });
      n.querySelectorAll("[data-sens]").forEach(b => b.addEventListener("click", () => {
        v.sens = b.dataset.sens; montrer(); actualiserConversions();
      }));
      $(".copier", n).addEventListener("click", async e => {
        const b = e.currentTarget;
        const ok = await copier(b.dataset.valeur);
        b.textContent = ok ? "Copié" : "Échec";
        setTimeout(() => { b.textContent = "Copier"; }, 1500);
      });
      const s = $(".suppr", n);
      s.hidden = etat.conversions.length === 1;
      s.addEventListener("click", () => { etat.conversions.splice(etat.conversions.indexOf(v), 1); dessinerConversions(); });
      montrer();
      return n;
    }));
    actualiserConversions();
  }

  const nbPanneaux = n => `${fmt(n)} ${n > 1 ? "panneaux" : "panneau"}`;

  function actualiserConversions() {
    sauver();
    const d = CONFIG.decimalesM2, m2Texte = x => fmt(x, d, true) + " m²";
    let totalM2 = 0, totalNb = 0, complets = 0;
    document.querySelectorAll(".conversion").forEach((n, k) => {
      const v = etat.conversions[k], L = Calc.lireNombre(v.longueur), l = Calc.lireNombre(v.largeur);
      const surface = L && l ? Calc.surfacePanneau(L, l) : 0;
      let nb = null, sortie = "", copie = "", aide = "";
      if (v.sens === "m2") {
        const m2 = Calc.lireNombre(v.m2);
        if (surface && m2) {
          const r = Calc.panneauxDepuisM2(L, l, m2);
          nb = r.nombre;
          sortie = nbPanneaux(nb);
          copie = String(nb);
          aide = r.juste ? `${fmt(surface, 2, true)} m² par panneau`
            : `Ne tombe pas juste (${fmt(r.exact, 2)} panneaux), arrondi à ${nbPanneaux(nb)} = ${m2Texte(Calc.m2DepuisPanneaux(L, l, nb))}`;
        }
      } else {
        const lu = Calc.lireNombre(v.nombre);
        if (lu && !Number.isInteger(lu)) aide = "Le nombre de panneaux doit être entier.";
        else if (surface && lu) {
          nb = lu;
          const m2 = Calc.m2DepuisPanneaux(L, l, nb);
          sortie = m2Texte(m2);
          copie = m2.toFixed(d).replace(".", ",");
        }
      }
      if (!aide && surface) aide = `${fmt(surface, 2, true)} m² par panneau`;
      if (nb) { totalM2 += Calc.m2DepuisPanneaux(L, l, nb); totalNb += nb; complets++; }
      $("output", n).textContent = sortie;
      $("small", n).textContent = aide;
      const b = $(".copier", n);
      b.disabled = !nb;
      b.dataset.valeur = copie;
    });
    $("#total-m2").textContent = complets > 1 ? `Total : ${m2Texte(Math.round(totalM2 * 100) / 100)} pour ${nbPanneaux(totalNb)}` : "";
  }

  async function copier(texte) {
    try { await navigator.clipboard.writeText(texte); return true; } catch (e) { /* on tente l'ancienne méthode */ }
    const t = el("textarea"); t.value = texte; document.body.append(t); t.select();
    const ok = document.execCommand("copy"); t.remove();
    return ok;
  }

  $("#ajouter-conversion").addEventListener("click", () => {
    const der = etat.conversions[etat.conversions.length - 1];
    etat.conversions.push(nouvelleConversion(der));
    dessinerConversions();
    $(".conversion:last-child input").focus();
  });
  // ---------- Onglets ----------
  const HASH = { hauteur: "", convertisseur: "#m2", chargement: "#camion", reglages: "#dimensions" };
  // L'onglet Réglages garde le camion à l'écran et remplace la colonne des commandes.
  function onglet(nom) {
    $("#hauteur").hidden = nom !== "hauteur";
    $("#convertisseur").hidden = nom !== "convertisseur";
    $("#chargement").hidden = nom !== "chargement" && nom !== "reglages";
    $("#colonne-commandes").hidden = nom !== "chargement";
    $("#reglages").hidden = nom !== "reglages";
    for (const o of Object.keys(HASH)) $("#onglet-" + o).setAttribute("aria-selected", o === nom);
  }
  document.querySelectorAll('[role="tab"]').forEach(b => b.addEventListener("click", () => {
    const nom = b.getAttribute("aria-controls");
    history.replaceState(null, "", HASH[nom] || location.pathname + location.search);
    onglet(nom);
  }));
  onglet(Object.keys(HASH).find(o => HASH[o] && HASH[o] === location.hash) || "hauteur");

  dessinerHauteurs();
  dessinerCommandes();
  dessinerConversions();
  dessinerReglages();
})();
