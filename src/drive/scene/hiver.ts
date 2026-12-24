// Hiver et vieilles places : arbres nus, dont les branches restent blanches quand il neige, et chaussée de pavés
// sombres. Une carte les choisit par son climat (src/data/climats.ts) et par ses tronçons pavés (route.json,
// « paves ») ; aucune n'est citée ici.

/** Houppier d'un arbre sans feuilles, dans la branche des UV de 0 à 1 (materiaux.ts) : charpentières et brindilles. */
export const RAMURE_NUE = /* glsl */ `
#ifdef PMB_HIVER
  vec2 q = vPmbBranch * 2.0 - 1.0;
  float w = length( fwidth( q ) );
  // Les veines d'un bruit s'étirent du tronc vers la cime ; elles s'amincissent au bord.
  float r = length( q );
  vec2 e = vec2( atan( q.x, q.y + 1.15 ) * 5.2, r * 2.1 );
  float gros = abs( pmbNoise( e * vec2( 1.6, 0.9 ) + pmbSeed * 9.0 ) - 0.5 );
  float fin = abs( pmbNoise( q * 7.5 + e * vec2( 1.5, 0.4 ) - pmbSeed * 5.0 ) - 0.5 );
  float brin = abs( pmbNoise( q * 17.0 + pmbSeed * 3.0 ) - 0.5 );
  float trait = max( max( 0.058 - gros, 0.05 - fin ), 0.036 - brin ) + min( w * 0.32, 0.026 ) - 0.03 * smoothstep( 0.55, 1.0, r );
  if ( trait < 0.0 || r > 0.8 + 0.4 * pmbNoise( q * 3.1 + pmbSeed ) ) discard;
  pmbLeaf = 1.0;
  diffuseColor.rgb = vec3( 0.085, 0.066, 0.052 ) * ( 0.7 + 0.6 * pmbSeed );
  // Givre et neige posés sur le dessus des branches.
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.42, 0.45, 0.52 ), pmbSnowL * ( 0.45 + 0.4 * step( 0.5, pmbNoise( q * 23.0 ) ) ) );
#else`;

/** Chaussée pavée en rangs (route.json, « modeles.chaussee ») : petits pavés en travers, bandes plus claires ; `s` et `lat` sont l'abscisse et l'écart à l'axe. */
export const CHAUSSEE_PAVEE = /* glsl */ `
#ifdef PMB_RANGS
if ( PMB_RANGS ) {
  float ligne = floor( s * 6.6 );
  vec2 b = vec2( s * 6.6, lat * 4.4 + 0.5 * mod( ligne, 2.0 ) );
  float net = 1.0 - smoothstep( 0.03, 0.1, px );
  float joint = 1.0 - pmbBox( fract( b.x ), 0.09, 0.93, w * 6.6 ) * pmbBox( fract( b.y ), 0.06, 0.95, w * 4.4 );
  float carre = pmbHash( floor( b ) + 3.0 );
  vec3 roche = mix( vec3( 0.074, 0.075, 0.082 ), vec3( 0.12, 0.104, 0.1 ), pmbNoise( vec2( s, lat ) * 0.35 ) );
  roche *= mix( 1.0, 0.62 + 0.76 * carre, net );
  // Panneaux de six mètres cernés d'un double rang clair : ce qui se lit encore à cent mètres.
  float cerne = max( 1.0 - pmbBox( abs( fract( s / 6.0 ) - 0.5 ) * 6.0, -1.0, 2.82, w ), 1.0 - pmbBox( abs( fract( lat / 5.4 + 0.5 ) - 0.5 ) * 5.4, 0.16, 9.0, w ) );
  roche *= 1.0 + 0.55 * cerne;
  roche *= 1.0 - 0.55 * joint * net;
  diffuseColor.rgb = roche;
  roughnessFactor = mix( 0.62, 0.86, joint * net );
}
#endif
`;

/** Condition du nuanceur : l'abscisse s tombe-t-elle dans une portion pavée ? @param paves [début, fin] en mètres */
export const conditionPaves = (paves: ReadonlyArray<readonly [number, number]>) => paves.map(([a, b]) => `( s > ${a.toFixed(1)} && s < ${b.toFixed(1)} )`).join(' || ');
