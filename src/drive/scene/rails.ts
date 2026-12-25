// Chaussée des vieilles rues (route.json, « dallage » et « rails ») : grandes dalles de granit posées en travers et, dans une rue
// à tramway, deux voies de rails encastrés. Suite du bloc de la chaussée de sol.ts, dans son nuanceur. Aucune ville n'est nommée ici.

/** Écart de l'axe d'une voie à l'axe de la chaussée et demi-écartement des rails, m (tools/maps/tramway.mjs pose les câbles au même endroit). */
export const VOIE = { axe: 1.9, demi: 0.72 } as const;

export const CHAUSSEE_RAILS = /* glsl */ `
#ifdef PMB_DALLAGE
{
  float s = vPmbRoad.x;
  if ( PMB_DALLAGE ) {
    float lat = vPmbRoad.y;
    vec2 p = vec2( lat / 0.72, s / 0.36 );
    p.x += 0.5 * mod( floor( p.y ), 2.0 ) + 0.13 * sin( floor( p.y ) * 2.3 );
    vec2 id = floor( p );
    vec2 c = 0.5 - abs( fract( p ) - 0.5 );
    vec2 bord = c * vec2( 0.72, 0.36 );
    float net = 1.0 - smoothstep( 0.06, 0.34, length( vec2( fwidth( lat ), fwidth( s ) ) ) );
    float joint = 1.0 - smoothstep( 0.008, 0.026 + px, min( bord.x, bord.y ) );
    float ton = pmbHash( id );
    float plage = pmbNoise( q * 0.27 + 5.0 ) * 0.6 + pmbNoise( q * 1.1 ) * 0.4;
    vec3 granit = mix( vec3( 0.07, 0.074, 0.08 ), vec3( 0.13, 0.135, 0.14 ), mix( 0.45, ton, net ) );
    diffuseColor.rgb = granit * ( 0.62 + 0.7 * plage ) * ( 1.0 - 0.55 * joint * net ) * ( 1.0 - 0.1 * ( 1.0 - net ) );
    roughnessFactor = mix( 0.58, 0.46 + 0.22 * ton + 0.3 * joint, net );
    pmbSolLow = mix( 0.5, 0.3 + 0.7 * joint, net );
    pmbSolGrain = 0.5;
    pmbSolN = vec3( ton - 0.5, 0.0, pmbHash( id + 19.0 ) - 0.5 ) * 0.16 * net;
    #ifdef PMB_RAILS
    // Rail à gorge : champignon poli de 7 cm, gorge noire du côté de la voie.
    float w = max( fwidth( lat ), 0.004 );
    float x = abs( abs( lat ) - ${VOIE.axe.toFixed(2)} ) - ${VOIE.demi.toFixed(2)};
    float voie = PMB_RAILS ? 1.0 : 0.0;
    float acier = pmbBox( x, -0.035, 0.035, w ) * voie;
    float gorge = pmbBox( x, -0.085, -0.035, w ) * voie;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012 ), gorge );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.34, 0.35, 0.37 ), acier );
    roughnessFactor = mix( roughnessFactor, 0.2, acier );
    pmbSolLow = mix( pmbSolLow, 1.0, max( acier, gorge ) );
    pmbSolN *= 1.0 - acier;
    #endif
  }
}
#endif
`;
