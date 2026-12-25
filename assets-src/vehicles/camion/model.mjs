// @ts-check
// Le camion : un tracteur de concours à nez long, seul, dessiné pour le jeu (aucun constructeur, aucun camion de film). Cabine à
// deux places, couchette surélevée, pare-brise en deux glaces, réservoirs et cheminées chromés, sellette, deux essieux arrière.
// Substitut déclaré (placeholder_camion, TODO_ASSETS.md), modelé par le code : cotes.mjs, coque.mjs (outil), cabine.mjs,
// nez.mjs, chassis.mjs, habitacle.mjs, salon.mjs, accessoires.mjs. Le moteur est posé par l'app (manifeste, engine.pose).

import { arceau, pareBuffle, parePierres, pareSoleil, rampe } from './accessoires.mjs';
import { cabine } from './cabine.mjs';
import { chassis, cheminees } from './chassis.mjs';
import { CHARNIERE, econome, ROUES } from './cotes.mjs';
import habitacle, { ancres } from './habitacle.mjs';
import { nez } from './nez.mjs';
import { salon } from './salon.mjs';

/** Un appel de dessin par matériau et par nœud qui bouge ou se cache : les petites pièces prennent la matière voisine. */
const SOBRE = /** @type {Record<string, string>} */ ({ paint_chromes: 'chrome', black: 'chrome' });
/** @param {import('./cotes.mjs').Parts} parts @param {Record<string, string>} vers @returns {import('./cotes.mjs').Parts} */
const matiere = (parts, vers) => parts.map((p) => ({ ...p, material: vers[p.material] ?? p.material }));
/** @param {import('./cotes.mjs').Parts} parts */
const sansGlace = (parts) => parts.filter((p) => p.material !== 'glass');

/** @param {import('./cotes.mjs').Kit} kit */
export default function camion(kit) {
  const k = econome(kit, 0.62);
  const m = new k.Model('camion');
  const c = cabine(k);
  const n = nez(k);
  const feu = cheminees(k);
  const bas = chassis(k);
  // Dedans, les liserés ambrés et le noir rejoignent la caisse : aucun appel de dessin de plus. La planche peinte reste dans
  // l'habitacle, où la pluie ne perle pas ; l'app la fusionne avec la tôle.
  const dedans = [...habitacle(k), ...salon(k)];
  const aLaCaisse = (/** @type {import('./cotes.mjs').Parts[number]} */ p) => ['signal', 'black', 'rubber', 'leather'].includes(p.material);
  m.add('carrosserie', matiere([...c.pieces, ...sansGlace(bas), ...feu.trous, ...dedans.filter(aLaCaisse)], { rubber: 'black', leather: 'black' }));
  // Les glaces des feux à part : dans la caisse, l'app les prendrait pour des vitres.
  m.add('glaces_feux', bas.filter((p) => p.material === 'glass'));
  m.add('echappement', feu.metal);
  m.add('habitacle', matiere(dedans.filter((p) => !aLaCaisse(p)), { alu: 'chrome' }));
  m.anchor('capot_moteur', { position: CHARNIERE }, matiere(n.capot, { paint_chromes: 'chrome' }));
  m.anchor('capot_moteur_vitre', { position: CHARNIERE }, matiere(n.vitre, { paint_chromes: 'chrome' }));
  m.anchor('nez_basculant', { position: CHARNIERE }, matiere(n.nez, { chrome: 'paint_chromes' }));
  m.add('compartiment_moteur', matiere(n.baie, { rubber: 'black', chrome: 'alu' }));
  // Pièces montables : une option, un ou deux nœuds.
  const [r, b] = [rampe(k), arceau(k)];
  // Sans glace devant leurs optiques : elle ne se voit pas et coûterait un appel de dessin.
  m.add('rampe_projecteurs', matiere(sansGlace(r.monture), SOBRE));
  m.add('rampe_projecteurs_feux', r.lampes);
  m.add('rampe_arceau', matiere(sansGlace(b.monture), SOBRE));
  m.add('rampe_arceau_feux', b.lampes);
  m.add('pare_soleil_court', matiere(pareSoleil(k, c.cab, 0.17, 0.035), { ...SOBRE, black: 'paint_toit' }));
  m.add('pare_soleil_long', matiere(pareSoleil(k, c.cab, 0.33, 0.1), { ...SOBRE, black: 'paint_toit' }));
  m.add('pare_buffle_tubes', pareBuffle(k));
  m.add('pare_buffle_lame', matiere(parePierres(k), { black: 'paint_chassis', chrome: 'paint_chassis' }));
  for (const a of ancres(k)) m.anchor(a.node, a);
  const { r: y, avant, essieux, z } = ROUES;
  const roue = (/** @type {string} */ nom, /** @type {number} */ x, /** @type {number} */ dz) => {
    m.anchor(`roue_${nom}_droite`, { position: [x, y, dz] });
    m.anchor(`roue_${nom}_gauche`, { position: [x, y, -dz], rotation: [0, Math.PI, 0] });
  };
  roue('avant', avant.x, avant.z);
  essieux.forEach((x, i) => roue(`arriere_${i + 1}`, x, z));
  return m;
}
