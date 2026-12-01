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
const cmd = (id, hauteur, palette = null) => ({ id, hauteur, palette });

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
test("1120 mm passe, 1121 mm ne passe pas", () => {
  assert.equal(C.repartir([cmd("a", 1120)]).affectation.a, 0);
  assert.equal(C.repartir([cmd("a", 1121)]).refus.a, "trop-haute");
});
test("une commande reste entière : 600+600 va sur 2 palettes", () => {
  const r = C.repartir([cmd("a", 600), cmd("b", 600)]);
  assert.notEqual(r.affectation.a, r.affectation.b);
});
test("réorganise quand l'ordre de saisie bloque", () => {
  const h = [300, 300, 400, 820, 820, 720, 1120];
  const r = C.repartir(h.map((x, i) => cmd("c" + i, x)));
  assert.equal(Object.keys(r.refus).length, 0);
});
test("palette imposée respectée, ou refusée si pleine", () => {
  const r = C.repartir([cmd("a", 800), cmd("b", 500, 0), cmd("c", 700, 0)]);
  assert.equal(r.affectation.b, 0);
  assert.equal(r.refus.c, "palette-imposee");
  assert.equal(r.affectation.a, 1);
});
test("une commande en trop est signalée", () => {
  const r = C.repartir([1, 2, 3, 4, 5].map(i => cmd("c" + i, 700)));
  assert.equal(Object.values(r.refus).filter(x => x === "plus-de-place").length, 1);
});
test("cas aléatoires : jamais de dépassement, temps raisonnable", () => {
  let g = 7; const alea = () => (g = (g * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 60; k++) {
    const cs = Array.from({ length: 1 + Math.floor(alea() * 30) }, (_, i) => cmd("c" + i, Math.ceil(alea() * 500)));
    const t = Date.now(), r = C.repartir(cs);
    assert.ok(Date.now() - t < 1000);
    const s = [0, 0, 0, 0];
    cs.forEach(c => { if (c.id in r.affectation) s[r.affectation[c.id]] += c.hauteur; else assert.ok(r.refus[c.id]); });
    s.forEach((x, i) => { assert.ok(x <= 1120); assert.equal(x, r.charge[i]); });
  }
});

for (const [ok, texte] of resultats) {
  const li = document.createElement("li");
  li.textContent = (ok ? "OK : " : "ÉCHEC : ") + texte;
  li.style.color = ok ? "#1c6b45" : "#b3261e";
  document.querySelector("#resultats").append(li);
}
})();
