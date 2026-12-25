// Tours de verre, marbre gothique, façades à balcons de fer : suite des styles du bâti de pierre
// (pierre.ts), dans son nuanceur. Mêmes variables : t (teinte), q (mètres ou travées), fw, px, loin, h, lum, eclat.
// Aucune ville n'est nommée ici.

/** Styles, mêmes numéros que STYLES de tools/maps/volumes.mjs. */
export const STYLES_TOURS = { vitrage: 28, gothique: 29 } as const;
const st = STYLES_TOURS;

/** Avant PIERRE_FRAGMENT : l'horloge du décor, arrêtée en économie et avec « moins de mouvement ». */
export const TOURS_FRAGMENT_HEAD = /* glsl */ `
#ifdef PMB_PIERRE
uniform float pmbVent;
#endif
`;

/** Immeuble à balcons de fer (tools/maps/immeubles.mjs, `balcons`) : le bleu de la teinte vaut 56 ou 199. */
export const BALCONS = /* glsl */ `
      if ( balcons ) {
        // Ocre jaune, gris perle, crème, gris rosé, terre pâle, pierre.
        float d = fract( graine * 9.7 );
        creme = d < 0.26 ? vec3( 0.62, 0.42, 0.19 ) : d < 0.42 ? vec3( 0.47, 0.47, 0.45 ) : d < 0.64 ? vec3( 0.66, 0.57, 0.42 ) : d < 0.76 ? vec3( 0.52, 0.43, 0.37 ) : d < 0.88 ? vec3( 0.56, 0.33, 0.19 ) : vec3( 0.58, 0.54, 0.47 );
      }
`;

/** Dans la suite des « else if » de PIERRE_FRAGMENT. */
export const TOURS_BRANCHES = /* glsl */ `
  else if ( style == ${st.vitrage} ) {
    // Mur-rideau : une travée et un étage par unité. La nuit, des plateaux allumés, et un filet de la teinte à chaque
    // dalle, qui s'allume étage par étage en montant.
    vec2 f = fract( q );
    float etage = floor( q.y );
    float fin = 1.0 - smoothstep( 0.3, 1.0, max( fw.x, fw.y ) );
    float dalle = mix( 0.16, 1.0 - pmbBox( f.y, 0.0, 0.84, fw.y ), 1.0 - smoothstep( 0.6, 1.4, fw.y ) );
    float montant = mix( 0.08, 1.0 - pmbBox( f.x, 0.04, 0.96, fw.x ), fin );
    float bloc = floor( q.x / 3.0 + 5.0 * pmbHash( vec2( etage, 3.0 ) ) );
    float plateau = step( 0.78, pmbHash( vec2( etage, 11.0 ) + floor( vPmbTeinte.b * 50.0 ) ) );
    float allume = max( plateau * 0.8, step( 0.7, pmbHash( vec2( bloc, etage * 1.7 ) ) ) );
    float ton = pmbHash( vec2( bloc * 3.1, etage ) );
    vec3 bureau = mix( vec3( 1.0, 0.76, 0.48 ), vec3( 0.75, 0.9, 1.0 ), step( 0.45, ton ) );
    // Plateau vu d'en bas : dalles lumineuses au plafond, fond plus sombre vers le plancher, stores baissés par endroits.
    float plafond = pmbBox( f.y, 0.7, 0.78, fw.y ) * pmbBox( fract( q.x * 0.5 ), 0.1, 0.7, fw.x );
    float store = step( 0.6, pmbHash( floor( q ) * 1.3 ) ) * step( 0.84 - 0.6 * pmbHash( floor( q ) + 3.0 ), f.y );
    float piece = mix( 0.42, ( 0.16 + 0.5 * smoothstep( 0.1, 0.8, f.y ) ) * ( 1.0 - 0.5 * store ) + 0.9 * plafond, fin );
    lum += bureau * allume * ( 1.0 - dalle ) * ( 1.0 - montant ) * ( 0.22 + 0.5 * ton ) * piece;
    float monte = fract( ( etage + 0.5 ) / 26.0 - pmbVent * 0.09 );
    float filet = mix( 0.13, pmbBox( f.y, 0.86, 0.97, fw.y ), 1.0 - smoothstep( 0.5, 1.2, fw.y ) );
    lum += t * filet * ( 0.45 + 3.2 * pow( monte, 5.0 ) ) * ( 0.4 + eclat );
    t = mix( mix( vec3( 0.05, 0.075, 0.1 ), t * 0.2, 0.35 ) * ( 0.75 + 0.5 * pmbHash( floor( q ) + 7.0 ) ), vec3( 0.3, 0.32, 0.34 ), max( dalle * 0.8, montant * 0.7 ) );
    pmbGlass = ( 1.0 - dalle ) * ( 1.0 - montant );
    roughnessFactor = mix( 0.4, 0.1, pmbGlass );
    eclat = 0.0;
  } else if ( style == ${st.gothique} && vPmbTeinte.b < 0.004 ) {
    // Verrière d'ogive dans son cadre de marbre (teinte sans bleu : largeur et hauteur du panneau en dixièmes et cinquièmes
    // de mètre) : lancettes entre des meneaux, vitrail éclairé du dedans la nuit.
    vec2 k = vPmbTeinte.rg * vec2( 25.5, 51.0 );
    float x = abs( q.x - 0.5 * k.x );
    float r = 0.5 * k.x - 0.35;
    float nais = k.y - 0.35 - 1.6 * r;
    float w = max( px, 0.01 );
    float ogive = q.y < nais ? r - x : r * ( 1.0 - pow( clamp( ( q.y - nais ) / ( 1.6 * r ), 0.0, 1.0 ), 1.7 ) ) - x;
    float baie = clamp( ogive / w + 0.5, 0.0, 1.0 ) * smoothstep( 0.5 - w, 0.5 + w, q.y );
    float pas = r * 2.0 / 3.0;
    float meneau = 1.0 - pmbBox( abs( fract( ( q.x - 0.5 * k.x ) / pas ) - 0.5 ) * pas, 0.0, 0.5 * pas - 0.13, w );
    meneau = max( meneau, pmbBox( abs( ogive - 0.45 ), -1.0, 0.1, w ) * step( nais, q.y ) );
    meneau = max( meneau, 1.0 - pmbBox( fract( q.y / 3.4 ) * 3.4, 0.14, 9.0, w ) );
    vec2 m = floor( q * vec2( 2.6, 2.1 ) );
    float g = pmbHash( m + floor( k * 7.0 ) );
    vec3 v = g < 0.42 ? vec3( 0.1, 0.2, 0.8 ) : g < 0.68 ? vec3( 0.85, 0.12, 0.1 ) : g < 0.9 ? vec3( 1.0, 0.6, 0.18 ) : vec3( 0.15, 0.6, 0.3 );
    v = mix( v, vec3( 0.55, 0.32, 0.36 ), smoothstep( 0.12, 0.5, px ) );
    float verre = baie * ( 1.0 - meneau );
    t = mix( vec3( 0.8, 0.76, 0.72 ) * ( 0.9 + 0.2 * grain ), vec3( 0.03, 0.03, 0.04 ), verre );
    lum += v * verre * 0.85 + t * vec3( 1.0, 0.95, 0.88 ) * eclat * 0.5 * ( 1.0 - verre );
    eclat = 0.0;
  } else if ( style == ${st.gothique} ) {
    // Marbre gothique : nervures serrées, registres d'arcs aveugles en ogive, larmiers. Projecteurs blancs.
    float net = 1.0 - smoothstep( 0.16, 0.9, px );
    float pan = abs( fract( q.x / 1.7 ) - 0.5 ) * 1.7;
    float haut = 6.4;
    float y = fract( q.y / haut ) * haut;
    float pointe = 0.6 - 0.6 * pow( clamp( ( y - 4.1 ) / 1.5, 0.0, 1.0 ), 1.6 );
    float w = max( px, 0.01 );
    float creux = clamp( ( pointe - pan ) / w + 0.5, 0.0, 1.0 ) * pmbBox( y, 0.5, 5.6, w );
    float moulure = clamp( ( pointe + 0.13 - pan ) / w + 0.5, 0.0, 1.0 ) * pmbBox( y, 0.4, 5.75, w ) - creux;
    float meneau = pmbBox( pan, -1.0, 0.06, w ) * step( y, 4.5 );
    float larmier = pmbBox( y, 5.98, 6.4, w );
    float ombreL = pmbBox( y, 5.72, 5.98, w );
    float relief = 0.92 - 0.6 * creux * ( 1.0 - 0.8 * meneau ) + 0.12 * moulure + 0.16 * larmier - 0.45 * ombreL;
    t *= mix( 0.66, relief, 0.1 + 0.9 * net );
    t *= mix( vec3( 1.0 ), vec3( 1.05, 0.93, 0.88 ), smoothstep( 0.4, 0.75, pmbHash( floor( vec2( q.x / 1.7, q.y / 1.6 ) ) ) ) );
    t *= 0.92 + 0.36 * pmbNoise( vec2( q.x * 0.35, q.y * 0.12 ) + vPmbWorld.xz * 0.03 );
    // Un pan tourné vers le soleil couchant ou levant prend plus de lumière que ses retours : les arêtes se lisent.
    float versLumiere = 0.5 + 0.5 * abs( nW.x );
    lum += t * vec3( 1.0, 0.95, 0.88 ) * eclat * versLumiere * mix( 0.45, 1.0, mur ) * mix( 0.44, 0.58, exp( -max( q.y, 0.0 ) / 22.0 ) );
    eclat = 0.0;
  }
`;
