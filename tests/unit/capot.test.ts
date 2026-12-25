// Capot moteur (vague U, « capot ») : le poste du catalogue et ses articles, la section `pieces.capot`
// et le champ `engine.pose` d'un manifeste (validation), ce que le build pose sur le capot ; le modèle
// de la Cox, du 4x4 et du van (capot à part sur son pivot, variante vitrée, compartiment) et le moteur posé dedans sans
// traverser la caisse ; le compte du § 8 au pire cas ; les plages de dessin du capot dans les maillages
// fondus (même coût capot fermé) ; le moteur fondu en un seul maillage, traitements portés par les sommets.

import { beforeAll, describe, expect, it } from 'vitest';
import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { articleParId } from '../../src/data/boutique.ts';
import { checkEnginePose, familleById, moteurPose, type MoteurFamille } from '../../src/data/moteurs.ts';
import { capotDuBuild, checkPieces, hasPieceFile, isFree, optionsFor, posteById, posteCapot, postesDuGroupe, zoneDuPoste } from '../../src/data/pieces.ts';
import { VEHICLES, vehicleById } from '../../src/data/vehicles.ts';
import type { Build, VehicleManifest } from '../../src/data/vehicleTypes.ts';
import { clampOrbit, DEFAULT_ORBIT, ORBIT_NEZ, orbiteDeDepart } from '../../src/drive/cameras.ts';
import { finirCapot, noterFusion, poserCapot, preparerCapot } from '../../src/scene/vehicle/capotRig.ts';
import { fondreMoteur } from '../../src/scene/vehicle/moteurFondu.ts';
import { buildVehicle, engineFit } from '../../tools/vehicles/build.mjs';
import * as compartiment from '../../tools/vehicles/compartiment.mjs';
import * as moteurs from '../../tools/vehicles/moteurs.mjs';

function car(id: string): VehicleManifest {
  const found = vehicleById(id);
  if (!found) throw new Error(`${id} absent du catalogue`);
  return found;
}

const problems = (pieces: unknown): string[] => {
  const out: string[] = [];
  checkPieces({ pieces }, out);
  return out;
};

const LID = { lid: 'capot_moteur', glazed: 'capot_moteur_vitre', bay: 'compartiment_moteur', axis: [0, 0, 1], angle: -90, pin: { at: [-1.6, 0.9, 0], normal: [-0.77, 0.64, 0] }, frame: { face: '+y', center: [-1.6, 0.6, 0], size: [0.6, 0.5, 0.8] } };

describe('capot : catalogue, boutique, manifestes', () => {
  it('le poste « Capot moteur » est dans le kit carrosserie : d’origine libre, vitré et sans capot sans fichier partagé ni couleur propre', () => {
    const poste = posteById('capot');
    expect(poste?.groupe).toBe('carrosserie');
    expect(postesDuGroupe('carrosserie').map((item) => item.id)).toContain('capot');
    expect(poste?.peinture).toBe(false);
    expect(poste?.none.id).toBe('origine');
    expect(poste?.options.map((option) => [option.id, option.style, option.mount, hasPieceFile(option)])).toEqual([
      ['vitre', 'vitre', 'capot', false],
      ['sans', 'depose', 'capot', false],
    ]);
  });

  it('vitré et sans capot sont des articles de 60 à 400 $ ; le capot d’origine est libre', () => {
    expect(articleParId('piece-capot-vitre')?.prix).toBe(240);
    expect(articleParId('piece-capot-sans')?.prix).toBe(140);
    for (const id of ['piece-capot-vitre', 'piece-capot-sans']) expect(articleParId(id)?.famille).toBe('piece');
    const cox = car('cox');
    expect(isFree(cox, 'capot', 'origine')).toBe(true);
    expect(isFree(cox, 'capot', 'vitre')).toBe(false);
    expect(optionsFor(cox, 'capot').map((option) => option.id)).toEqual(['vitre', 'sans']);
  });

  it('la Cox, le 4x4, le van et le camion déclarent un capot et y posent leur moteur ; le concept et les motos n’ont ni poste ni moteur posé', () => {
    const declared = VEHICLES.filter((vehicle) => posteCapot(vehicle) !== null).map((vehicle) => vehicle.id);
    expect(declared.sort()).toEqual(['camion', 'cox', 'quatre-quatre', 'van']);
    expect(posteCapot(car('cox'))?.mount.lid).toBe('capot_moteur');
    expect(posteCapot(car('cox'))?.mount.carries).toEqual(['aileron']);
    for (const id of ['concept', 'bobber', 'sportive']) expect(moteurPose(car(id))).toBeNull();
    // Le buggy et le hot rod n'ont pas de capot moteur : leur moteur est à l'air libre, toujours posé.
    for (const id of ['buggy', 'hot-rod']) expect(moteurPose(car(id))?.pose.apparent, id).toBe(true);
    const posed = moteurPose(car('cox'));
    expect(posed?.famille.id).toBe('quatre-a-plat');
    expect(posed?.pose).toEqual({ position: [-1.6, -0.21, 0], yaw: 0, scale: 0.84, apparent: false });
    expect(moteurPose(car('quatre-quatre'))).toMatchObject({ famille: { id: 'quatre-en-ligne-diesel' }, pose: { scale: 0.96, apparent: false } });
    // En travers dans le nez court, à 0,8 : la plus petite échelle admise pour ce moteur.
    expect(moteurPose(car('van'))).toMatchObject({ famille: { id: 'quatre-en-ligne-diesel' }, pose: { yaw: 270, scale: 0.8, apparent: false } });
  });

  it('ce que le build pose sur le capot : l’origine, le vitré, la dépose ; une option inconnue retombe sur l’origine', () => {
    const cox = car('cox');
    const build = (capot?: string): Build => ({ paints: {}, parts: capot ? { capot } : {} });
    expect(capotDuBuild(cox, undefined)).toBeNull();
    expect(capotDuBuild(cox, build())).toBeNull();
    expect(capotDuBuild(cox, build('vitre'))).toBe('vitre');
    expect(capotDuBuild(cox, build('sans'))).toBe('depose');
    expect(capotDuBuild(cox, build('pas-un-capot'))).toBeNull();
    expect(capotDuBuild(car('concept'), build('vitre'))).toBeNull();
  });

  it('en sortie, l’orbite part devant le nez, au-dessus du capot, si le moteur avant est à l’air ; derrière partout ailleurs', () => {
    for (const vehicle of VEHICLES) {
      const mount = posteCapot(vehicle)?.mount;
      const avant = mount !== undefined && mount.frame.center[0] > 0;
      for (const capot of ['vitre', 'sans']) expect(orbiteDeDepart(vehicle, { paints: {}, parts: { capot } }), `${vehicle.id} ${capot}`).toBe(avant ? ORBIT_NEZ : DEFAULT_ORBIT);
      expect(orbiteDeDepart(vehicle, undefined), vehicle.id).toBe(DEFAULT_ORBIT);
      if (!avant) continue;
      // L'œil, dans le repère du véhicule (avant +X, haut +Y), est du côté de la pastille d'où le capot se voit.
      const flat = Math.cos(ORBIT_NEZ.pitch) * ORBIT_NEZ.distance;
      const eye = [-Math.cos(ORBIT_NEZ.yaw) * flat, 0.5 + Math.sin(ORBIT_NEZ.pitch) * ORBIT_NEZ.distance] as const;
      const { at, normal } = mount.pin;
      expect(eye[0], vehicle.id).toBeGreaterThan(at[0] + 1);
      expect((eye[0] - at[0]) * normal[0] + (eye[1] - at[1]) * normal[1], vehicle.id).toBeGreaterThan(1.5);
    }
    expect(orbiteDeDepart(car('van'), { paints: {}, parts: { capot: 'vitre' } })).toBe(ORBIT_NEZ);
    expect(clampOrbit(ORBIT_NEZ)).toEqual(ORBIT_NEZ);
  });

  it('valide la section pieces.capot : nœuds, axe, angle, pastille, cadre, postes portés', () => {
    expect(problems({ capot: LID })).toEqual([]);
    expect(problems({ capot: { ...LID, lid: 'Capot Moteur' } }).join()).toContain('pieces.capot.lid');
    expect(problems({ capot: { ...LID, glazed: 'capot_moteur' } }).join()).toContain('pieces.capot.glazed');
    expect(problems({ capot: { ...LID, axis: [0, 0, 3] } }).join()).toContain('pieces.capot.axis');
    expect(problems({ capot: { ...LID, angle: 170 } }).join()).toContain('pieces.capot.angle');
    expect(problems({ capot: { ...LID, pin: [-1.6, 0.9, 0] } }).join()).toContain('pieces.capot.pin');
    expect(problems({ capot: { ...LID, frame: { ...LID.frame, face: 'dessus' } } }).join()).toContain('pieces.capot.frame');
    expect(problems({ capot: { ...LID, carries: ['capot'] } }).join()).toContain('pieces.capot.carries');
    expect(problems({ capot: { ...LID, rail: [] } }).join()).toContain('pieces.capot.rail');
    // Le cadre du poste est celui du manifeste (la caméra du garage cadre le compartiment).
    expect(zoneDuPoste(car('cox').pieces!.capot!, posteById('capot')!)?.face).toBe('+y');
    // Vu du bout où il est : la Cox de derrière, le 4x4 et le van de devant (jamais par-dessus le toit).
    expect(['cox', 'quatre-quatre', 'van'].map((id) => zoneDuPoste(car(id).pieces!.capot!, posteById('capot')!)?.heading)).toEqual([Math.PI, 0, 0]);
  });

  it('valide engine.pose : un modèle à poser, trois nombres, un demi-tour en degrés, une échelle bornée', () => {
    const check = (pose: unknown, model: string | null = 'quatre-a-plat') => {
      const out: string[] = [];
      checkEnginePose(pose, model ?? undefined, out);
      return out;
    };
    expect(check(undefined)).toEqual([]);
    expect(check({ position: [-1.6, -0.2, 0], yaw: 180, scale: 0.8 })).toEqual([]);
    expect(check({ position: [-1.6, -0.2, 0] }, null).join()).toContain('engine.model');
    expect(check({ position: [-1.6, -0.2] }).join()).toContain('engine.pose.position');
    expect(check({ position: [-1.6, -0.2, 0], scale: 2 }).join()).toContain('engine.pose.scale');
    expect(check({ position: [-1.6, -0.2, 0], apparent: true })).toEqual([]);
    expect(check({ position: [-1.6, -0.2, 0], apparent: 'oui' }).join()).toContain('engine.pose.apparent');
    expect(check({ position: [-1.6, -0.2, 0], roll: 3 }).join()).toContain('engine.pose.roll');
  });
});

describe.each([
  // Le capot d'origine : tôle, fentes et plaque (noir), plaque (alu), éclaireur (chrome) ; sa variante ajoute la vitre.
  { id: 'cox', famille: 'quatre-a-plat', pivot: [-1.57, 0.95], tole: 4, vitre: 5, jour: 0.01 },
  // Tout en tôle ; la variante a la vitre et son jonc. Les injecteurs passent à 4 mm sous le capot.
  { id: 'quatre-quatre', famille: 'quatre-en-ligne-diesel', pivot: [0.472, 1.09], tole: 1, vitre: 3, jour: 0.003 },
  { id: 'van', famille: 'quatre-en-ligne-diesel', pivot: [1.68, 1.27], tole: 1, vitre: 3, jour: 0.015 },
  // Le nez long d'un camion : charnière au pied de la calandre, deux tons, fentes, joncs.
  { id: 'camion', famille: 'six-en-ligne-diesel', pivot: [2.7, 0.77], tole: 4, vitre: 5, jour: 0.03 },
])('capot : le modèle ($id) et le moteur posé', ({ id, famille: moteur, pivot, tole, vitre, jour }) => {
  let bytes: Uint8Array;
  let engine: Uint8Array;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- JSON glTF lu tel quel
  let nodes: any[];

  beforeAll(async () => {
    bytes = (await buildVehicle(id)).bytes;
    const famille = moteurs.readCatalogue().familles.find((item) => item.id === moteur);
    if (!famille) throw new Error(`famille ${moteur} absente`);
    engine = moteurs.engineModel(famille).toGlb().bytes;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    nodes = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + view.getUint32(12, true)))).nodes;
  }, 60_000);

  it('le capot est un nœud à part, pivot sur sa charnière ; sa variante vitrée a le même pivot ; le compartiment est à part', () => {
    const lid = nodes.find((node) => node.name === 'capot_moteur');
    const glazed = nodes.find((node) => node.name === 'capot_moteur_vitre');
    expect(lid?.mesh).toBeDefined();
    expect(lid.translation[0]).toBeCloseTo(pivot[0]!, 2);
    expect(lid.translation[1]).toBeGreaterThan(pivot[1]!);
    expect(glazed.translation).toEqual(lid.translation);
    expect(nodes.some((node) => node.name === 'compartiment_moteur' && node.mesh !== undefined)).toBe(true);
    const costs = compartiment.nodeCosts(bytes);
    expect(costs.get('capot_moteur')?.primitives).toBe(tole);
    expect(costs.get('capot_moteur_vitre')?.primitives).toBe(vitre);
  });

  it('le moteur posé tient dans la caisse, capot fermé : aucun sommet ne la traverse, garde au sol tenue', () => {
    const manifest = car(id);
    const shell = compartiment.nodeTriangles(bytes, (name) => name === 'carrosserie' || name === 'capot_moteur');
    const fit = compartiment.checkEngineFit(shell, compartiment.engineVertices(engine), manifest.engine!.pose!, compartiment.poseOffset(bytes));
    expect(fit.tested).toBeGreaterThan(5000);
    expect(fit.worst).toBeLessThanOrEqual(0.006);
    expect(fit.above).toBeGreaterThan(jour);
    expect(fit.ground).toBeGreaterThan(0.1);
    // Le même contrôle que l'outil (npm run vehicles:build), sur le fichier du moteur construit.
    expect(engineFit(manifest, bytes)?.ok ?? true).toBe(true);
  }, 60_000);

  it('au pire cas, le capot vitré : sa variante, le compartiment et le moteur (un appel de dessin) à la place du capot', () => {
    const worst = compartiment.capotWorst(car(id), bytes, compartiment.engineInVehicle(engine));
    expect(worst?.state).toBe('vitré');
    const costs = compartiment.nodeCosts(bytes);
    // Écart sur la caisse comptée entière (variante et compartiment compris) : −capot + moteur.
    expect(worst?.drawCalls).toBe(-(costs.get('capot_moteur')?.primitives ?? 0) + 1);
    expect(compartiment.capotWorst(car('concept'), bytes, null)).toBeNull();
  });
});

describe('capot : plages de dessin dans les maillages fondus', () => {
  /** Une scène : la caisse (noir), le capot (tôle, fentes noires) sur son pivot, sa variante, le compartiment (noir). */
  function scene() {
    const black = new MeshStandardMaterial({ name: 'black' });
    const paint = new MeshStandardMaterial({ name: 'paint_capot_moteur' });
    const tri = () => {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
      g.setIndex([0, 1, 2]);
      return g;
    };
    const root = new Group();
    const body = new Mesh(tri(), black);
    const lid = new Group();
    lid.name = 'capot_moteur';
    lid.position.set(-1.57, 1, 0);
    const skin = new Mesh(tri(), paint);
    const vents = new Mesh(tri(), black);
    lid.add(skin, vents);
    const glazed = new Group();
    glazed.name = 'capot_moteur_vitre';
    glazed.add(new Mesh(tri(), paint));
    const bay = new Mesh(tri(), black);
    bay.name = 'compartiment_moteur';
    root.add(body, lid, glazed, bay);
    root.updateMatrixWorld(true);
    return { root, body, lid, skin, vents, glazed, bay, black };
  }

  it('capot fermé : le compartiment hors plage, le capot fondu dessiné ; ouvert : l’inverse, sa copie tourne ; vitré, déposé', () => {
    const s = scene();
    const meshes = [s.body, s.skin, s.vents, s.bay, ...s.glazed.children] as Mesh[];
    const apart = new Set<Mesh>();
    const rig = preparerCapot(s.root, car('cox'), meshes, apart, []);
    expect(rig).not.toBeNull();
    if (!rig) return;
    // Compartiment en tête, capot en queue ; la variante vitrée reste à part, cachée.
    expect(meshes.slice(0, 2)).toEqual([s.bay, s.body]);
    expect(meshes.indexOf(s.vents)).toBeGreaterThan(meshes.indexOf(s.body));
    expect(apart.has(s.glazed.children[0] as Mesh)).toBe(true);
    expect(s.glazed.visible).toBe(false);
    // Fusion du noir : compartiment, caisse, fentes (trois indices chacun).
    const fused = new Mesh(new BufferGeometry(), s.black);
    fused.geometry.setIndex(new Array(9).fill(0));
    noterFusion(rig, fused, [s.bay, s.body, s.vents], [3, 3, 3]);
    s.bay.removeFromParent();
    s.body.removeFromParent();
    s.vents.removeFromParent();
    finirCapot(rig);
    expect(rig.paint?.name).toBe('paint_capot_moteur');
    expect(fused.geometry.drawRange).toEqual({ start: 3, count: 6 });
    expect(rig.clones).toHaveLength(1);
    expect(rig.clones[0]?.visible).toBe(false);
    // Ouvert : le compartiment entre, le capot fondu sort, sa copie se montre et tourne avec son nœud.
    poserCapot(rig, { style: null, angle: -Math.PI / 2, ouvert: true });
    expect(fused.geometry.drawRange).toEqual({ start: 0, count: 6 });
    expect(rig.clones[0]?.visible).toBe(true);
    expect(s.lid.quaternion.z).toBeCloseTo(-Math.SQRT1_2, 5);
    expect(rig.paint?.side).toBe(2);
    // Vitré : le capot caché, sa variante montrée ; déposé : ni l'un ni l'autre.
    poserCapot(rig, { style: 'vitre', angle: 0, ouvert: false });
    expect([s.lid.visible, s.glazed.visible]).toEqual([false, true]);
    poserCapot(rig, { style: 'depose', angle: 0, ouvert: false });
    expect([s.lid.visible, s.glazed.visible]).toEqual([false, false]);
    expect(fused.geometry.drawRange).toEqual({ start: 0, count: 6 });
    // Retour à l'origine fermée : mêmes plages qu'au départ, tôle à une face.
    poserCapot(rig, { style: null, angle: 0, ouvert: false });
    expect(fused.geometry.drawRange).toEqual({ start: 3, count: 6 });
    expect(rig.paint?.side).toBe(0);
  });
});

describe('capot : le moteur fondu', () => {
  let gltf: GLTF;
  let famille: MoteurFamille;

  beforeAll(async () => {
    const found = familleById('quatre-a-plat');
    if (!found) throw new Error('famille absente');
    famille = found;
    const raw = moteurs.readCatalogue().familles.find((item) => item.id === 'quatre-a-plat');
    if (!raw) throw new Error('famille absente de l’outil');
    const { bytes } = moteurs.engineModel(raw).toGlb();
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    gltf = await new GLTFLoader().parseAsync(buffer, '');
  }, 60_000);

  it('un seul maillage, sans le support ni les filtres non posés ; le chrome se lit sur les sommets des cache-culbuteurs', () => {
    const plain = fondreMoteur(gltf, famille, undefined, 1);
    const chrome = fondreMoteur(gltf, famille, { paints: {}, partPaints: { moteur_cache_culbuteurs: { finish: 'chrome' } } }, 1);
    for (const name of ['position', 'normal', 'color', 'pmbMat', 'pmbEnv']) expect(plain.getAttribute(name), name).toBeDefined();
    expect(chrome.getAttribute('position').count).toBe(plain.getAttribute('position').count);
    // Le support est écarté : la boîte du moteur fondu commence au-dessus de lui.
    plain.computeBoundingBox();
    expect(plain.boundingBox!.min.y).toBeGreaterThan(0.4);
    const metals = (g: BufferGeometry) => {
      const m = g.getAttribute('pmbMat');
      let full = 0;
      for (let i = 0; i < m.count; i += 1) if (m.getX(i) === 1) full += 1;
      return full;
    };
    expect(metals(chrome)).toBeGreaterThan(metals(plain));
    // Un autre filtre posé : d'autres sommets.
    const cornets = fondreMoteur(gltf, famille, { paints: {}, parts: { moteur_filtres: 'cornets' } }, 1);
    expect(cornets.getAttribute('position').count).not.toBe(plain.getAttribute('position').count);
  });
});
