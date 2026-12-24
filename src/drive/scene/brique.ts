// Brique, tuile vernissée, bulbes peints, galeries illuminées : suite des styles du bâti de
// pierre (pierre.ts), dans son nuanceur. Mêmes variables : t (teinte), q (mètres ou travées), fw, px, loin, h, lum,
// eclat. Aucune ville n'est nommée ici.

/** Styles, mêmes numéros que STYLES de tools/maps/volumes.mjs. */
export const STYLES_BRIQUE = { brique: 22, bulbe: 23, tuiles: 24, galerie: 25 } as const;
const st = STYLES_BRIQUE;

/** Avant PIERRE_FRAGMENT : fonctions. */
export const BRIQUE_FRAGMENT_HEAD = /* glsl */ `
#ifdef PMB_PIERRE
// Teinte sur un octet : 3 bits de rouge, 3 de vert, 2 de bleu (tools/maps/coupoles.mjs, octet).
vec3 pmbOctet( float v ) {
  float o = floor( v * 255.0 + 0.5 );
  float r = floor( o / 32.0 );
  float g = floor( mod( o, 32.0 ) / 4.0 );
  return pow( vec3( r / 7.0, g / 7.0, mod( o, 4.0 ) / 3.0 ), vec3( 2.2 ) );
}
// Petites ampoules tous les pas mètres sur une ligne : distance à la ligne d, abscisse a. De loin, un filet continu.
float pmbAmpoules( float d, float a, float pas, float w ) {
  float r = 0.055;
  float pres = length( vec2( ( fract( a / pas ) - 0.5 ) * pas, d ) );
  float net = 1.0 - smoothstep( r - w * 0.5, r + w, pres );
  float filet = ( 1.0 - smoothstep( 0.0, max( 0.1, w * 1.1 ), abs( d ) ) ) * min( 1.0, 0.16 / max( w, 0.02 ) );
  return mix( net * 2.2, filet, smoothstep( 0.05, 0.13, w ) );
}
#endif
`;

/** Immeuble enduit de couleur (tools/maps/immeubles.mjs, `enduits`) : le bleu de la teinte vaut 1/8 ou 7/8 au lieu de 0 ou 1. */
export const ENDUITS = /* glsl */ `
      if ( abs( abs( don.b - 0.5 ) - 0.375 ) < 0.06 ) {
        float d = fract( graine * 9.7 );
        creme = d < 0.3 ? vec3( 0.7, 0.5, 0.22 ) : d < 0.48 ? vec3( 0.66, 0.36, 0.28 ) : d < 0.64 ? vec3( 0.36, 0.5, 0.44 ) : d < 0.8 ? vec3( 0.62, 0.6, 0.55 ) : d < 0.9 ? vec3( 0.42, 0.52, 0.62 ) : vec3( 0.72, 0.58, 0.4 );
      }
`;

/** Dans la suite des « else if » de PIERRE_FRAGMENT. */
export const BRIQUE_BRANCHES = /* glsl */ `
  else if ( style == ${st.brique} ) {
    // Briques de 27 cm sur 9, joints clairs de près ; de loin, des pans reprises de tons voisins et des coulures.
    vec2 b = vec2( q.x * 3.7, q.y * 11.0 );
    float rang = floor( b.y );
    b.x += 0.5 * mod( rang, 2.0 );
    float net = 1.0 - smoothstep( 0.012, 0.05, px );
    float joint = 1.0 - pmbBox( fract( b.x ), 0.04, 0.96, fw.x * 3.7 ) * pmbBox( fract( b.y ), 0.1, 0.9, fw.y * 11.0 );
    t *= mix( 1.0, 0.8 + 0.4 * pmbHash( floor( b ) ), net );
    t = mix( t, vec3( 0.34, 0.27, 0.22 ), joint * net * 0.5 );
    float tache = pmbNoise( vec2( q.x * 0.33, q.y * 0.21 ) + vPmbWorld.xz * 0.05 );
    t *= 0.8 + 0.4 * tache;
    t *= 1.0 - 0.1 * smoothstep( 0.5, 0.8, pmbNoise( vec2( q.x * 1.7, q.y * 0.3 ) + 3.7 ) );
    t = mix( t, t * vec3( 1.1, 0.92, 0.84 ), smoothstep( 0.4, 0.7, pmbNoise( vec2( q.x * 0.9, q.y * 1.1 ) ) ) * 0.6 );
  } else if ( style == ${st.bulbe} ) {
    // Bulbe peint : deux couleurs et un dessin (coupoles.mjs, MOTIFS) ; q compte des demi-côtes et des rangs.
    vec3 a = pmbOctet( vPmbTeinte.r );
    vec3 c = pmbOctet( vPmbTeinte.g );
    int motif = int( vPmbTeinte.b * 255.0 + 0.5 );
    float w = max( fw.x, fw.y );
    float modele = 1.0;
    if ( motif == 1 || motif == 2 ) {
      float x = fract( q.x * 0.25 );
      t = mix( a, c, pmbBox( x, 0.25, 0.75, fw.x * 0.25 ) );
      modele = 0.72 + 0.42 * abs( cos( q.x * 1.5708 ) );
    } else if ( motif == 3 ) {
      // Pointes de diamant : chaque losange prend la lumière d'un côté, l'ombre de l'autre.
      vec2 k = vec2( q.x + q.y, q.x - q.y ) * 0.5;
      vec2 f = fract( k ) - 0.5;
      float damier = mod( floor( k.x ) + floor( k.y ), 2.0 );
      t = mix( a, c, damier );
      float pan = f.x + f.y > 0.0 ? ( f.x > f.y ? 1.12 : 0.86 ) : ( f.x > f.y ? 0.98 : 0.68 );
      modele = mix( pan, 0.92, smoothstep( 0.2, 0.7, w ) );
    } else if ( motif == 4 ) {
      float z = q.y * 0.9 + abs( fract( q.x * 0.25 ) - 0.5 ) * 2.6;
      t = mix( a, c, pmbBox( fract( z ), 0.0, 0.5, fwidth( z ) ) );
    } else if ( motif == 5 ) {
      vec2 e = vec2( q.x + 0.5 * mod( floor( q.y * 2.0 ), 2.0 ), q.y * 2.0 );
      vec2 f = vec2( fract( e.x ) - 0.5, fract( e.y ) );
      float bord = smoothstep( 0.42, 0.56, length( vec2( f.x, f.y - 0.55 ) ) );
      t = mix( a, c, bord * ( 1.0 - smoothstep( 0.3, 0.9, w ) ) );
    } else t = a;
    t *= modele * ( 0.9 + 0.2 * grain * ( 1.0 - loin ) );
    // Neige au creux des côtes et sur le haut des ventres.
    t = mix( t, vec3( 0.44, 0.47, 0.53 ), pmbSnowL * smoothstep( 0.28, 0.6, nW.y + 0.35 * ( pmbNoise( q * vec2( 1.3, 0.8 ) ) - 0.5 ) ) );
    roughnessFactor = 0.42;
    // Projecteurs blancs doux : les couleurs restent franches la nuit.
    float vers = 0.62 + 0.38 * dot( nW, vec3( 0.52, 0.2, -0.83 ) );
    lum += t * vec3( 1.0, 0.86, 0.68 ) * eclat * vers * 0.95;
    eclat = 0.0;
  } else if ( style == ${st.tuiles} ) {
    // Tuiles vernissées : rangs de 35 cm, arêtes claires, éclats de couleur.
    float net = 1.0 - smoothstep( 0.05, 0.22, px );
    vec2 e = vec2( q.x * 3.2 + 0.5 * mod( floor( q.y * 2.9 ), 2.0 ), q.y * 2.9 );
    t *= mix( 1.0, ( 0.72 + 0.5 * pmbHash( floor( e ) ) ) * ( 0.75 + 0.35 * fract( e.y ) ), net );
    t *= 0.85 + 0.3 * pmbNoise( vPmbWorld.xz * 0.6 + vPmbWorld.y );
    // Une tente est trop raide pour le manteau commun : la neige y tient par plaques.
    t = mix( t, vec3( 0.44, 0.47, 0.53 ), pmbSnowL * 0.85 * smoothstep( 0.46, 0.6, pmbNoise( q * vec2( 0.9, 1.6 ) + vPmbWorld.xz * 0.2 ) ) );
    roughnessFactor = 0.38;
    h = 5.0;
    lum += t * vec3( 0.9, 0.85, 0.7 ) * eclat * 0.5;
  } else if ( style == ${st.galerie} ) {
    // Long magasin à arcades : une grande baie cintrée par travée et par étage, vitrine chaude au fond, et toutes les
    // arêtes (corniches, pilastres, arcs) soulignées de petites ampoules la nuit.
    vec2 sol = vec2( dot( dFdx( vPmbWorld ).xz, vec2( -nW.z, nW.x ) ), dot( dFdy( vPmbWorld ).xz, vec2( -nW.z, nW.x ) ) );
    vec2 taille = vec2( length( sol ), length( vec2( dFdx( vPmbWorld.y ), dFdy( vPmbWorld.y ) ) ) ) / vec2( length( vec2( dFdx( q.x ), dFdy( q.x ) ) ), length( vec2( dFdx( q.y ), dFdy( q.y ) ) ) );
    float x = abs( fract( q.x ) - 0.5 ) * taille.x;
    float y = fract( q.y ) * taille.y;
    float r = min( 0.36 * taille.x, 0.3 * taille.y );
    float nais = 0.86 * taille.y - r;
    float arc = y < nais ? r - x : r - length( vec2( x, y - nais ) );
    float w = max( px, 0.01 );
    float baie = clamp( arc / w + 0.5, 0.0, 1.0 ) * step( 0.5, y );
    vec2 f = vec2( ( fract( q.x ) - 0.5 ) * taille.x, y ) - derive * 0.5;
    float fond = baie * clamp( ( ( f.y < nais ? r - abs( f.x ) : r - length( vec2( f.x, f.y - nais ) ) ) ) / w + 0.5, 0.0, 1.0 );
    float detail = 1.0 - smoothstep( 0.12, 0.6, px );
    float bois = max( 1.0 - pmbBox( abs( fract( f.x / 1.3 + 0.5 ) - 0.5 ) * 1.3, 0.04, 9.0, px ), 1.0 - pmbBox( abs( fract( f.y / 1.5 ) - 0.5 ) * 1.5, 0.035, 9.0, px ) ) * detail;
    float pilier = 0.5 * taille.x - x;
    t *= 0.9 + 0.2 * pmbNoise( vPmbWorld.xz * 0.3 + vPmbWorld.y * 0.3 );
    t *= 1.0 + 0.2 * pmbBox( pilier, -1.0, 0.4, px ) * detail - 0.34 * pmbBox( pilier, 0.4, 0.55, px ) * detail;
    t *= 1.0 + 0.22 * pmbBox( taille.y - y, -1.0, 0.45, px ) - 0.34 * pmbBox( taille.y - y, 0.45, 0.62, px );
    t *= 1.0 + 0.2 * pmbBox( arc, -0.35, 0.0, px );
    t = mix( t, t * 0.4, baie );
    t = mix( t, mix( vec3( 0.05, 0.055, 0.06 ), vec3( 0.2, 0.17, 0.13 ), bois ), fond );
    float etage = floor( q.y );
    lum += vec3( 1.0, 0.66, 0.34 ) * fond * ( 1.0 - 0.8 * bois ) * ( etage < 1.0 ? 0.95 : 0.5 ) * ( 0.7 + 0.5 * pmbHash( vec2( floor( q.x ), etage ) ) );
    vec3 feu = vec3( 1.0, 0.68, 0.32 );
    float amp = pmbAmpoules( arc + 0.18, y < nais ? y : atan( x, y - nais ) * ( r + 0.18 ), 0.42, w ) * step( 0.6, y );
    amp = max( amp, pmbAmpoules( pilier - 0.42, y, 0.42, w ) );
    amp = max( amp, pmbAmpoules( taille.y - y - 0.22, x, 0.42, w ) );
    lum += feu * amp * 1.7 * mix( 1.0, 0.12, pmbJour );
    pmbGlass = fond * ( 1.0 - bois ) * detail;
    roughnessFactor = mix( roughnessFactor, 0.12, pmbGlass );
    h = 4.0 + q.y * 2.0;
  }
`;
