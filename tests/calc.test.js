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
test("m² vers panneaux", () => {
  assert.equal(C.panneauxDepuisM2(3000, 1200, 36).nombre, 10);
  assert.equal(C.panneauxDepuisM2(3050, 1220, 37.21).nombre, 10);
  const r = C.panneauxDepuisM2(3000, 1200, 37);
  assert.equal(r.nombre, 11); assert.equal(r.juste, false);
  assert.equal(C.panneauxDepuisM2(3000, 1200, 0.1).nombre, 1);
});
test("aller-retour panneaux / m² arrondis à 2 ou 3 décimales", () => {
  for (const [L, l] of [[3050, 1220], [2030, 1015], [2440, 1220], [1250, 805]])
    for (const f of [100, 1000]) for (let n = 1; n <= 560; n++) {
      const m2 = Math.round(C.m2DepuisPanneaux(L, l, n) * f) / f;
      const r = C.panneauxDepuisM2(L, l, m2);
      assert.equal(r.nombre, n); assert.ok(r.juste);
    }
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
  r.piles.forEach((pile, cote) => {
    let h = 0;
    for (const p of pile) {
      const somme = p.ids.reduce((t, id) => t + cs.find(c => c.id === id).hauteur, 0);
      assert.ok(somme <= 1120 && somme > 0);
      assert.equal(p.charge, somme);
      for (const id of p.ids) {
        assert.ok(!vus[id]); vus[id] = true;
        const c = cs.find(x => x.id === id);
        assert.ok(c.cote == null || c.cote === cote);
      }
      h += 150 + somme;
    }
    assert.ok(h <= 2540);
    assert.equal(r.hauteurs[cote], h);
  });
  const w = r.piles.map(pile => Math.max(0, ...pile.flatMap(p => p.ids.map(id => cs.find(c => c.id === id).largeur))));
  assert.ok(w[0] + w[1] <= 2480);
  for (const pile of r.piles) for (let i = 1; i < pile.length; i++) assert.ok(pile[i].largeur <= pile[i - 1].largeur);
  for (const c of cs) assert.ok(!!vus[c.id] !== !!r.refus[c.id]);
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
        if (ok && w[0] + w[1] <= 2480 && h[0] <= 2540 && h[1] <= 2540) best = Math.min(best, pals.length);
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

test("1120 mm passe, 1121 mm ne passe pas", () => {
  assert.ok(C.repartir([cmd("a", 1120)]).affectation.a);
  assert.equal(C.repartir([cmd("a", 1121)]).refus.a, "trop-haute");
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
  assert.equal(Object.values(r.refus).join(), "cote-impose");
});
test("réorganise quand l'ordre de saisie bloque", () => {
  const cs = [300, 300, 400, 820, 820, 720, 1120].map((x, i) => cmd("c" + i, x)), r = C.repartir(cs);
  verifier(cs, r); assert.equal(Object.keys(r.refus).length, 0);
});
test("côté imposé respecté", () => {
  const cs = [cmd("a", 800), cmd("b", 500, 1), cmd("c", 700, 1)], r = C.repartir(cs);
  verifier(cs, r); assert.equal(r.affectation.b.cote, 1); assert.equal(r.affectation.c.cote, 1);
});
test("largeurs : 2 x 1300 sur la même pile, jamais côte à côte", () => {
  const cs = [cmd("a", 1000, null, 1300), cmd("b", 1000, null, 1300)], r = C.repartir(cs);
  verifier(cs, r); assert.equal(r.affectation.a.cote, r.affectation.b.cote);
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
  verifier(cs, r); assert.equal(Object.keys(r.refus).length, 0); assert.equal(r.affectation.a.cote, r.affectation.b.cote);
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
