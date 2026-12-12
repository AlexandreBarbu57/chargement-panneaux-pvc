/*
 * Vue 3D du camion, en WebGL2 sans bibliothèque externe.
 * Repère en mètres : x = longueur (0 = avant de la remorque), y = hauteur, z = largeur (z > 0 = gauche).
 */
(function (root) {
  const CONFIG = root.CONFIG;
  const M = 1 / 1000;

  // ---------- Mathématiques ----------
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
  function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
    return o;
  }
  function perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  }
  function lookAt(eye, cible) {
    const z = norm(sub(eye, cible)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    return { x, y, z, m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]) };
  }
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

  // ---------- Géométrie ----------
  const FACES = [
    [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
    [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
    [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]],
    [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
    [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
    [[0, 0, -1], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]]
  ];
  const ARETES = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]];

  // Un maillage = triangles + lignes. Sommet : position(3) normale(3) couleur(4) épaisseur(1) hauteur locale(1)
  class Maillage {
    constructor() { this.tri = []; this.lig = []; }
    boite(a, b, couleur, o = {}) {
      const c = [...couleur, o.alpha == null ? 1 : o.alpha];
      for (const [n, q] of FACES) for (const i of [0, 1, 2, 0, 2, 3]) {
        const p = q[i].map((t, k) => (t ? b[k] : a[k]));
        this.tri.push(...p, ...n, ...c, o.rayure || 0, p[1] - a[1]);
      }
      if (o.arete) this.contour(a, b, o.arete, o.areteAlpha);
    }
    contour(a, b, couleur, alpha = 1) {
      const s = [];
      for (let i = 0; i < 8; i++) s.push([i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]]);
      for (const [i, j] of ARETES) this.ligne(s[i], s[j], couleur, alpha);
    }
    ligne(p, q, couleur, alpha = 1) {
      for (const v of [p, q]) this.lig.push(...v, 0, 0, 0, ...couleur, alpha, 0, 0);
    }
    tirets(p, q, couleur, alpha, pas = 0.12) {
      const n = Math.max(1, Math.round(Math.hypot(...sub(q, p)) / pas));
      const pt = t => p.map((v, k) => v + (q[k] - v) * t);
      for (let i = 0; i < n; i++) this.ligne(pt(i / n), pt((i + 0.55) / n), couleur, alpha);
    }
    contourTirets(a, b, couleur, alpha) {
      const s = [];
      for (let i = 0; i < 8; i++) s.push([i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]]);
      for (const [i, j] of ARETES) if (Math.hypot(...sub(s[i], s[j])) > 0.02) this.tirets(s[i], s[j], couleur, alpha);
    }
    roue(x, y, z, r, l, couleur, centre) {
      const N = 28;
      for (let i = 0; i < N; i++) {
        const t = [i, i + 1].map(k => (k / N) * Math.PI * 2);
        const p = t.map(v => [x + Math.cos(v) * r, y + Math.sin(v) * r]);
        const nrm = t.map(v => [Math.cos(v), Math.sin(v), 0]);
        const v = (pt, zz, n, c) => this.tri.push(pt[0], pt[1], zz, ...n, ...c, 1, 0, 0);
        for (const [a, zz] of [[0, z], [1, z], [1, z + l], [0, z], [1, z + l], [0, z + l]]) v(p[a], zz, nrm[a], couleur);
        for (const [zz, n] of [[z, [0, 0, -1]], [z + l, [0, 0, 1]]]) {
          v([x, y], zz, n, couleur); v(p[0], zz, n, couleur); v(p[1], zz, n, couleur);
          const e = zz + n[2] * 0.006, petit = p.map(k => [x + (k[0] - x) * 0.55, y + (k[1] - y) * 0.55]);
          v([x, y], e, n, centre); v(petit[0], e, n, centre); v(petit[1], e, n, centre);
        }
      }
    }
  }

  // ---------- Positions ----------
  const SOL = 1.15; // hauteur du plancher de la remorque
  const X_FER = 0.05;
  let PLAN, R, F, P, X0, X1, X_ARR, X_BOIS;
  // Relit CONFIG et le chargement : appelé au démarrage et à chaque changement
  function mesurer(plan) {
    PLAN = plan;
    R = { L: plan.camion.longueur * M, l: plan.camion.largeur * M, h: plan.camion.hauteur * M };
    F = { L: CONFIG.fer.longueur * M, l: CONFIG.fer.largeur * M, h: CONFIG.fer.hauteur * M, nl: CONFIG.fer.enLargeur, av: plan.fersAvant, ar: plan.fersArriere };
    P = { L: CONFIG.paletteBois.longueur * M, h: CONFIG.hauteurPaletteBois * M };
    // Longueur libre entre les fers avant et les fers arrière (ou le fond)
    X_ARR = R.L - F.L - 0.02;
    X0 = F.av ? X_FER + F.L : 0.02;
    X1 = F.ar ? X_ARR : R.L;
    // 40 cm de jeu derrière les palettes fer, moins si la place est juste
    X_BOIS = X0 + Math.min(0.4, Math.max(0.05, X1 - X0 - P.L));
  }

  const ENCRE = rgb("#1d2730"), ACIER = rgb("#7c8892"), ACIER2 = rgb("#5d6871"), BOIS = rgb("#c9a06a"), BOIS2 = rgb("#a9824f");

  function decor() {
    const m = new Maillage();
    const z = R.l / 2;
    // Plancher, châssis, roues
    m.boite([0, SOL - 0.14, -z], [R.L, SOL, z], rgb("#b9c1c7"), { arete: ENCRE, areteAlpha: 0.5 });
    m.boite([1.2, SOL - 0.42, -0.5], [R.L - 0.1, SOL - 0.14, -0.32], ACIER2);
    m.boite([1.2, SOL - 0.42, 0.32], [R.L - 0.1, SOL - 0.14, 0.5], ACIER2);
    const porteur = R.L < 9;
    for (const x of (porteur ? [R.L - 2.3] : [R.L - 4.7, R.L - 3.4, R.L - 2.1]).filter(v => v > 1.6)) {
      m.roue(x, 0.5, z - 0.36, 0.5, 0.34, rgb("#2b3238"), rgb("#98a3ab"));
      m.roue(x, 0.5, -z + 0.02, 0.5, 0.34, rgb("#2b3238"), rgb("#98a3ab"));
    }
    // Tracteur simplifié
    m.boite([-3.5, 0.55, -0.5], [1.4, 0.85, 0.5], ACIER2);
    m.boite([-3.7, 0.75, -1.2], [-1.6, 3.5, 1.2], rgb("#e3e8eb"), { arete: ENCRE, areteAlpha: 0.45 });
    m.boite([-3.72, 2.1, -1.05], [-3.69, 3.0, 1.05], rgb("#3c4a55"));
    m.boite([-3.3, 2.1, -1.21], [-2.4, 2.95, 1.21], rgb("#3c4a55"));
    for (const x of porteur ? [-2.9] : [-2.9, 0.3]) {
      m.roue(x, 0.5, z - 0.36, 0.5, 0.34, rgb("#2b3238"), rgb("#98a3ab"));
      m.roue(x, 0.5, -z + 0.02, 0.5, 0.34, rgb("#2b3238"), rgb("#98a3ab"));
    }
    // Structure de la remorque
    const haut = SOL + R.h;
    for (const s of [-z, z]) {
      m.ligne([0, haut, s], [R.L, haut, s], ENCRE, 0.45);
      for (const x of [0, R.L / 3, (R.L * 2) / 3, R.L]) m.ligne([x, SOL, s], [x, haut, s], ENCRE, x === 0 || x === R.L ? 0.5 : 0.18);
    }
    for (const x of [0, R.L]) m.ligne([x, haut, -z], [x, haut, z], ENCRE, 0.45);
    // Palettes fer, à l'avant puis à l'arrière
    for (const [x, niveaux] of [[X_FER, F.av], [X_ARR, F.ar]]) for (let n = 0; n < niveaux; n++) for (let c = 0; c < F.nl; c++) {
      const jeu = Math.max(0, (R.l - F.nl * F.l) / (F.nl + 1));
      ferPalette(m, x, SOL + n * F.h, -z + jeu + c * (F.l + jeu));
    }
    return m;
  }

  function ferPalette(m, x, y, z) {
    const b = 0.05, H = F.h - 0.015;
    const o = { arete: ENCRE, areteAlpha: 0.16 };
    m.boite([x + 0.08, y + b, z + b + 0.01], [x + F.L - 0.08, y + H - 0.1, z + F.l - b - 0.01], rgb("#dfe4e7"), o);
    for (const zz of [z, z + F.l - b]) {
      m.boite([x, y, zz], [x + F.L, y + b, zz + b], ACIER, o);
      for (let i = 0; i < 5; i++) {
        const xx = x + (i * (F.L - b)) / 4;
        m.boite([xx, y, zz], [xx + b, y + H, zz + b], ACIER, o);
      }
    }
    for (let i = 0; i < 5; i++) {
      const xx = x + (i * (F.L - b)) / 4;
      m.boite([xx, y, z], [xx + b, y + b, z + F.l], ACIER2);
    }
  }

  // Palette bois de Lx (le long du camion) sur Lz (en travers) : semelles dans le sens long, planches dessus
  function paletteBois(m, x, y, z, Lx, Lz) {
    const o = { arete: rgb("#5a4020"), areteAlpha: 0.45 }, long = Lx >= Lz, haut = y + P.h - 0.03;
    for (const k of [0, 0.5, 1]) {
      if (long) { const zz = z + k * (Lz - 0.1); m.boite([x, y, zz], [x + Lx, haut, zz + 0.1], BOIS2, o); }
      else { const xx = x + k * (Lx - 0.1); m.boite([xx, y, z], [xx + 0.1, haut, z + Lz], BOIS2, o); }
    }
    const L = long ? Lx : Lz, n = Math.max(4, Math.round(L / 0.27)), pas = L / n;
    for (let i = 0; i < n; i++) {
      const u = i * pas + 0.02, v = (i + 1) * pas - 0.02;
      if (long) m.boite([x + u, haut, z], [x + v, y + P.h, z + Lz], BOIS, o);
      else m.boite([x, haut, z + u], [x + Lx, y + P.h, z + v], BOIS, o);
    }
  }

  // ---------- Shaders ----------
  const VS = `#version 300 es
  layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 c; layout(location=3) in vec2 s;
  uniform mat4 vp; out vec3 vn; out vec4 vc; out vec2 vs;
  void main(){ vn=n; vc=c; vs=s; gl_Position=vp*vec4(p,1.); }`;
  const FS = `#version 300 es
  precision highp float; in vec3 vn; in vec4 vc; in vec2 vs; out vec4 o;
  void main(){
    vec3 col=vc.rgb;
    if(dot(vn,vn)>.1){
      vec3 n=normalize(vn);
      float e=.74+.14*n.y+.28*max(0.,dot(n,normalize(vec3(.45,.75,.6))));
      col*=min(e,1.06);
      if(vs.x>0.&&abs(n.y)<.5){
        float f=vs.y/vs.x, w=fwidth(f), d=abs(fract(f-.5)-.5);
        float t=(1.-smoothstep(w*.5,w*1.3,d))*(1.-smoothstep(.18,.5,w));
        col*=1.-.38*t;
      }
    }
    o=vec4(col,vc.a);
  }`;
  const VS_OMBRE = `#version 300 es
  layout(location=0) in vec2 p; uniform mat4 vp; uniform float longueur, largeur; out vec2 q;
  void main(){ q=p; gl_Position=vp*vec4((longueur-3.7)*.5+p.x*(longueur+3.7)*.64,0.,p.y*(largeur*.5+2.16),1.); }`;
  const FS_OMBRE = `#version 300 es
  precision highp float; in vec2 q; out vec4 o;
  void main(){ vec2 d=max(abs(q)-vec2(.74,.22),0.)/vec2(.26,.78); float a=1.-smoothstep(0.,1.,length(d)); o=vec4(.11,.15,.19,a*.26); }`;

  // ---------- Scène ----------
  class Scene3D {
    constructor(canvas, calque, plan) {
      this.canvas = canvas; this.calque = calque;
      const gl = (this.gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: false }));
      if (!gl) throw new Error("WebGL2 indisponible");
      this.prog = this.programme(VS, FS); this.progOmbre = this.programme(VS_OMBRE, FS_OMBRE);
      this.dynamique = null;
      this.ombre = gl.createVertexArray();
      gl.bindVertexArray(this.ombre);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      this.plan = plan;
      this.mesures();
      this.cam = JSON.parse(JSON.stringify(this.vues.perspective));
      this.piles = []; this.zones = []; this.colonnes = []; this.etiquettes = []; this.surbrillance = null;
      this.prise = null; this.cible = null; this.surcouche = null;
      this.evenements();
      new ResizeObserver(() => this.dessiner()).observe(canvas);
      canvas.addEventListener("webglcontextlost", e => e.preventDefault());
      canvas.addEventListener("webglcontextrestored", () => {
        this.prog = this.programme(VS, FS); this.progOmbre = this.programme(VS_OMBRE, FS_OMBRE);
        location.reload();
      });
    }

    mesures() {
      mesurer(this.plan);
      // Cadre sur la remorque, ou sur les palettes si elles dépassent
      const t = (Math.max(R.L, 7.8) + 3.7) / 17.3, k = Math.max(0.5, t * 0.8 + 0.2), x = v => (v + 3.7) * t - 3.7;
      this.vues = {
        perspective: { az: 0.98, el: 0.3, dist: 14.6 * k, cible: [x(6.2), 1.95, 0] },
        cote: { az: Math.PI / 2, el: 0.06, dist: 17.5 * k, cible: [x(5), 2, 0] },
        arriere: { az: 0, el: 0.1, dist: 9.8, cible: [R.L - Math.min(4.6, R.L * 0.45), 2.2, 0] },
        dessus: { az: Math.PI / 2, el: 1.5, dist: 18 * k, cible: [x(5), 1.5, 0] }
      };
      this.liberer(this.statique);
      this.statique = this.envoyer(decor());
    }

    // À appeler après une modification de CONFIG ou du chargement
    configurer(plan) { this.plan = plan; this.piles = []; this.mesures(); this.reconstruire(); this.vue("perspective"); }

    liberer(m) {
      if (m) for (const k of ["tri", "lig"]) { this.gl.deleteBuffer(m[k].buf); this.gl.deleteVertexArray(m[k].vao); }
    }

    programme(vs, fs) {
      const gl = this.gl, p = gl.createProgram();
      for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      return { p, vp: gl.getUniformLocation(p, "vp") };
    }

    envoyer(m) {
      const gl = this.gl;
      const faire = d => {
        const vao = gl.createVertexArray(), buf = gl.createBuffer();
        gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW);
        [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 2, 40]].forEach(([i, n, o]) => {
          gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, o);
        });
        return { vao, buf, n: d.length / 12 };
      };
      return { tri: faire(m.tri), lig: faire(m.lig) };
    }

    // piles : une liste par pile du plan, chacune = [{ nom, largeur, longueur, blocs: [{ commandeId, couleur, hauteur, epaisseur,
    // largeur, longueur, texte }] }] de bas en haut
    afficher(piles) { this.piles = piles; this.reconstruire(); }
    surligner(id) { if (id !== this.surbrillance) { this.surbrillance = id; this.reconstruire(); } }

    // Emprise de chaque pile : { x0, x1, z0, z1, y0, y1, travers } en mètres
    emprises() {
      const out = [];
      for (const g of PLAN.groupes) {
        const piles = g.piles.map(k => ({ k, p: PLAN.piles[k], pals: this.piles[k] || [] }));
        const larg = x => Math.max(0, ...x.pals.map(p => p.largeur)) * M;
        if (g.sens === "travers") {
          // Les unes derrière les autres dans la longueur libre, centrées
          const pleines = piles.filter(x => x.pals.length), jeu = 0.05;
          const total = pleines.reduce((t, x) => t + larg(x), 0) + jeu * Math.max(0, pleines.length - 1);
          let x = X0 + Math.max(0.02, (X1 - X0 - total) / 2);
          for (const e of pleines) {
            const lz = Math.max(...e.pals.map(p => (p.longueur || PLAN.camion.largeur) * M));
            out[e.k] = { x0: x, x1: x + larg(e), z0: -lz / 2, z1: lz / 2, y0: SOL, y1: SOL + e.p.hMax * M, travers: true };
            x += larg(e) + jeu;
          }
          // Une seule pile vide montre la place restante
          const vide = piles.find(e => !e.pals.length), reste = X1 - X0 - total - (pleines.length ? jeu : 0) - 0.04;
          if (vide && reste >= Math.min(...CONFIG.largeursPanneaux) * M - 0.001) {
            const debut = pleines.length ? x : X0 + 0.02, l = Math.min(reste, CONFIG.largeurDefaut * M), lz = R.l - 0.1;
            out[vide.k] = { x0: debut + (reste - l) / 2, x1: debut + (reste + l) / 2, z0: -lz / 2, z1: lz / 2, y0: SOL, y1: SOL + vide.p.hMax * M, travers: true, vide: true };
          }
          continue;
        }
        // Côte à côte : la largeur réelle de chaque pile, une pile vide montre la place disponible
        const reelles = piles.map(larg);
        const l = reelles.map((v, k) => v || Math.max(0, Math.min(CONFIG.largeurDefaut * M, R.l - (reelles[1 - k] || CONFIG.largeurDefaut * M))));
        const jeu = Math.min(0.04, Math.max(0, R.l - l[0] - l[1])), bord = (l[0] + l[1] + jeu) / 2;
        const x0 = g.sens === "fers" ? X_ARR + 0.05 : X_BOIS, y0 = SOL + piles[0].p.base * M;
        piles.forEach((e, v) => {
          if (l[v] < 0.3) return;
          const z0 = v === 0 ? bord - l[0] : -bord;
          out[e.k] = { x0, x1: x0 + Math.min(P.L, (g.sens === "fers" ? X_ARR + F.L : X1) - x0 - 0.02), z0, z1: z0 + l[v], y0, y1: y0 + e.p.hMax * M, vide: !e.pals.length };
        });
      }
      return out;
    }

    reconstruire() {
      const m = new Maillage();
      this.zones = []; this.etiquettes = []; this.colonnes = [];
      const deplaces = this.prise && this.prise.actif ? this.prise.ids : [];
      this.emprises().forEach((e, k) => {
        if (!e) return;
        const pile = PLAN.piles[k];
        this.colonnes.push({ a: [e.x0, e.y0, e.z0], b: [e.x1, e.y1, e.z1], pile: pile.id });
        let y = e.y0;
        for (const pal of this.piles[k] || []) {
          const y0 = y, lp = pal.largeur * M, ids = [...new Set(pal.blocs.map(b => b.commandeId))];
          // Palette en long : largeur en z ; en travers : largeur le long du camion
          const xc = (e.x0 + e.x1) / 2, zc = (e.z0 + e.z1) / 2;
          const lx = e.travers ? lp : e.x1 - e.x0, lz = e.travers ? e.z1 - e.z0 : lp;
          const pa = [xc - lx / 2, y, zc - lz / 2], pb = [xc + lx / 2, y + P.h, zc + lz / 2];
          paletteBois(m, pa[0], y, pa[2], lx, lz);
          this.zones.push({ a: pa, b: pb, texte: `Palette ${pal.nom}`, ids, pile: pile.id });
          y += P.h;
          for (const b of pal.blocs) {
            const h = b.hauteur * M, d = (b.largeur * M) / 2, lb = e.travers && b.longueur ? (b.longueur * M) / 2 : null;
            const a = e.travers ? [xc - d, y, zc - (lb || lz / 2)] : [e.x0, y, zc - d];
            const c = e.travers ? [xc + d, y + h, zc + (lb || lz / 2)] : [e.x1, y + h, zc + d];
            let couleur = rgb(b.couleur);
            if ((this.surbrillance && this.surbrillance !== b.commandeId) || deplaces.includes(b.commandeId)) couleur = couleur.map(v => v * 0.18 + 0.72);
            m.boite(a, c, couleur, { rayure: b.epaisseur * M, arete: ENCRE, areteAlpha: 0.6 });
            this.zones.push({ a, b: c, texte: b.texte, ids: [b.commandeId], pile: pile.id });
            y += h;
          }
          this.etiquettes.push({ p: e.travers ? [xc, (y0 + y) / 2, zc + lz / 2] : [e.x1, (y0 + y) / 2, zc], texte: pal.nom });
        }
        if (y === e.y0) m.contourTirets([e.x0, y + 0.005, e.z0], [e.x1, y + 0.005, e.z1], ENCRE, 0.55);
        // Place restante jusqu'à la hauteur maximum
        if (e.y1 - y > 0.02) m.contourTirets([e.x0, y, e.z0], [e.x1, e.y1, e.z1], ENCRE, 0.3);
      });
      this.liberer(this.dynamique);
      this.dynamique = this.envoyer(m);
      // Emplacement visé pendant un glisser-déposer
      this.liberer(this.surcouche);
      this.surcouche = null;
      if (this.cible) {
        const s = new Maillage(), coul = rgb(this.cible.ok ? "#f2b705" : "#c8402f");
        s.boite(this.cible.a, this.cible.b, coul, { alpha: 0.32 });
        // Contour doublé pour qu'il se voie bien
        for (const d of [0, 0.012, 0.024]) s.contour(this.cible.a.map(v => v - d), this.cible.b.map(v => v + d), coul, 1);
        this.surcouche = this.envoyer(s);
      }
      this.dessiner();
    }

    vue(nom) {
      const de = JSON.parse(JSON.stringify(this.cam)), vers = this.vues[nom];
      // prend le chemin le plus court en rotation
      de.az = vers.az + Math.atan2(Math.sin(de.az - vers.az), Math.cos(de.az - vers.az));
      const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden;
      cancelAnimationFrame(this.anim);
      const t0 = performance.now();
      const pas = t => {
        const k = reduit ? 1 : Math.min(1, Math.max(0, (t - t0) / 450)), e = 1 - Math.pow(1 - k, 3), mix = (a, b) => a + (b - a) * e;
        this.cam = { az: mix(de.az, vers.az), el: mix(de.el, vers.el), dist: mix(de.dist, vers.dist), cible: de.cible.map((v, i) => mix(v, vers.cible[i])) };
        this.dessiner();
        if (k < 1) this.anim = requestAnimationFrame(pas);
      };
      pas(t0 + (reduit ? 1 : 0));
    }

    dessiner() {
      if (this.attente) return;
      this.attente = true;
      const f = () => { if (this.attente) { this.attente = false; this.rendu(); } };
      if (document.hidden) setTimeout(f, 0); else requestAnimationFrame(f);
    }

    rendu() {
      const gl = this.gl, c = this.canvas, w = c.clientWidth, h = c.clientHeight;
      if (!w || !h || !this.dynamique) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) { c.width = Math.round(w * ratio); c.height = Math.round(h * ratio); }
      const { az, el, dist, cible } = this.cam, aspect = w / h;
      const d = dist * Math.max(1, 1.75 / aspect);
      const eye = [cible[0] + d * Math.cos(el) * Math.cos(az), cible[1] + d * Math.sin(el), cible[2] + d * Math.cos(el) * Math.sin(az)];
      const v = lookAt(eye, cible), fov = 0.68;
      const vp = mul(perspective(fov, aspect, 0.3, 150), v.m);
      this.etat = { eye, v, aspect, t: Math.tan(fov / 2), vp, w, h };

      gl.viewport(0, 0, c.width, c.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(this.progOmbre.p); gl.uniformMatrix4fv(this.progOmbre.vp, false, vp);
      gl.uniform1f(gl.getUniformLocation(this.progOmbre.p, "longueur"), R.L); gl.uniform1f(gl.getUniformLocation(this.progOmbre.p, "largeur"), R.l);
      gl.bindVertexArray(this.ombre); gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.depthMask(true);
      gl.useProgram(this.prog.p); gl.uniformMatrix4fv(this.prog.vp, false, vp);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);
      for (const m of [this.statique, this.dynamique]) { gl.bindVertexArray(m.tri.vao); gl.drawArrays(gl.TRIANGLES, 0, m.tri.n); }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      for (const m of [this.statique, this.dynamique]) { gl.bindVertexArray(m.lig.vao); gl.drawArrays(gl.LINES, 0, m.lig.n); }
      if (this.surcouche) {
        gl.depthMask(false);
        gl.bindVertexArray(this.surcouche.tri.vao); gl.drawArrays(gl.TRIANGLES, 0, this.surcouche.tri.n);
        gl.bindVertexArray(this.surcouche.lig.vao); gl.drawArrays(gl.LINES, 0, this.surcouche.lig.n);
        gl.depthMask(true);
      }
      this.placerEtiquettes();
    }

    placerEtiquettes() {
      const { vp, w, h } = this.etat;
      const pts = this.etiquettes.map(e => {
        const [x, y, z] = e.p, q = k => vp[k] * x + vp[k + 4] * y + vp[k + 8] * z + vp[k + 12], W = q(3);
        return { texte: e.texte, W, x: (q(0) / W * 0.5 + 0.5) * w, y: (0.5 - q(1) / W * 0.5) * h };
      }).sort((a, b) => a.W - b.W);
      const gardes = [];
      for (const p of pts) if (p.W > 0 && !gardes.some(g => Math.abs(g.x - p.x) < 32 && Math.abs(g.y - p.y) < 22)) gardes.push(p);
      this.calque.replaceChildren(...gardes.map(p => {
        const s = document.createElement("span");
        s.className = "etiquette"; s.textContent = p.texte;
        s.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`;
        return s;
      }));
    }

    viser(px, py, liste = this.zones) {
      const { eye, v, aspect, t, w, h } = this.etat;
      const a = (px / w * 2 - 1) * t * aspect, b = (1 - py / h * 2) * t;
      const dir = norm([0, 1, 2].map(i => v.x[i] * a + v.y[i] * b - v.z[i]));
      let proche = Infinity, trouve = null;
      for (const z of liste) {
        let n = -Infinity, f = Infinity;
        for (let i = 0; i < 3; i++) {
          const inv = 1 / (dir[i] || 1e-9), t1 = (z.a[i] - eye[i]) * inv, t2 = (z.b[i] - eye[i]) * inv;
          n = Math.max(n, Math.min(t1, t2)); f = Math.min(f, Math.max(t1, t2));
        }
        if (f >= Math.max(n, 0) && n < proche) { proche = n; trouve = z; }
      }
      return trouve;
    }

    // Glisser-déposer : on attrape une commande (ou une palette bois et tout ce qu'elle porte)
    // et on la lâche sur un autre emplacement. surDepot(ids, pile) décide ; depotPossible(ids, pile) colore la cible.
    evenements() {
      const c = this.canvas, doigts = new Map();
      let ecart = 0;
      const local = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      const zoom = k => { this.cam.dist = Math.min(40, Math.max(5, this.cam.dist * k)); this.dessiner(); };
      c.addEventListener("pointerdown", e => {
        cancelAnimationFrame(this.anim);
        try { c.setPointerCapture(e.pointerId); } catch (err) { /* pointeur déjà relâché */ }
        if (this.surVisee) this.surVisee(null);
        const z = this.etat && this.surDepot && !doigts.size && e.button === 0 ? this.viser(...local(e)) : null;
        if (z && z.ids) { this.prise = { ids: z.ids, source: z.pile, id: e.pointerId, x: e.clientX, y: e.clientY, actif: false }; return; }
        if (this.prise) this.annulerPrise();
        doigts.set(e.pointerId, [e.clientX, e.clientY]); ecart = 0;
      });
      c.addEventListener("pointermove", e => {
        const pr = this.prise;
        if (pr && pr.id === e.pointerId) {
          if (!pr.actif && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) < 6) return;
          if (!pr.actif) { pr.actif = true; c.style.cursor = "grabbing"; }
          const col = this.viser(...local(e), this.colonnes.filter(x => x.pile !== pr.source));
          const cle = col ? col.pile : null;
          if (cle !== (this.cible && this.cible.pile) || !pr.vu) {
            pr.vu = true;
            this.cible = col ? { pile: col.pile, a: col.a, b: col.b, ok: !this.depotPossible || this.depotPossible(pr.ids, col.pile) } : null;
            this.reconstruire();
          }
          return;
        }
        if (!doigts.has(e.pointerId)) {
          if (this.etat && e.pointerType === "mouse") {
            const [x, y] = local(e), z = this.viser(x, y);
            if (this.surVisee) this.surVisee(z, x, y);
            c.style.cursor = z && z.ids && this.surDepot ? "move" : "";
          }
          return;
        }
        const [x, y] = doigts.get(e.pointerId);
        doigts.set(e.pointerId, [e.clientX, e.clientY]);
        if (doigts.size === 1) {
          this.cam.az += (e.clientX - x) * 0.007;
          this.cam.el = Math.min(1.5, Math.max(-0.02, this.cam.el + (e.clientY - y) * 0.006));
          this.dessiner();
        } else {
          const [p, q] = [...doigts.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
          if (ecart) zoom(ecart / d);
          ecart = d;
        }
      });
      const fin = e => {
        const pr = this.prise;
        if (pr && pr.id === e.pointerId) {
          const cible = this.cible;
          this.annulerPrise();
          if (pr.actif && cible && e.type === "pointerup") this.surDepot(pr.ids, cible.pile);
          return;
        }
        doigts.delete(e.pointerId); ecart = 0;
      };
      c.addEventListener("pointerup", fin); c.addEventListener("pointercancel", fin);
      c.addEventListener("pointerleave", () => this.surVisee && this.surVisee(null));
      c.addEventListener("wheel", e => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.002)); }, { passive: false });
    }

    annulerPrise() {
      const avait = this.prise && this.prise.actif;
      this.prise = null; this.cible = null; this.canvas.style.cursor = "";
      if (avait) this.reconstruire();
    }
  }
  root.Scene3D = Scene3D;
})(self);
