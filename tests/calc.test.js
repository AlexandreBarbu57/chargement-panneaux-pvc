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
const cmd = (id, hauteur, cote = null) => ({ id, hauteur, cote });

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
  for (const c of cs) assert.ok(!!vus[c.id] !== !!r.refus[c.id]);
}
// Énumération complète : [commandes non chargées, palettes] optimal
function forceBrute(cs) {
  let best = [Infinity, Infinity];
  const pals = [];
  (function f(k, reste) {
    if (k === cs.length) {
      for (let m = 0; m < 1 << pals.length; m++) {
        const h = [0, 0];
        let ok = true;
        pals.forEach((p, i) => {
          const k2 = (m >> i) & 1;
          h[k2] += 150 + p.reduce((t, c) => t + c.hauteur, 0);
          if (p.some(c => c.cote != null && c.cote !== k2)) ok = false;
        });
        if (ok && h[0] <= 2540 && h[1] <= 2540 && (reste < best[0] || (reste === best[0] && pals.length < best[1]))) best = [reste, pals.length];
      }
      return;
    }
    const c = cs[k];
    f(k + 1, reste + 1);
    if (c.hauteur > 1120) return;
    for (const p of pals.slice()) if (p.reduce((t, x) => t + x.hauteur, 0) + c.hauteur <= 1120) { p.push(c); f(k + 1, reste); p.pop(); }
    pals.push([c]); f(k + 1, reste); pals.pop();
  })(0, 0);
  return best;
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
let g = 7;
const alea = () => (g = (g * 16807) % 2147483647) / 2147483647;
const tirage = (n, max) => Array.from({ length: n }, (_, i) => cmd("c" + i, Math.ceil(alea() * max), alea() < 0.2 ? Math.floor(alea() * 2) : null));
test("optimal : comparé à l'énumération complète sur 400 cas", () => {
  for (let k = 0; k < 400; k++) {
    const cs = tirage(1 + Math.floor(alea() * 7), 1150), r = C.repartir(cs), b = forceBrute(cs);
    verifier(cs, r);
    assert.equal([Object.keys(r.refus).length, nbPalettes(r)].join(), b.join());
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
