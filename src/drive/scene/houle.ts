// Océan à houle (route.json, « mer ») : longues vagues du large, rouleaux qui se lèvent en
// approchant du rivage, écume au pied des falaises, hauts-fonds turquoise. La distance au rivage est dans les
// sommets (tools/maps/houle.mjs, uv.x) ; tout le reste est calculé par pixel, sans texture ni géométrie animée.
// Les morceaux sont insérés par src/drive/scene/materiaux.ts.

export const HOULE_VERTEX_HEAD = /* glsl */ `
#ifdef PMB_HOULE
varying vec2 vPmbRive;
#endif
`;

/** `PMB_LARGE` : la mer jusqu'à l'horizon, même rangement en profondeur que le relief lointain (decor.ts). */
export const HOULE_VERTEX = /* glsl */ `
#ifdef PMB_HOULE
vPmbRive = uv;
#ifdef PMB_LARGE
gl_Position.z = ( 0.99985 + 0.00014 * clamp( log2( max( gl_Position.w, 150.0 ) / 150.0 ) / 7.4, 0.0, 1.0 ) ) * gl_Position.w;
#endif
#endif
`;

export const HOULE_HEAD = /* glsl */ `
#ifdef PMB_HOULE
// Distance au rivage (m) ; 1 sur l'eau plate d'une rivière.
varying vec2 vPmbRive;
float pmbEcume = 0.0;
float pmbFond = 0.0;
vec3 pmbHouleN = vec3( 0.0, 1.0, 0.0 );
// Pente d'un train de vagues de longueur l (m) allant vers dir ; effacée quand la vague passe sous le pixel.
vec2 pmbTrain( vec2 q, vec2 dir, float l, float pente, float px ) {
  float k = 6.2832 / l;
  float ph = dot( q, dir ) * k - sqrt( 9.81 * k ) * pmbTime + 2.2 * pmbNoise( q / ( l * 3.1 ) );
  return dir * pente * cos( ph ) * ( 1.0 - smoothstep( 0.12, 0.5, px / l ) );
}
#endif
`;

/** Teinte de l'eau et écume : posées dans diffuseColor, elles prennent la lumière du moment. */
export const HOULE_SURFACE = /* glsl */ `
#ifdef PMB_HOULE
{
  vec2 q = vPmbWorld.xz;
  float d = vPmbRive.x;
  float vif = 1.0 - vPmbRive.y;
  float px = length( fwidth( q ) );
  vec2 pente = pmbTrain( q, vec2( 0.33, -0.944 ), 74.0, 0.085, px ) + pmbTrain( q, vec2( 0.12, -0.993 ), 41.0, 0.07, px )
    + pmbTrain( q, vec2( 0.6, -0.8 ), 23.0, 0.05, px ) + pmbTrain( q, vec2( -0.25, -0.968 ), 11.0, 0.05, px );
  // Rouleaux : des fronts parallèles au rivage, qui avancent, se cassent par morceaux et laissent leur traîne au large.
  float cote = pmbNoise( q * 0.011 + 3.0 );
  float onde = ( d + 9.0 * pmbNoise( q * 0.03 ) + 3.0 * pmbNoise( q * 0.12 ) ) / 25.0 + pmbTime * 0.13;
  float rang = floor( onde );
  float f = fract( onde );
  float brise = smoothstep( 88.0 + 40.0 * cote, 30.0, d ) * smoothstep( 0.22, 0.52, pmbNoise( vec2( q.x + q.y * 0.6, q.y - q.x * 0.6 ) * 0.017 + rang * 7.7 ) + 0.42 * smoothstep( 46.0, 8.0, d ) );
  float net = max( 0.03, px / 25.0 );
  float front = smoothstep( 0.0, net, f );
  // Mousse : dentelle de bulles, pleine sur la crête, trouée dans la traîne.
  float loin = smoothstep( 0.25, 1.6, px );
  float bulles = mix( 0.62 * pmbNoise( q * 0.85 + vec2( pmbTime * 0.11, 0.0 ) ) + 0.38 * pmbNoise( q * 2.9 - vec2( 0.0, pmbTime * 0.16 ) ), 0.5, loin );
  float train = mix( 0.2, 0.62, smoothstep( 60.0, 12.0, d ) );
  float corps = front * ( 1.0 - smoothstep( 0.05, train, f ) );
  float crete = front * ( 1.0 - smoothstep( 0.05, 0.13, f ) );
  float mousse = brise * max( crete, smoothstep( 1.06 - 0.8 * corps, 1.3 - 0.8 * corps, bulles + 0.3 ) * step( 0.01, corps ) );
  // Ressac au pied de la roche : une frange blanche qui monte et se retire.
  float jet = 5.0 + 3.4 * sin( pmbTime * 0.55 + 5.0 * cote ) + 6.0 * ( pmbNoise( q * 0.09 ) - 0.3 );
  mousse = max( mousse, ( 1.0 - smoothstep( jet * 0.35, max( jet, 1.5 ), d ) ) * smoothstep( 0.16, 0.5, bulles + 0.35 * ( 1.0 - smoothstep( 0.0, max( jet, 1.5 ), d ) ) ) );
  // Moutons au large.
  float mouton = smoothstep( 0.8, 0.9, pmbNoise( q * vec2( 0.05, 0.11 ) + vec2( pmbTime * 0.05, pmbTime * 0.1 ) ) ) * smoothstep( 0.45, 0.7, bulles ) * ( 1.0 - loin );
  pmbEcume = vif * clamp( max( mousse, 0.55 * mouton ), 0.0, 1.0 );
  pmbFond = exp( -max( d - 4.0, 0.0 ) / 46.0 );
  // La face du rouleau se dresse juste avant la crête : elle laisse passer le jour, vert clair.
  float face = brise * smoothstep( 0.8, 0.99, f ) * ( 1.0 - loin );
  pmbFond = clamp( pmbFond + 0.5 * face, 0.0, 1.0 );
  pmbHouleN = normalize( vec3( -pente.x * vif, 1.0, -pente.y * vif ) );
  float plaque = 0.8 + 0.4 * pmbNoise( q * 0.006 + 9.0 );
  vec3 eau = diffuseColor.rgb * plaque * mix( vec3( 1.0 ), vec3( 2.6, 5.4, 3.7 ), pmbFond );
  diffuseColor.rgb = mix( eau, vec3( 0.78, 0.82, 0.82 ) * ( 0.84 + 0.32 * bulles ), pmbEcume );
  roughnessFactor = mix( 0.32, 1.0, pmbEcume );
}
#endif
`;

export const HOULE_NORMAL = /* glsl */ `
#ifdef PMB_HOULE
normal = normalize( ( viewMatrix * vec4( pmbHouleN, 0.0 ) ).xyz );
#endif
`;

/** Ciel dans la mer : au ras de l'eau, les vagues renvoient un ciel plus haut que l'horizon, donc plus sombre que lui. */
export const HOULE_REFLET = /* glsl */ `
#ifdef PMB_HOULE
{
  float loin = smoothstep( 1.0, 14.0, length( fwidth( pW.xz ) ) );
  vec3 N = normalize( vec3( Nw.x + pmbHouleN.x, 1.0, Nw.z + pmbHouleN.z ) );
  vec3 Rh = reflect( -pmbV, N );
  Rh.y = abs( Rh.y ) + mix( 0.05, 0.2, loin );
  Rh = normalize( Rh );
  float F = 0.02 + 0.7 * pow( 1.0 - clamp( dot( N, pmbV ), 0.0, 1.0 ), 5.0 );
  vec3 ciel = mix( pmbSkyHorizon, pmbSkyZenith, smoothstep( 0.0, 0.45, Rh.y ) );
  // Chemin de l'astre : une colonne étroite sous lui, pailletée de près, continue au loin.
  vec2 vers = normalize( -pmbV.xz + 1e-5 );
  float axe = max( dot( vers, normalize( pmbMoonDir.xz ) ), 0.0 );
  float eclat = max( dot( Rh, pmbMoonDir ), 0.0 );
  float paillettes = mix( smoothstep( 0.5, 0.86, pmbNoise( pW.xz * vec2( 0.55, 1.1 ) + pmbTime * vec2( 0.4, 0.7 ) ) ) * 2.4, 0.62, loin );
  vec3 chemin = pmbMoonColor * ( pow( axe, 420.0 ) * 0.9 + pow( axe, 60.0 ) * 0.16 ) * paillettes * smoothstep( 0.5, 0.95, eclat );
  reflet = ( ciel * F * mix( 1.5, 1.0, pmbJour ) + chemin * mix( 0.5, 1.0, pmbJour ) * ( 1.0 - max( pmbRain, pmbSnow ) ) ) * ( 1.0 - 0.92 * pmbEcume );
}
#endif
`;
