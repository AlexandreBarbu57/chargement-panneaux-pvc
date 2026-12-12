/* Ouvrir tests/index.html dans un navigateur pour lancer les vérifications. */
(function () {
const C = window.Calc;
const resultats = [];
const assert = {
  ok(v) { if (!v) throw new Error("attendu vrai, reçu " + v); },
  equal(a, b) { if (a !== b) throw new Error("attendu " + b + ", reçu " + a); },
  notEqual(a, b) { if (a === b) throw new Error("valeurs identiques : " + a); }
};
const test = (nom, f) => { try { f(); resultats.push([true, nom]); } catch (e) { resultats.push([false, nom + " : " + e.message]); } };
const cmd = (id, hauteur, cote = null, largeur = 1150) => ({ id, hauteur, cote, largeur });

test("lecture des nombres", () => {
  assert.equal(C.lireNombre("12,5"), 12.5);
  assert.equal(C.lireNombre("1 200"), 1200);
  for (const v of ["", "abc", "-3", "0", null, "1,2,3", "1e3"]) assert.equal(C.lireNombre(v), null);
});
test("surface d'un panneau arrondie à 2 décimales au supérieur, puis multipliée", () => {
  assert.equal(C.surfacePanneau(3050, 2050), 6.26);          // 6,2525
  assert.equal(C.surfacePanneau(3050, 1220), 3.73);          // 3,721
  assert.equal(C.surfacePanneau(2440, 1220), 2.98);          // 2,9768
  assert.equal(C.surfacePanneau(2030, 1015), 2.07);          // 2,06045
  for (const [L, l, s] of [[3000, 1150, 3.45], [3000, 1200, 3.6], [2500, 1220, 3.05], [4050, 2050, 8.31]])
    assert.equal(C.surfacePanneau(L, l), s);                 // juste : inchangée (8,3025 -> 8,31)
  assert.equal(C.m2DepuisPanneaux(3050, 2050, 10), 62.6);    // et non 62,525
  assert.equal(C.m2DepuisPanneaux(3050, 1220, 7), 26.11);
  assert.equal(C.m2DepuisPanneaux(2440, 1220, 3), 8.94);
  assert.equal(C.m2DepuisPanneaux(3000, 1150, 7), 24.15);
});
test("m² vers panneaux", () => {
  assert.equal(C.panneauxDepuisM2(3000, 1200, 36).nombre, 10);
  assert.equal(C.panneauxDepuisM2(3050, 1220, 37.3).nombre, 10);
  assert.equal(C.panneauxDepuisM2(3050, 2050, 62.6).nombre, 10);
  const r = C.panneauxDepuisM2(3000, 1200, 37);
  assert.equal(r.nombre, 11); assert.equal(r.juste, false);
  assert.equal(C.panneauxDepuisM2(3000, 1200, 0.1).nombre, 1);
  assert.equal(C.panneauxDepuisM2(3000, 1200, 7.2).nombre, 2);   // juste : pas de panneau en trop
  assert.equal(C.surfacePanneau(50, 50), 0.01);                 // 0,0025 arrondi au supérieur
  assert.equal(C.panneauxDepuisM2(50, 50, 1).nombre, 100);
});
test("lignes : unité, m², autre épaisseur, incomplètes", () => {
  assert.equal(C.calculLigne({ mode: "unite", ep: "24", nombre: "10" }).hauteur, 240);
  assert.equal(C.calculLigne({ mode: "unite", ep: "autre", epAutre: "1,5", nombre: "10" }).hauteur, 15);
  assert.equal(C.calculLigne({ mode: "m2", ep: "20", longueur: "3000", largeur: "1200", m2: "36" }).hauteur, 200);
  assert.equal(C.calculLigne({ mode: "unite", ep: "24", nombre: "" }).complete, false);
  assert.ok(C.calculLigne({ mode: "unite", ep: "24", nombre: "2,5" }).erreur);
});
// Contrôle des règles, indépendant du calcul
function verifier(cs, r) {
  const vus = {};
  const largeur = x => x.lignes ? Math.max(...x.lignes.map(l => l.largeur)) : cs.find(c => c.id === x.id).largeur;
  r.piles.forEach((pile, cote) => {
    let h = 0;
    for (const p of pile) {
      const somme = p.parts.reduce((t, x) => t + x.hauteur, 0);
      assert.ok(somme <= 1120 + 1e-6 && somme > 0);
      assert.ok(Math.abs(p.charge - somme) < 0.01);
      for (const x of p.parts) {
        const c = cs.find(y => y.id === x.id);
        (vus[x.id] = vus[x.id] || []).push(x);
        assert.ok(c.cote == null || c.cote === cote);
        if (x.lignes) assert.ok(Math.abs(x.hauteur - x.lignes.reduce((t, l) => t + l.nombre * l.epaisseur, 0)) < 0.01);
      }
      h += 150 + somme;
    }
    assert.ok(h <= 2540 + 1e-6);
    assert.ok(Math.abs(r.hauteurs[cote] - h) < 0.05);
  });
  const w = r.piles.map(pile => Math.max(0, ...pile.flatMap(p => p.parts.map(largeur))));
  assert.ok(w[0] + w[1] <= 2450);
  for (const pile of r.piles) for (let i = 1; i < pile.length; i++) assert.ok(pile[i].largeur <= pile[i - 1].largeur);
  for (const c of cs) {
    assert.ok(!!vus[c.id] !== !!r.refus[c.id]);
    if (!vus[c.id]) continue;
    // Entière sur une palette si elle y tient, scindée sinon, sans perdre ni ajouter de panneau
    assert.equal(vus[c.id].length > 1, c.hauteur > 1120);
    assert.equal(r.affectation[c.id].length, vus[c.id].length);
    if (c.lignes) {
      const compte = l => l.reduce((t, x) => { const k = x.epaisseur + "/" + x.largeur; t[k] = (t[k] || 0) + x.nombre; return t; }, {});
      const a = compte(c.lignes), b = compte(vus[c.id].flatMap(x => x.lignes));
      assert.equal(Object.keys(a).sort().map(k => k + ":" + a[k]).join(), Object.keys(b).sort().map(k => k + ":" + b[k]).join());
    } else assert.equal(vus[c.id][0].hauteur, c.hauteur);
  }
}
// Énumération complète : nombre minimum de palettes pour tout charger, Infinity si impossible
function minBrut(cs) {
  let best = Infinity;
  const pals = [];
  (function f(k) {
    if (k === cs.length) {
      for (let m = 0; m < 1 << pals.length; m++) {
        const h = [0, 0], w = [0, 0];
        let ok = true;
        pals.forEach((p, i) => {
          const k2 = (m >> i) & 1;
          h[k2] += 150 + p.reduce((t, c) => t + c.hauteur, 0);
          w[k2] = Math.max(w[k2], ...p.map(c => c.largeur));
          if (p.some(c => c.cote != null && c.cote !== k2)) ok = false;
        });
        if (ok && w[0] + w[1] <= 2450 && h[0] <= 2540 && h[1] <= 2540) best = Math.min(best, pals.length);
      }
      return;
    }
    const c = cs[k];
    if (c.hauteur > 1120) return;
    for (const p of pals.slice()) if (p.reduce((t, x) => t + x.hauteur, 0) + c.hauteur <= 1120) { p.push(c); f(k + 1); p.pop(); }
    pals.push([c]); f(k + 1); pals.pop();
  })(0);
  return best;
}
// Résultat attendu : on accepte dans l'ordre de saisie tout ce qui peut encore tenir
function attendu(cs) {
  const ok = [], non = [];
  for (const c of cs) (minBrut(ok.concat(c)) < Infinity ? ok : non).push(c);
  return [non.map(c => c.id).join(), ok.length ? minBrut(ok) : 0].join("/");
}
const nbPalettes = r => r.piles[0].length + r.piles[1].length;

test("1120 mm reste entière", () => {
  assert.ok(C.repartir([cmd("a", 1120)]).affectation.a);
});
test("une commande reste entière : 600+600 va sur 2 palettes", () => {
  assert.equal(nbPalettes(C.repartir([cmd("a", 600), cmd("b", 600)])), 2);
});
test("4 palettes pleines remplissent exactement 2,54 m", () => {
  const cs = [1, 2, 3, 4].map(i => cmd("c" + i, 1120)), r = C.repartir(cs);
  verifier(cs, r); assert.equal(Object.keys(r.refus).length, 0); assert.equal(r.hauteurs.join(), "2540,2540");
});
test("plus de 2 palettes par pile : 6 commandes de 600 mm sur 6 palettes", () => {
  const cs = [1, 2, 3, 4, 5, 6].map(i => cmd("c" + i, 600)), r = C.repartir(cs);
  verifier(cs, r); assert.equal(Object.keys(r.refus).length, 0);
  assert.equal(r.piles.map(p => p.length).join(), "3,3"); assert.equal(r.hauteurs.join(), "2250,2250");
});
test("hauteur limite : 3 x 696 passe (2538), 3 x 697 ne passe pas (2541)", () => {
  const f = h => [0, 1, 2].map(i => cmd("c" + i, h, 0));
  assert.equal(Object.keys(C.repartir(f(696)).refus).length, 0);
  const r = C.repartir(f(697));
  assert.equal(Object.values(r.refus).join(), "place-imposee");
});
test("réorganise quand l'ordre de saisie bloque", () => {
  const cs = [300, 300, 400, 820, 820, 720, 1120].map((x, i) => cmd("c" + i, x)), r = C.repartir(cs);
  verifier(cs, r); assert.equal(Object.keys(r.refus).length, 0);
});
test("côté imposé respecté", () => {
  const cs = [cmd("a", 800), cmd("b", 500, 1), cmd("c", 700, 1)], r = C.repartir(cs);
  verifier(cs, r); assert.equal(r.affectation.b[0].cote, 1); assert.equal(r.affectation.c[0].cote, 1);
});
test("largeurs : 2 x 1300 sur la même pile, jamais côte à côte", () => {
  const cs = [cmd("a", 1000, null, 1300), cmd("b", 1000, null, 1300)], r = C.repartir(cs);
  verifier(cs, r); assert.equal(r.affectation.a[0].cote, r.affectation.b[0].cote);
});
test("largeurs : 1300 à côté de 1150 ou 900, pile de 1300 complète puis refus", () => {
  for (const l of [900, 1150]) {
    const cs = [cmd("a", 1120, null, 1300), cmd("b", 1120, null, l), cmd("c", 1120, null, 1300), cmd("d", 1120, null, l), cmd("e", 100, null, 1300)], r = C.repartir(cs);
    verifier(cs, r); assert.equal(Object.keys(r.refus).join(), "e");
  }
  const r = C.repartir([1, 2, 3].map(i => cmd("c" + i, 1120, null, 1300)));
  assert.equal(r.refus.c3, "largeur");
});
test("largeurs : les 1150 déjà placés sont regroupés pour laisser une pile aux 1300", () => {
  const cs = [cmd("a", 1120), cmd("b", 1120), cmd("c", 1120, null, 1300), cmd("d", 1120, null, 1300)], r = C.repartir(cs);
  verifier(cs, r); assert.equal(Object.keys(r.refus).length, 0); assert.equal(r.affectation.a[0].cote, r.affectation.b[0].cote);
});
test("largeur d'une commande : celle de sa ligne la plus large, 1150 par défaut", () => {
  const l = (n, w) => ({ mode: "unite", ep: "10", nombre: n, largeurPanneau: w });
  assert.equal(C.calculCommande({ lignes: [l("5", "900"), l("5", "1300")] }).largeur, 1300);
  assert.equal(C.calculCommande({ lignes: [l("5")] }).largeur, 1150);
});
let g = 7;
const alea = () => (g = (g * 16807) % 2147483647) / 2147483647;
const tirage = (n, max) => Array.from({ length: n }, (_, i) => cmd("c" + i, Math.ceil(alea() * max), alea() < 0.2 ? Math.floor(alea() * 2) : null, [900, 1150, 1300][Math.floor(alea() * 3)]));
test("priorité et nombre de palettes : comparés à l'énumération complète sur 400 cas", () => {
  for (let k = 0; k < 400; k++) {
    const cs = tirage(1 + Math.floor(alea() * 7), 1150), r = C.repartir(cs);
    verifier(cs, r);
    const refuses = cs.filter(c => r.refus[c.id]).map(c => c.id).join();
    assert.equal([refuses, nbPalettes(r)].join("/"), attendu(cs));
  }
});
test("camion plein : la dernière commande est refusée, même plus petite ou plus grande", () => {
  for (const h of [300, 1120]) {
    const cs = [1, 2, 3, 4].map(i => cmd("c" + i, 1100)).concat(cmd("der", h)), r = C.repartir(cs);
    verifier(cs, r); assert.equal(Object.keys(r.refus).join(), "der"); assert.equal(r.refus.der, "plus-de-place");
  }
});
test("ajouter une commande n'en fait jamais sortir une autre (100 chargements)", () => {
  for (let k = 0; k < 100; k++) {
    const cs = tirage(14, 900);
    let avant = [];
    for (let n = 1; n <= cs.length; n++) {
      const r = C.repartir(cs.slice(0, n));
      for (const id of avant) assert.ok(r.affectation[id]);
      avant = Object.keys(r.affectation);
    }
  }
});
// Commandes avec lignes [épaisseur, nombre, largeur], pour les scissions
const cmdL = (id, lignes, cote = null) => {
  const l = lignes.map(([epaisseur, nombre, largeur = 1150]) => ({ epaisseur, nombre, largeur, hauteur: epaisseur * nombre }));
  return { id, cote, lignes: l, hauteur: Math.round(l.reduce((t, x) => t + x.hauteur, 0) * 100) / 100, largeur: Math.max(...l.map(x => x.largeur)) };
};
const detail = (r, id) => r.affectation[id].map(x => x.lignes.map(l => l.nombre + "x" + l.epaisseur).join("+")).join(" | ");
test("scission : 50 x 24 mm (1200) donne 46 + 4 panneaux sur 2 palettes", () => {
  const cs = [cmdL("a", [[24, 50]])], r = C.repartir(cs);
  verifier(cs, r); assert.equal(detail(r, "a"), "46x24 | 4x24"); assert.equal(nbPalettes(r), 2);
});
test("scission : les lignes restent entières quand c'est possible", () => {
  const cs = [cmdL("a", [[24, 30], [20, 30]])], r = C.repartir(cs);
  verifier(cs, r); assert.equal(detail(r, "a"), "30x24 | 30x20");
});
test("scission : le surplus partage une palette avec une autre commande", () => {
  const cs = [cmdL("a", [[20, 40]]), cmdL("b", [[20, 66]])], r = C.repartir(cs);
  verifier(cs, r); assert.equal(nbPalettes(r), 2);
});
test("scission : 4480 mm remplit le camion, 4500 mm est refusée", () => {
  const cs = [cmdL("a", [[20, 224]])], r = C.repartir(cs);
  verifier(cs, r); assert.equal(nbPalettes(r), 4); assert.equal(r.hauteurs.join(), "2540,2540");
  assert.equal(C.repartir([cmdL("a", [[20, 225]])]).refus.a, "trop-haute");
});
test("scission : tout ou rien, jamais une partie seule", () => {
  const cs = [cmdL("a", [[20, 168]]), cmdL("b", [[20, 100]]), cmdL("c", [[20, 10]])], r = C.repartir(cs);
  verifier(cs, r); assert.equal(Object.keys(r.refus).join(), "b"); assert.ok(r.affectation.c);
});
test("scission : parties égales si les emplacements restants sont moyens", () => {
  // Chaque pile : 1060 + 480 mm imposés, il reste 640 mm sur la seconde palette. 1120 + 20 ne rentre pas, 580 + 560 rentre.
  const cs = [cmdL("a", [[20, 53]], 0), cmdL("b", [[20, 53]], 1), cmdL("c", [[20, 24]], 0), cmdL("d", [[20, 24]], 1), cmdL("e", [[10, 114]])], r = C.repartir(cs);
  verifier(cs, r); assert.equal(detail(r, "e"), "58x10 | 56x10"); assert.equal(nbPalettes(r), 4);
});
test("scission et largeurs : une commande de 1300 scindée reste sur la même pile", () => {
  const cs = [cmdL("a", [[24, 80, 1300]])], r = C.repartir(cs);
  verifier(cs, r); assert.equal(new Set(r.affectation.a.map(x => x.cote)).size, 1);
  const cs2 = [cmdL("a", [[20, 120, 1300]])];
  verifier(cs2, C.repartir(cs2)); assert.equal(C.repartir(cs2).refus.a, "largeur");
});
test("scission : 300 chargements au hasard, règles et priorité respectées", () => {
  const ep = [1.5, 2, 4, 6, 10, 15, 19, 20, 24, 28, 32];
  let scindees = 0;
  for (let k = 0; k < 300; k++) {
    const cs = Array.from({ length: 1 + Math.floor(alea() * 7) }, (_, i) => cmdL("c" + i,
      Array.from({ length: 1 + Math.floor(alea() * 3) }, () => [ep[Math.floor(alea() * ep.length)], Math.ceil(alea() * 60), [900, 1150, 1300][Math.floor(alea() * 3)]]),
      alea() < 0.15 ? Math.floor(alea() * 2) : null));
    let avant = [];
    for (let n = 1; n <= cs.length; n++) {
      const r = C.repartir(cs.slice(0, n));
      verifier(cs.slice(0, n), r);
      for (const id of avant) assert.ok(r.affectation[id]);
      avant = Object.keys(r.affectation);
      if (n === cs.length) scindees += Object.values(r.affectation).filter(x => x.length > 1).length;
    }
  }
  assert.ok(scindees > 100);
});
test("capacité du camion : 4480 mm de panneaux", () => { assert.equal(C.capaciteCamion(), 4480); });
// ---------- Chargements : semi 18 fers, semi 9 + 3 fers, porteur ----------
// Contrôle des règles pour n'importe quel chargement
function verifierPlan(cs, r) {
  const pl = r.plan, vus = {};
  const pile = x => pl.piles[x];
  r.piles.forEach((palettes, k) => {
    let h = 0;
    for (let i = 0; i < palettes.length; i++) {
      const p = palettes[i], somme = p.parts.reduce((t, x) => t + x.hauteur, 0);
      assert.ok(somme <= 1120 + 1e-6 && somme > 0);
      if (i) assert.ok(p.largeur <= palettes[i - 1].largeur);
      for (const x of p.parts) {
        const c = cs.find(y => y.id === x.id);
        (vus[x.id] = vus[x.id] || []).push(x);
        if (c.place) assert.equal(pile(k).id, c.place);
        if (pile(k).longueurRequise) assert.ok(c.longueur != null && c.longueur <= pile(k).longueurMax);
        else assert.ok(c.longueur == null || c.longueur <= pile(k).longueurMax);
      }
      h += 150 + somme;
    }
    assert.ok(h <= pile(k).hMax + 1e-6);
  });
  for (const g of pl.groupes) assert.ok(g.piles.reduce((t, k) => t + r.largeurs[k], 0) <= g.max + 1e-6);
  for (const c of cs) {
    assert.ok(!!vus[c.id] !== !!r.refus[c.id]);
    if (vus[c.id]) assert.ok(Math.abs(vus[c.id].reduce((t, x) => t + x.hauteur, 0) - c.hauteur) < 0.01);
  }
}
const cmdP = (id, hauteur, o = {}) => Object.assign({ id, hauteur, largeur: 1150, longueur: null, place: null }, o);
test("emplacements de chaque chargement", () => {
  const ids = id => C.plan(id).piles.map(p => p.id + ":" + p.hMax).join();
  assert.equal(ids("semi-9"), "g:2540,d:2540");
  assert.equal(ids("semi-18"), "t:2540");          // 13400 - 2 x 6000 = 1400 : une pile en travers
  assert.equal(ids("semi-12"), "t:2540,fg:1950,fd:1950"); // sur les fers : 2700 - 750
  assert.equal(ids("porteur"), "ta:2540,tb:2540");   // 7820 - 6000 = 1820 : 2 palettes de 900
  assert.equal(C.plan("inconnu").id, "semi-9");
  assert.equal(C.plan("semi-18").piles[0].longueurMax, 2450);
});
test("capacités : semi 9 fers 4480 / 5080, semi 18 fers 2240, semi 9 + 3 fers 5540, porteur 2240", () => {
  assert.equal(["semi-9", "semi-18", "semi-12", "porteur"].map(C.capaciteCamion).join(), "4480,2240,5540,2240");
  assert.equal(C.hauteurMaxTotale("semi-9"), 5080);
  assert.equal(C.capacitePile(1950), 1650);
});
test("en travers : longueur saisie et au plus 2450 mm", () => {
  const o = { chargement: "semi-18" };
  const cs = [cmdP("a", 500), cmdP("b", 500, { longueur: 3050 }), cmdP("c", 500, { longueur: 2440 })], r = C.repartir(cs, o);
  verifierPlan(cs, r);
  assert.equal(r.refus.a, "longueur"); assert.equal(r.refus.b, "longueur"); assert.ok(r.affectation.c);
});
test("semi 18 fers : une seule pile entre les fers", () => {
  const cs = [1, 2, 3].map(i => cmdP("c" + i, 1120, { longueur: 2000 })), r = C.repartir(cs, { chargement: "semi-18" });
  verifierPlan(cs, r); assert.equal(Object.keys(r.refus).join(), "c3"); assert.equal(r.refus.c3, "plus-de-place");
});
test("porteur : 2 piles en travers de 900, ou une seule plus large", () => {
  const o = { chargement: "porteur" };
  let cs = [1, 2, 3, 4].map(i => cmdP("c" + i, 1120, { largeur: 900, longueur: 2000 })), r = C.repartir(cs, o);
  verifierPlan(cs, r); assert.equal(Object.keys(r.refus).length, 0); assert.equal(r.piles.map(p => p.length).join(), "2,2");
  cs = [cmdP("a", 600, { largeur: 1150, longueur: 2000 }), cmdP("b", 600, { largeur: 900, longueur: 2000 })]; r = C.repartir(cs, o);
  verifierPlan(cs, r); assert.equal(r.affectation.a[0].pile, r.affectation.b[0].pile); // 1150 + 900 > 1820
});
test("semi 9 + 3 fers : sur les fers jusqu'à 2,70 m, en travers si les panneaux sont courts", () => {
  const o = { chargement: "semi-12" };
  const cs = [1, 2, 3, 4].map(i => cmdP("c" + i, 1120)), r = C.repartir(cs, o);
  verifierPlan(cs, r);
  assert.equal(Object.keys(r.refus).join(), "c3,c4"); // longueur inconnue : seulement sur les fers, 1 palette pleine par pile
  const cs2 = [1, 2, 3, 4].map(i => cmdP("c" + i, 1120, { longueur: 2440 })), r2 = C.repartir(cs2, o);
  verifierPlan(cs2, r2); assert.equal(Object.keys(r2.refus).length, 0);
});
test("emplacement imposé (placement manuel)", () => {
  const o = { chargement: "semi-12" };
  const cs = [cmdP("a", 400, { place: "fd" }), cmdP("b", 400, { place: "fd" }), cmdP("c", 400, { longueur: 2000, place: "t" })], r = C.repartir(cs, o);
  verifierPlan(cs, r);
  assert.equal(r.affectation.a[0].pile, 2); assert.equal(r.affectation.b[0].pile, 2); assert.equal(r.affectation.c[0].pile, 0);
  const r2 = C.repartir([cmdP("a", 400, { place: "t" })], o);
  assert.equal(r2.refus.a, "longueur");
  const pleine = [1, 2].map(i => cmdP("c" + i, 1120, { place: "fg" })), r3 = C.repartir(pleine, o);
  verifierPlan(pleine, r3); assert.equal(r3.refus.c2, "place-imposee");
});
test("chargements au hasard : règles respectées, aucune commande ne sort (200 x 4 chargements)", () => {
  for (const chargement of ["semi-9", "semi-18", "semi-12", "porteur"]) for (let k = 0; k < 50; k++) {
    const pl = C.plan(chargement);
    const cs = Array.from({ length: 2 + Math.floor(alea() * 9) }, (_, i) => cmdP("c" + i, Math.ceil(alea() * 1300), {
      largeur: [900, 1150, 1300][Math.floor(alea() * 3)],
      longueur: alea() < 0.3 ? null : [2000, 2440, 3050][Math.floor(alea() * 3)],
      place: alea() < 0.15 ? pl.piles[Math.floor(alea() * pl.piles.length)].id : null
    }));
    let avant = [];
    for (let n = 1; n <= cs.length; n++) {
      const r = C.repartir(cs.slice(0, n), { chargement });
      verifierPlan(cs.slice(0, n), r);
      for (const id of avant) assert.ok(r.affectation[id], chargement + " : " + id + " sortie");
      avant = Object.keys(r.affectation);
    }
  }
});
let pire = 0;
test("30 commandes : règles respectées et calcul en moins d'une seconde", () => {
  for (let k = 0; k < 60; k++) {
    const cs = tirage(8 + Math.floor(alea() * 23), 150 + alea() * 900);
    const t = performance.now(), r = C.repartir(cs);
    pire = Math.max(pire, performance.now() - t);
    verifier(cs, r);
  }
  assert.ok(pire < 1000);
});
resultats.push([true, "calcul le plus long : " + Math.round(pire) + " ms"]);

for (const [ok, texte] of resultats) {
  const li = document.createElement("li");
  li.textContent = (ok ? "OK : " : "ÉCHEC : ") + texte;
  li.style.color = ok ? "#1c6b45" : "#b3261e";
  document.querySelector("#resultats").append(li);
}
})();
