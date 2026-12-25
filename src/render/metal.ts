// Chromes et alus du véhicule : genou doux avant le bloom. Un métal poli renvoie les rampes de la sonde
// telles quelles (douze fois le blanc) : jantes, joncs et marchepied brillaient alors comme des tubes au
// néon, noyés dans leur halo. Ici la lampe reflétée reste nette et blanche, le noir à côté reste noir.

import type { MeshStandardMaterial } from 'three';

/**
 * Au-delà de `from`, le canal le plus fort tend vers `from + room` ; les proportions rouge, vert, bleu
 * sont gardées. Se pose après le calcul d'`outgoingLight`.
 */
export function shoulder(from: number, room: number): string {
  return /* glsl */ `
float pmbPeak = max( outgoingLight.r, max( outgoingLight.g, outgoingLight.b ) );
float pmbOver = max( 0.0, pmbPeak - ${from.toFixed(2)} );
outgoingLight *= ( pmbPeak - pmbOver + pmbOver / ( 1.0 + pmbOver / ${room.toFixed(2)} ) ) / max( pmbPeak, 1e-4 );
`;
}

const ANCHOR = '#include <opaque_fragment>';

/** Le genou des métaux, à la place de la dernière étape du nuanceur (moteur fondu : un nuanceur à lui). */
export const METAL_OPAQUE = `${shoulder(0.6, 1.1)}\n${ANCHOR}`;

const MAPS = '#include <lights_fragment_maps>';

/** Un chrome reste un chrome : sous un néon pur, une jante passait pour peinte en bleu ou en rouge. */
const PALER = /* glsl */ `${MAPS}
#if defined( RE_IndirectSpecular )
radiance = mix( vec3( dot( radiance, vec3( 1.0 / 3.0 ) ) ), radiance, 0.5 );
#endif`;

/** Pose le genou sur un métal du véhicule ; une pièce mate ou émissive ne passe pas par ici. */
export function softenMetal(material: MeshStandardMaterial): void {
  material.onBeforeCompile = (shader) => {
    for (const anchor of [ANCHOR, MAPS]) if (!shader.fragmentShader.includes(anchor)) throw new Error(`Métal : repère ${anchor} introuvable`);
    shader.fragmentShader = shader.fragmentShader.replace(MAPS, PALER).replace(ANCHOR, METAL_OPAQUE);
  };
  material.customProgramCacheKey = () => 'pmb-metal-2';
}
