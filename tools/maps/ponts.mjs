// @ts-check
/** @typedef {{i:number, p:number[], n:number[], y:number, ye:number, e:number, ground:string}} Profil */
/** @typedef {import('./maillage.mjs').Assembleur} Maillage */

/**
 * Le plan est calculé sur tout le tracé. À la coupure de deux GLB, les
 * profils, les joints de pierre et les extrémités restent donc identiques.
 * @param {Profil[]} profils
 * @param {number} pas distance entre deux points du rail
 * @param {(s:number,c:number)=>boolean} expose
 */
export function preparerPonts(profils, pas, expose) {
  const tablier = profils.slice(1).map((p, s) => p.ground === 'pont' || profils[s]?.ground === 'pont');
  const murs = [0, 1].map((c) => {
    const actifs = tablier.slice();
    for (const [s, pont] of tablier.entries()) {
      if (!pont) continue;
      for (const sens of [-1, 1]) {
        if (tablier[s + sens]) continue;
        const debut = sens < 0 ? s : s + 1;
        const bord = profils[debut];
        if (!bord || bord.ground !== 'sol' || !expose(debut, c)) continue;
        for (let j = debut + sens; profils[j]?.ground === 'sol'; j += sens) {
          const pr = /** @type {Profil} */ (profils[j]);
          if (Math.abs(pr.i - bord.i) * pas > 30 || !expose(j, c)) break;
          actifs[Math.min(j, j - sens)] = true;
        }
      }
    }
    return actifs;
  });

  /** @param {Maillage} ou @param {number} s */
  return function tracerPont(ou, s) {
    if (!murs[0]?.[s] && !murs[1]?.[s]) return;
    const a = /** @type {Profil} */ (profils[s]);
    const b = /** @type {Profil} */ (profils[s + 1]);
    // Coordonnées en mètres dans le repère du trottoir. Zéro en V est
    // réservé aux tunnels qui partagent le même matériau.
    /** @param {Profil} pr @param {number} cote @param {number} d @param {number} h */
    const point = (pr, cote, d, h) => {
      const u = cote * (pr.e + d);
      return ou.sommetUV((pr.p[0] ?? 0) + (pr.n[0] ?? 0) * u, pr.ye + h,
        (pr.p[2] ?? 0) + (pr.n[1] ?? 0) * u, pr.i * pas, h + 3);
    };
    /** @param {Profil} pr */
    const fond = (pr) => pr.y - pr.ye - 1.2;
    for (const [c, mur] of murs.entries()) {
      if (!mur[s]) continue;
      const cote = c === 0 ? -1 : 1;
      // Les arêtes restent franches. Chaperon saillant avec chanfrein,
      // puis face extérieure jusqu'au-dessous de la dalle.
      /** @param {Profil} pr @param {number} k */
      const sommet = (pr, k) => {
        switch (k) {
          case 0: return point(pr, cote, 0, 0);
          case 1: return point(pr, cote, 0, 0.75);
          case 2: return point(pr, cote, -0.045, 0.77);
          case 3: return point(pr, cote, -0.045, 0.88);
          case 4: return point(pr, cote, -0.015, 0.91);
          case 5: return point(pr, cote, 0.365, 0.91);
          case 6: return point(pr, cote, 0.395, 0.88);
          case 7: return point(pr, cote, 0.395, 0.77);
          case 8: return point(pr, cote, 0.35, 0.75);
          default: return point(pr, cote, 0.35, fond(pr));
        }
      };
      for (let k = 0; k < 9; k++) {
        const i = c === 0 ? k : k + 1;
        const j = c === 0 ? k + 1 : k;
        ou.quad(sommet(a, i), sommet(b, i), sommet(b, j), sommet(a, j));
      }
      /** @param {Profil} pr @param {boolean} inverse */
      const fermer = (pr, inverse) => {
        for (let k = 0; k < 4; k++) {
          const i = inverse ? 9 - k : k;
          const j = inverse ? 8 - k : k + 1;
          ou.quad(sommet(pr, i), sommet(pr, j), sommet(pr, 9 - j), sommet(pr, 9 - i));
        }
      };
      if (!mur[s - 1]) fermer(a, c === 1);
      if (!mur[s + 1]) fermer(b, c === 0);
    }
    if (!tablier[s]) return;
    /** @param {Profil} pr @param {number} cote */
    const bas = (pr, cote) => point(pr, cote, 0.35, fond(pr));
    ou.quad(bas(a, -1), bas(b, -1), bas(b, 1), bas(a, 1));
    // Culées sous la chaussée aux deux jonctions avec le remblai.
    if (!tablier[s - 1]) ou.quad(bas(a, 1), point(a, 1, 0, -0.2), point(a, -1, 0, -0.2), bas(a, -1));
    if (!tablier[s + 1]) ou.quad(bas(b, -1), point(b, -1, 0, -0.2), point(b, 1, 0, -0.2), bas(b, 1));
  };
}
