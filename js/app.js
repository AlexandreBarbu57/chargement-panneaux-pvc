(function () {
  const CONFIG = self.CONFIG, Calc = self.Calc;
  const $ = (s, r = document) => r.querySelector(s);
  const CLE = "chargement-panneaux-v1";
  const COULEURS = ["#2f6fde", "#c4620a", "#22835a", "#b8357a", "#7250cc", "#8a6d00", "#147f92", "#c8402f", "#5f7a1b", "#7d5237", "#4b5b8c", "#a0489b"];
  const COTES = ["Gauche", "Droite"];
  const nomPalette = (cote, niveau) => COTES[cote][0] + (niveau + 1);

  const fmt = (n, d = 2, fixe = false) => n.toLocaleString("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: fixe ? d : 0 });
  const mm = n => fmt(n) + " mm";

  // ---------- État, gardé uniquement dans ce navigateur ----------
  let suivant = 1;
  const id = () => "c" + Date.now().toString(36) + suivant++;
  const nouvelleLigne = m => ({
    mode: m ? m.mode : "unite", ep: m ? m.ep : "24", epAutre: m ? m.epAutre : "",
    longueur: m ? m.longueur : "", largeur: m ? m.largeur : "", m2: "", nombre: ""
  });
  function nouvelleCommande() {
    const pris = etat.commandes.map(c => c.numero);
    let numero = 1;
    while (pris.includes(numero)) numero++;
    return { id: id(), numero, nom: "Commande " + numero, cote: null, lignes: [nouvelleLigne()] };
  }
  const nouvelleConversion = () => ({ longueur: "", largeur: "", nombre: "" });

  const etat = { commandes: [], conversions: [nouvelleConversion()], reglages: {} };
  try {
    const lu = JSON.parse(localStorage.getItem(CLE));
    if (lu && Array.isArray(lu.commandes) && Array.isArray(lu.conversions)) Object.assign(etat, lu);
  } catch (e) { /* stockage indisponible : on repart de zéro */ }
  if (!etat.reglages || typeof etat.reglages !== "object") etat.reglages = {};
  delete etat.decimales;
  // Anciennes saisies : palettes 1 et 3 à gauche, 2 et 4 à droite
  for (const c of etat.commandes) if ("palette" in c) { c.cote = c.palette == null ? null : c.palette % 2; delete c.palette; }
  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) { /* ignoré */ } };
  const couleur = c => COULEURS[(c.numero - 1) % COULEURS.length];

  // ---------- Réglages : valeurs de config.js, remplacées par celles saisies ----------
  const GROUPES = [
    ["Remorque, dimensions intérieures", [["remorque.longueur", "Longueur", 4000, 20000], ["remorque.largeur", "Largeur", 1500, 3500], ["remorque.hauteur", "Hauteur", 1500, 4000]]],
    ["Palettes fer", [["fer.longueur", "Longueur", 1000, 14000], ["fer.largeur", "Largeur", 300, 2500], ["fer.hauteur", "Hauteur", 200, 2500]]],
    ["Palettes bois", [["paletteBois.longueur", "Longueur", 500, 14000], ["paletteBois.largeur", "Largeur", 300, 3000], ["hauteurPaletteBois", "Hauteur", 20, 500]]],
    ["Hauteurs maximum", [["hauteurMaxPanneaux", "Panneaux par palette", 100, 3000], ["hauteurMaxChargement", "Pile complète", 300, 4000]]]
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
    if (scene) scene.redimensionner();
    actualiser();
    controler();
  }

  function controler() {
    const { remorque: r, fer: f, paletteBois: b } = CONFIG, pb = [];
    const depasse = (utile, dispo, quoi) => { if (utile > dispo) pb.push(`${quoi} : ${mm(utile)} pour ${mm(dispo)} disponibles.`); };
    depasse(f.longueur + b.longueur, r.longueur, "Longueur, palettes fer + palettes bois");
    depasse(f.largeur * f.enLargeur, r.largeur, `Largeur, ${f.enLargeur} palettes fer`);
    depasse(b.largeur * 2, r.largeur, "Largeur, 2 palettes bois");
    depasse(f.hauteur * f.enHauteur, r.hauteur, `Hauteur, ${f.enHauteur} palettes fer empilées`);
    depasse(CONFIG.hauteurMaxChargement, r.hauteur, "Hauteur, pile complète de panneaux");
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
    scene = new self.Scene3D($("#canvas"), $("#etiquettes"));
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
    sel.append(new Option("Auto", ""), ...COTES.map((x, k) => new Option(x, k)));
    sel.value = c.cote == null ? "" : c.cote;
    sel.addEventListener("change", () => { c.cote = sel.value === "" ? null : Number(sel.value); actualiser(); });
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
    for (const e of CONFIG.epaisseurs) ep.append(new Option(e + " mm", e));
    ep.append(new Option("Autre", "autre"));
    const montrer = () => {
      n.querySelectorAll("[data-si]").forEach(x => { x.hidden = !(x.dataset.si === l.mode || (x.dataset.si === "autre" && l.ep === "autre")); });
      n.querySelectorAll("[data-mode]").forEach(b => b.setAttribute("aria-pressed", b.dataset.mode === l.mode));
    };
    n.querySelectorAll("[data-champ]").forEach(x => {
      x.value = l[x.dataset.champ];
      x.addEventListener("input", () => {
        l[x.dataset.champ] = x.value;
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

  const MESSAGES = {
    "trop-haute": (c, i) => `${mm(i.hauteur)} de panneaux : dépasse ${mm(CONFIG.hauteurMaxPanneaux)}, cette commande ne tient pas sur une seule palette.`,
    "cote-impose": c => `Pas assez de place dans la pile ${COTES[c.cote].toLowerCase()} pour cette commande entière.`,
    "plus-de-place": () => "Plus assez de place dans les deux piles pour cette commande entière."
  };

  // Recalcule tout sans recréer les champs, pour ne pas perdre le curseur pendant la saisie.
  function actualiser() {
    sauver();
    const infos = new Map(etat.commandes.map(c => [c.id, Calc.calculCommande(c)]));
    const rep = Calc.repartir(etat.commandes.map(c => ({ id: c.id, hauteur: infos.get(c.id).hauteur, cote: c.cote })));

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
      const p = rep.affectation[c.id];
      $(".commande-total", n).textContent = info.hauteur
        ? `${mm(info.hauteur)}${p ? ", palette " + nomPalette(p.cote, p.niveau) : ", non chargée"}` : "";
    }

    // Piles
    const parId = new Map(etat.commandes.map(c => [c.id, c]));
    if (scene) scene.afficher(rep.piles.map((pile, cote) => pile.map((p, niveau) => ({
      nom: nomPalette(cote, niveau),
      blocs: p.ids.flatMap(i => {
        const c = parId.get(i);
        return infos.get(i).lignes.filter(l => l.complete).map(l => ({
          commandeId: i, couleur: couleur(c), hauteur: l.hauteur, epaisseur: l.epaisseur,
          texte: `${c.nom || "Commande " + c.numero}\n${fmt(l.nombre)} × ${fmt(l.epaisseur)} mm = ${mm(l.hauteur)}`
        }));
      })
    }))));

    const cap = CONFIG.hauteurMaxPanneaux, hMax = CONFIG.hauteurMaxChargement, bois = CONFIG.hauteurPaletteBois;
    $("#palettes").replaceChildren(...rep.piles.map((pile, cote) => {
      const carte = el("div", "pile"), haut = el("div", "pile-tete"), libre = hMax - rep.hauteurs[cote];
      haut.append(el("b", "", COTES[cote]), el("span", "", `${fmt(rep.hauteurs[cote])} / ${mm(hMax)}`));
      carte.append(haut);
      // De haut en bas, comme dans le camion
      pile.map((p, niveau) => {
        const l = el("div", "pal"), jauge = el("div", "jauge");
        for (const i of p.ids) {
          const c = parId.get(i), h = infos.get(i).hauteur, part = el("i", "", h / cap > 0.06 ? c.numero : "");
          part.style.width = (h / cap) * 100 + "%"; part.style.background = couleur(c);
          part.title = `${c.nom} : ${mm(h)}`;
          jauge.append(part);
        }
        const reste = Math.min(cap - p.charge, libre);
        l.append(el("b", "", nomPalette(cote, niveau)), jauge,
          el("span", "", mm(p.charge)), el("small", "", reste < 0.005 ? "pleine" : `reste ${fmt(reste)}`));
        return l;
      }).reverse().forEach(l => carte.append(l));
      const nouvelle = Math.min(cap, libre - bois);
      carte.append(el("p", "reste", nouvelle < 0.005 ? "Plus de place pour une nouvelle palette"
        : `Nouvelle palette possible : ${mm(nouvelle)} de panneaux`));
      return carte;
    }));

    const hors = etat.commandes.filter(c => rep.refus[c.id]);
    $("#alerte").textContent = hors.length ? `${hors.length > 1 ? "Commandes non chargées" : "Commande non chargée"} : ${hors.map(c => c.nom || "Commande " + c.numero).join(", ")}` : "";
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
  $("#vider").addEventListener("click", () => {
    if (!confirm("Effacer toutes les commandes de ce chargement ?")) return;
    etat.commandes = [];
    if (scene) scene.surbrillance = null;
    dessinerCommandes();
  });

  // ---------- Convertisseur ----------
  function dessinerConversions() {
    $("#conversions").replaceChildren(...etat.conversions.map(v => {
      const n = $("#t-conversion").content.firstElementChild.cloneNode(true);
      n.querySelectorAll("[data-champ]").forEach(x => {
        x.value = v[x.dataset.champ];
        x.addEventListener("input", () => { v[x.dataset.champ] = x.value; actualiserConversions(); });
      });
      $(".copier", n).addEventListener("click", async e => {
        const b = e.currentTarget;
        const ok = await copier(b.dataset.valeur);
        b.textContent = ok ? "Copié" : "Échec";
        setTimeout(() => { b.textContent = "Copier"; }, 1500);
      });
      const s = $(".suppr", n);
      s.hidden = etat.conversions.length === 1;
      s.addEventListener("click", () => { etat.conversions.splice(etat.conversions.indexOf(v), 1); dessinerConversions(); });
      return n;
    }));
    actualiserConversions();
  }

  function actualiserConversions() {
    sauver();
    const d = CONFIG.decimalesM2;
    const arrondi = x => Math.round((x + 1e-9) * 10 ** d) / 10 ** d;
    let total = 0, complets = 0;
    document.querySelectorAll(".conversion").forEach((n, k) => {
      const v = etat.conversions[k], L = Calc.lireNombre(v.longueur), l = Calc.lireNombre(v.largeur), nb = Calc.lireNombre(v.nombre);
      const entier = nb && Number.isInteger(nb), ok = L && l && entier;
      const exact = ok ? Calc.m2DepuisPanneaux(L, l, nb) : 0, m2 = arrondi(exact);
      if (ok) { total += m2; complets++; }
      $("output", n).textContent = ok ? fmt(m2, d, true) + " m²" : "";
      const b = $(".copier", n);
      b.disabled = !ok;
      b.dataset.valeur = m2.toFixed(d).replace(".", ",");
      $("small", n).textContent = nb && !entier ? "Le nombre de panneaux doit être entier."
        : L && l ? `${fmt(Calc.surfacePanneau(L, l), 4)} m² par panneau` : "";
    });
    $("#total-m2").textContent = complets > 1 ? `Total : ${fmt(total, d, true)} m²` : "";
  }

  async function copier(texte) {
    try { await navigator.clipboard.writeText(texte); return true; } catch (e) { /* on tente l'ancienne méthode */ }
    const t = el("textarea"); t.value = texte; document.body.append(t); t.select();
    const ok = document.execCommand("copy"); t.remove();
    return ok;
  }

  $("#ajouter-conversion").addEventListener("click", () => {
    const der = etat.conversions[etat.conversions.length - 1];
    etat.conversions.push(Object.assign(nouvelleConversion(), der ? { longueur: der.longueur, largeur: der.largeur } : {}));
    dessinerConversions();
    $(".conversion:last-child input").focus();
  });
  // ---------- Onglets ----------
  const HASH = { chargement: "", convertisseur: "#m2", reglages: "#dimensions" };
  // L'onglet Réglages garde le camion à l'écran et remplace la colonne des commandes.
  function onglet(nom) {
    $("#convertisseur").hidden = nom !== "convertisseur";
    $("#chargement").hidden = nom === "convertisseur";
    $("#colonne-commandes").hidden = nom !== "chargement";
    $("#reglages").hidden = nom !== "reglages";
    for (const o of Object.keys(HASH)) $("#onglet-" + o).setAttribute("aria-selected", o === nom);
  }
  document.querySelectorAll('[role="tab"]').forEach(b => b.addEventListener("click", () => {
    const nom = b.getAttribute("aria-controls");
    history.replaceState(null, "", HASH[nom] || location.pathname + location.search);
    onglet(nom);
  }));
  onglet(Object.keys(HASH).find(o => HASH[o] && HASH[o] === location.hash) || "chargement");

  dessinerCommandes();
  dessinerConversions();
  dessinerReglages();
})();
