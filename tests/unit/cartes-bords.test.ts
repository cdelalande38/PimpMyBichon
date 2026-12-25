// Bords de route (tools/maps/bords.mjs, MapRoute.bords) : la place où mordre le trottoir s'arrête avant l'obstacle réel,
// se referme en douceur, et reste vide de tout poteau, mur, parapet ou glissière sur les cartes fabriquées.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MapRoute } from '../../src/data/mapTypes.ts';
import { validateRoute } from '../../src/data/maps.ts';
import { createPose, createRail } from '../../src/drive/rail.ts';
import { BORDS, bordsDe, verifierBords } from '../../tools/maps/bords.mjs';
import { maillagesPermanent, maillagesTroncon } from '../../tools/maps/check.mjs';

const DOSSIER = 'public/assets/maps';
const CARTES = (existsSync(DOSSIER) ? readdirSync(DOSSIER) : []).filter((id) => existsSync(`${DOSSIER}/${id}/route.json`));
const lire = (f: string) => new Uint8Array(readFileSync(f));

/** Route droite vers l'est, 200 m, 7 m de large : la droite de la marche est +Z. */
const route = (instances: Record<string, number[]> = {}, urban = true) => ({
  id: 'essai', loop: false, step: 2, length: 200,
  rail: Array.from({ length: 101 }, (_, i) => [i * 2, 0, 0]).flat(),
  sections: [{ from: 0, to: 200, ground: 'route', width: 7, lanes: 2, urban }],
  chunks: [{ origin: [0, 0, 0], instances }],
});
const profil = (urban = true) => () => ({ rive: 3.5, bordure: urban ? 0.14 : 0 });
/** Mur vertical le long de la route, de x0 à x1, à z donné. */
const mur = (x0: number, x1: number, z: number, bas = 0, haut = 3, role = 'mur') => ({ role, positions: [x0, bas, z, x1, bas, z, x1, haut, z, x0, haut, z], index: [0, 1, 2, 0, 2, 3] });

describe('place au-delà de la chaussée', () => {
  it('rien au bord : 1,5 m en ville, l’accotement en campagne', () => {
    const { bords } = bordsDe(route(), [], 4, profil());
    expect(new Set([...bords.gauche, ...bords.droite])).toEqual(new Set([BORDS.mordre]));
    expect(bords.gauche).toHaveLength(51);
    const campagne = bordsDe(route({}, false), [], 4, profil(false)).bords;
    expect(campagne.droite[10]).toBeCloseTo(1 - BORDS.garde, 6);
  });

  it('un lampadaire à droite resserre la droite seule, en pente douce, pare-chocs compris', () => {
    // [x, y, z, échelle, cap]
    const r = route({ lampadaire: [100, 0.14, 4.4, 1, 0] });
    const { bords } = bordsDe(r, [], 4, profil());
    expect(Math.max(...bords.gauche)).toBe(Math.min(...bords.gauche));
    const libre = 4.4 - 0.1 - 3.5 - BORDS.garde;
    expect(Math.min(...bords.droite)).toBeLessThanOrEqual(libre);
    expect(Math.min(...bords.droite)).toBeGreaterThan(libre - 0.05);
    for (let k = 1; k < bords.droite.length; k += 1) expect(Math.abs(bords.droite[k]! - bords.droite[k - 1]!)).toBeLessThanOrEqual(BORDS.pente * 4 + 0.011);
    expect(verifierBords({ ...r, bords }, []).erreurs).toEqual([]);
    // La même place sans le poteau : le contrôle la refuse.
    const vide = bordsDe(route(), [], 4, profil()).bords;
    expect(verifierBords({ ...r, bords: vide }, []).erreurs[0]).toContain('bords.droite');
  });

  it('un portique au-dessus de la route n’arrête que par ses socles', () => {
    // Route vers +X : le portique, dont le passage suit Z, est tourné d'un quart de tour.
    const place = (width: number) => {
      const r = route({ portique: [100, 0, 0, 1, Math.PI / 2] });
      const { bords } = bordsDe({ ...r, sections: [{ ...r.sections[0], width }] }, [], 4, () => ({ rive: width / 2, bordure: 0.14 }));
      return [Math.min(...bords.gauche), Math.min(...bords.droite)];
    };
    expect(place(9)).toEqual([BORDS.mordre, BORDS.mordre]);
    for (const v of place(12)) expect(v).toBeCloseTo(6.5 - 6 - BORDS.garde, 1);
  });

  it('un mur, un parapet, une glissière arrêtent ; une voûte, un marquage et le trottoir non', () => {
    const place = (m: ReturnType<typeof mur>) => Math.min(...bordsDe(route(), [m], 4, profil()).bords.gauche);
    for (const role of ['mur', 'ouvrage', 'glissiere', 'pierre']) expect(place(mur(60, 120, -4, 0, 0.9, role)), role).toBeCloseTo(0.5 - BORDS.garde, 1);
    expect(place(mur(60, 120, -4, 2.6, 5, 'ouvrage'))).toBe(BORDS.mordre);
    expect(place(mur(60, 120, -4, 0, 0.14, 'ouvrage'))).toBe(BORDS.mordre);
    expect(place(mur(60, 120, -4, 0, 1, 'marquage'))).toBe(BORDS.mordre);
    // Mur au ras de la chaussée : aucune place, jamais négative.
    expect(place(mur(60, 120, -3.4))).toBe(0);
  });

  it('bords mal formés : refusés à la lecture', () => {
    const r = JSON.parse(readFileSync(`${DOSSIER}/${CARTES[0]}/route.json`, 'utf8')) as MapRoute;
    const essai = (bords: unknown) => () => validateRoute({ ...r, bords }, { id: r.id });
    expect(essai(r.bords)).not.toThrow();
    for (const faux of [{}, { ...r.bords, pas: 0 }, { ...r.bords, droite: r.bords!.droite.slice(1) }, { ...r.bords, gauche: r.bords!.gauche.map(() => 9) }, { ...r.bords, pas: r.bords!.pas / 2 }]) {
      expect(essai(faux)).toThrow(/bords/);
    }
  });
});

describe('bords des cartes fabriquées', () => {
  for (const id of CARTES) {
    it(`${id} : rien dans un tunnel, un mur, un parapet, une glissière ni un poteau`, () => {
      const dir = `${DOSSIER}/${id}`;
      const r = JSON.parse(readFileSync(`${dir}/route.json`, 'utf8')) as MapRoute;
      const maillages = r.chunks.flatMap((c) => maillagesTroncon(lire(`${dir}/${c.file}`), c.origin));
      for (const p of r.permanent ? [r.permanent, ...(r.permanent.parts ?? [])] : []) maillages.push(...maillagesPermanent(lire(`${dir}/${p.file}`)));
      expect(verifierBords(r, maillages).erreurs).toEqual([]);
      // Lue par le rail : de la place des deux côtés, et la bordure des seuls tronçons urbains.
      const rail = createRail(r);
      const pose = createPose();
      let gauche = 0;
      let droite = 0;
      for (let s = 0; s < r.length; s += 7) {
        rail.poseAt(s, pose);
        gauche = Math.max(gauche, pose.libreGauche!);
        droite = Math.max(droite, pose.libreDroite!);
        expect(pose.rive!).toBeGreaterThanOrEqual(pose.width / 2 - 0.35);
        expect(pose.bordure!).toBeLessThanOrEqual(0.14);
      }
      // Entre deux parapets, il n'y a que le caniveau à mordre (tools/maps/crete.mjs).
      const place = r.modeles?.virage === 'creneaux' ? 0.15 : 0.8;
      expect(gauche).toBeGreaterThan(place);
      expect(droite).toBeGreaterThan(place);
    }, 180_000);
  }
});
