// Bâti de pierre et de fer des cartes à quais et à monuments (rôles « pierre » et « treillis »,
// tools/maps/volumes.mjs) : la géométrie ne porte que les volumes, le dessin est ici. Chaque sommet
// donne une teinte, un style (cinq bits) et une mise en lumière (trois bits) ; les coordonnées comptent
// des travées et des étages, ou des mètres. Le relief des baies est feint par le regard : le fond
// d'une fenêtre est lu en retrait du mur, son embrasure se découvre en passant devant.

import { DECO_BRANCHES, STYLES_DECO } from './deco.ts';
import { MARBRE_BRANCHE, STYLES_MARBRE } from './marbre.ts';
import { ENDUITS, BRIQUE_BRANCHES, BRIQUE_FRAGMENT_HEAD, STYLES_BRIQUE } from './brique.ts';
import { EST_RIVIERA, RIVIERA, RIVIERA_BRANCHES, RIVIERA_PIED, RIVIERA_VOLETS, STYLES_RIVIERA, TOUR_BRANCHE } from './riviera.ts';
import { BALCONS, STYLES_TOURS, TOURS_BRANCHES, TOURS_FRAGMENT_HEAD } from './tours.ts';

/** Styles, mêmes numéros que STYLES de tools/maps/volumes.mjs (un test vérifie l'accord). */
export const STYLES_PIERRE = {
  uni: 0,
  pierre: 1,
  fenetres: 2,
  arcades: 3,
  colonnade: 4,
  lancettes: 5,
  rosace: 6,
  horloge: 7,
  verriere: 8,
  zinc: 9,
  or: 10,
  lueur: 11,
  pave: 12,
  asphalte: 13,
  immeuble: 14,
  comble: 15,
  treillis: 16,
  dentelle: 17,
  rempart: 18,
  guet: 19,
  tuile: 20,
  arche: 21,
  ...STYLES_BRIQUE,
  ...STYLES_MARBRE,
  ...STYLES_TOURS,
  ...STYLES_DECO,
  ...STYLES_RIVIERA,
} as const;

export const PIERRE_VERTEX_HEAD = /* glsl */ `
#ifdef PMB_PIERRE
attribute vec4 color;
varying vec2 vPmbPlan;
flat varying vec4 vPmbTeinte;
#endif
`;

export const PIERRE_VERTEX = /* glsl */ `
#ifdef PMB_PIERRE
  // Coordonnées écrites au 1/64 (tools/maps/maillage.mjs).
  vPmbPlan = uv / 64.0;
  vPmbTeinte = color;
#endif
`;

export const PIERRE_FRAGMENT_HEAD = /* glsl */ `
#ifdef PMB_PIERRE
varying vec2 vPmbPlan;
flat varying vec4 vPmbTeinte;
#endif
${BRIQUE_FRAGMENT_HEAD}
${TOURS_FRAGMENT_HEAD}
`;

const st = STYLES_PIERRE;

/** Après la rugosité : teinte, lumière propre et vitres du bâti de pierre. */
export const PIERRE_FRAGMENT = /* glsl */ `
#ifdef PMB_PIERRE
{
  int code = int( vPmbTeinte.a * 255.0 + 0.5 );
  int style = code & 31;
  float eclat = float( code >> 5 ) / 7.0;
  vec3 t = pow( vPmbTeinte.rgb, vec3( 2.2 ) );
  vec2 q = vPmbPlan;
  vec2 fw = max( fwidth( q ), vec2( 1e-4 ) );
  vec3 nW = normalize( vPmbNormal );
  vec3 V = normalize( cameraPosition - vPmbWorld );
  float mur = 1.0 - smoothstep( 0.35, 0.7, abs( nW.y ) );
  // Dérive du regard dans le plan du mur, par mètre de profondeur : u le long, v vers le haut.
  vec2 derive = vec2( dot( V, vec3( -nW.z, 0.0, nW.x ) ), V.y ) / max( dot( V, nW ), 0.16 );
  float px = length( fwidth( vPmbWorld ) );
  float loin = smoothstep( 0.12, 0.6, px );
  vec3 lum = vec3( 0.0 );
  float ombre = 1.0;
  // Hauteur sur le volume, pour le dégradé des projecteurs : mètres, ou étages.
  float h = q.y;
  float grain = pmbNoise( vPmbWorld.xz * 1.7 + vPmbWorld.y * vec2( 2.3, 1.1 ) );
  if ( style == ${st.uni} ) {
    t *= 0.9 + 0.2 * grain * ( 1.0 - loin );
  } else if ( style == ${st.pierre} ) {
    // Pierre de taille : assises de 50 cm, joints croisés, blocs inégaux.
    float rang = floor( q.y * 2.0 );
    vec2 b = vec2( q.x + 0.5 * mod( rang, 2.0 ), q.y * 2.0 );
    float net = 1.0 - smoothstep( 0.05, 0.22, px );
    float joint = max( 1.0 - pmbBox( fract( b.x ), 0.02, 0.98, fw.x ), 1.0 - pmbBox( fract( b.y ), 0.05, 0.95, fw.y * 2.0 ) );
    t *= 1.0 - 0.34 * joint * net;
    t *= mix( 1.0, 0.86 + 0.26 * pmbHash( floor( b ) ), net );
    t *= 0.8 + 0.34 * pmbNoise( vPmbWorld.xz * 0.21 + vPmbWorld.y * vec2( 0.5, 0.3 ) );
  } ${TOUR_BRANCHE} else if ( style == ${st.fenetres} || style == ${st.immeuble} ) {
    bool immeuble = style == ${st.immeuble};
    // Immeuble : v en mètres (rez-de-chaussée de 4,2 m, étages de 3,2 m) ; ailleurs, en étages.
    vec3 don = vPmbTeinte.rgb;
    float graine = immeuble ? don.r : pmbHash( floor( vPmbWorld.xz / 37.0 ) );
    float etages = floor( don.g * 255.0 / 16.0 + 0.5 );
    // Façades d'enduit (tools/maps/immeubles.mjs, « ocre ») : même code, décalé d'un quart.
    bool riviera = immeuble && ${EST_RIVIERA};
    bool ocre = riviera || ( immeuble && abs( fract( don.b * 2.0 ) - 0.5 ) < 0.2 );
    bool balcons = immeuble && abs( abs( don.b - 0.5 ) - 0.28 ) < 0.012;
    // Sous le seuil, là où la rue descend : un soubassement nu.
    float y = immeuble ? ( q.y < 4.2 ? max( q.y, 0.0 ) / 4.2 : 1.0 + ( q.y - 4.2 ) / 3.2 ) : q.y + 1.0;
    float haut = immeuble ? ( q.y < 4.2 ? 4.2 : 3.2 ) : 1.0 / max( length( vec2( dFdx( q.y ), dFdy( q.y ) ) ) / max( length( vec2( dFdx( vPmbWorld.y ), dFdy( vPmbWorld.y ) ) ), 1e-5 ), 1e-3 );
    float etage = floor( y );
    float fy = ( y - etage ) * haut;
    float wy = max( length( vec2( dFdx( vPmbWorld.y ), dFdy( vPmbWorld.y ) ) ), 1e-3 );
    float travee = floor( q.x );
    // Une travée fait 2,9 m sur un immeuble ; mètres le long du mur ailleurs, à l'échelle du pixel.
    float large = 2.9;
    float x = ( fract( q.x ) - 0.5 ) * large;
    float wx = fw.x * large;
    h = immeuble ? q.y : y * 3.6;
    if ( immeuble ) {
      vec3 creme = mix( vec3( 0.62, 0.53, 0.39 ), vec3( 0.56, 0.52, 0.44 ), fract( graine * 7.3 ) );
      if ( ocre ) {
        // Ocre, saumon, jaune, terre rouge, abricot, crème.
        float p = fract( graine * 7.3 ) * 6.0;
        creme = p < 1.0 ? vec3( 0.58, 0.32, 0.12 ) : p < 2.0 ? vec3( 0.62, 0.3, 0.19 ) : p < 3.0 ? vec3( 0.66, 0.44, 0.18 ) : p < 4.0 ? vec3( 0.46, 0.18, 0.1 ) : p < 5.0 ? vec3( 0.66, 0.38, 0.2 ) : vec3( 0.64, 0.5, 0.35 );
      }
      ${ENDUITS}
      ${BALCONS}
      ${RIVIERA}
      t = creme * ( 0.82 + 0.3 * fract( graine * 3.7 ) );
      // Enduit lavé par la pluie, plus sombre au pied.
      if ( ocre ) t *= 0.78 + 0.34 * pmbNoise( vec2( ( vPmbWorld.x + vPmbWorld.z ) * 0.55, vPmbWorld.y * 0.09 ) );
    }
    t *= 0.88 + 0.2 * pmbNoise( vPmbWorld.xz * 0.3 + vPmbWorld.y * vec2( 0.4, 0.2 ) );
    vec3 enduit = t;
    bool rez = immeuble && etage < 1.0;
    bool boutique = rez && don.b > 0.4;
    // Fenêtre haute : 1,2 m sur 2,3 m ; au rez-de-chaussée, vitrine ou grande baie cintrée.
    float dl = boutique ? 1.24 : rez ? 0.8 : 0.58;
    float y0 = boutique ? 0.45 : rez ? 0.5 : 0.22 * haut / 3.2;
    float y1 = boutique ? 3.05 : rez ? 3.3 : 2.5 * haut / 3.2;
    float cintre = rez && !boutique ? 0.55 * ( x * x ) / ( dl * dl ) : 0.0;
    // Façades claires : l'arc ne creuse que le haut de la baie, dont le bas reste au seuil ; ailleurs, il décale tout.
    float pied = riviera ? y0 + cintre : y0;
    float baie = pmbBox( x, -dl, dl, wx ) * pmbBox( fy + cintre, pied, y1, wy );
    vec2 fond = vec2( x, fy ) - derive * 0.24;
    float verre = baie * pmbBox( fond.x, -dl, dl, wx ) * pmbBox( fond.y + cintre, pied, y1, wy );
    float detail = 1.0 - smoothstep( 0.25, 1.0, max( wx, wy ) );
    // Encadrement clair, bandeau d'étage, refends du rez-de-chaussée.
    float cadre = pmbBox( x, -dl - 0.2, dl + 0.2, wx ) * pmbBox( fy, y0 - 0.06, y1 + 0.24, wy ) * ( 1.0 - baie );
    t *= 1.0 + 0.2 * cadre * detail;
    if ( ocre ) {
      // Encadrement et corniche de travertin, fronton au premier étage, bossage au rez-de-chaussée.
      float fronton = ( etage == 1.0 ? 1.0 : 0.0 ) * pmbBox( x, -dl - 0.3, dl + 0.3, wx ) * pmbBox( fy, y1 + 0.24, y1 + 0.42, wy );
      t = mix( t, vec3( 0.56, 0.49, 0.38 ), max( cadre, fronton ) * ( rez ? 0.5 : 0.85 ) * ( 0.35 + 0.65 * detail ) );
      if ( rez ) t = mix( t, vec3( 0.42, 0.35, 0.26 ), 0.45 );
    }
    float bandeau = 1.0 - pmbBox( fy, 0.0, haut - 0.18, wy );
    t *= 1.0 + ( 0.24 * bandeau - 0.4 * pmbBox( fy, haut - 0.27, haut - 0.18, wy ) ) * detail;
    if ( !immeuble ) {
      // Palais : pilastres entre les travées, leur ombre portée, corniche épaisse à chaque étage.
      float bord = 0.5 * large - abs( x );
      float net = 0.35 + 0.65 * detail;
      t *= 1.0 + 0.22 * net * pmbBox( bord, -1.0, 0.3, wx );
      t *= 1.0 - 0.42 * net * pmbBox( bord, 0.3, 0.44, wx );
      t *= 1.0 - 0.3 * net * pmbBox( fy, haut - 0.62, haut - 0.42, wy );
      t *= 1.0 - 0.3 * net * pmbBox( abs( x ), dl + 0.2, dl + 0.3, wx ) * pmbBox( fy, y0, y1 + 0.24, wy );
    }
    if ( rez ) t *= 1.0 - 0.3 * ( 1.0 - pmbBox( fract( fy * 2.0 ), 0.08, 1.0, wy * 2.0 ) ) * detail * ( boutique ? 0.0 : 1.0 );
    // Volets repliés, blancs ou gris, sur un immeuble sur trois.
    if ( immeuble && !rez && !ocre && fract( graine * 5.1 ) < 0.34 ) {
      float volet = pmbBox( abs( x ), dl + 0.03, dl + 0.52, wx ) * pmbBox( fy, y0, y1, wy );
      t = mix( t, vec3( 0.55, 0.56, 0.54 ) * ( 0.8 + 0.2 * pmbBox( fract( fy * 9.0 ), 0.0, 0.6, wy * 9.0 ) ), volet * ( 0.4 + 0.6 * detail ) );
    }
    float tirage = pmbHash( vec2( travee + floor( graine * 97.0 ), etage + floor( graine * 41.0 ) * 3.0 ) );
    float vie = pmbHash( vec2( etage * 3.0 + 7.0, travee + floor( graine * 61.0 ) ) );
    bool ferme = false;
    if ( ocre && !boutique ) {
      // Persiennes de bois brun ou vert, fermées une fois sur trois ; porte cochère à deux vantaux au rez-de-chaussée.
      vec3 peint = fract( graine * 5.1 ) < 0.55 ? vec3( 0.085, 0.043, 0.022 ) : fract( graine * 5.1 ) < 0.85 ? vec3( 0.03, 0.075, 0.048 ) : vec3( 0.12, 0.13, 0.12 );
      ${RIVIERA_VOLETS}
      ferme = rez ? pmbHash( vec2( travee, graine * 53.0 ) ) > 0.55 : tirage < 0.36;
      float lame = 0.62 + 0.38 * pmbBox( fract( fy * 9.0 ), 0.0, 0.62, wy * 9.0 );
      if ( ferme ) {
        float fente = 1.0 - pmbBox( abs( x ), 0.02, 9.0, wx );
        t = mix( t, peint * mix( 0.8, lame, detail ) * ( 1.0 - 0.7 * fente * detail ), baie );
        baie = 0.0;
        verre = 0.0;
      } else if ( !rez ) t = mix( t, peint * mix( 0.8, lame, detail ), pmbBox( abs( x ), dl + 0.02, dl + 0.56, wx ) * pmbBox( fy, y0, y1, wy ) * ( 0.45 + 0.55 * detail ) );
    }
    float allume = boutique ? step( 0.3, pmbHash( vec2( floor( q.x / 3.0 ), graine * 89.0 ) ) ) : step( rez ? 0.8 : immeuble ? 0.62 : 0.7, tirage );
    vec3 chaud = mix( vec3( 1.0, 0.55, 0.22 ), vec3( 1.0, 0.78, 0.5 ), vie );
    if ( vie > 0.93 ) chaud = vec3( 0.5, 0.7, 1.0 );
    // Intérieur : plafond clair, rideaux sur les côtés, petits bois sombres devant.
    float piece = 0.45 + 0.75 * clamp( ( fond.y - y0 ) / ( y1 - y0 ), 0.0, 1.0 );
    piece *= mix( 1.0, 0.55, smoothstep( 0.25, 0.55, abs( fond.x ) / dl ) * step( 0.4, vie ) * ( boutique ? 0.0 : 1.0 ) );
    if ( boutique ) {
      // Vitrine garnie : au fond, des rayons aux objets plus ou moins clairs ; devant, des formes à contre-jour, hautes ou basses.
      vec2 rayon = vec2( ( fond.x + dl ) * 4.2, ( fond.y - y0 ) * 1.55 );
      float objet = pmbHash( floor( rayon ) + vec2( travee * 13.0, graine * 71.0 ) );
      float plein = pmbBox( fract( rayon.x ), 0.1, 0.9, wx * 4.2 ) * pmbBox( fract( rayon.y ), 0.1, 0.4 + 0.45 * objet, wy * 1.55 );
      float garni = mix( 1.0, 0.25 + 0.6 * objet, plein ) * ( 0.5 + 0.5 * pmbBox( fract( rayon.y ), 0.09, 9.0, wy * 1.55 ) );
      float place = ( x + dl ) / 0.62;
      float taille = 0.3 + 1.35 * pmbHash( vec2( floor( place ) + travee * 5.0, graine * 37.0 ) );
      float forme = length( vec2( ( fract( place ) - 0.5 ) * 0.62 / 0.17, ( fy - y0 - 0.45 * taille ) / ( 0.55 * taille ) ) );
      garni *= 1.0 - 0.8 * ( 1.0 - smoothstep( 0.92, 1.0 + 6.0 * wx, forme ) );
      piece *= mix( 0.62, garni, detail );
    }
    float bois = 1.0 - pmbBox( abs( fond.x ), 0.035, dl - 0.05, wx );
    if ( !boutique ) bois = max( bois, 1.0 - pmbBox( abs( fond.y - y0 - ( y1 - y0 ) * 0.72 ), 0.03, 9.0, wy ) );
    bois *= detail;
    vec3 vitre = vec3( 0.022, 0.026, 0.032 );
    if ( boutique ) {
      // Devanture peinte, sans aucun mot : coffre de bois, bandeau, vitrine.
      float d = fract( graine * 11.3 );
      vec3 peint = d < 0.3 ? vec3( 0.05, 0.1, 0.075 ) : d < 0.55 ? vec3( 0.12, 0.035, 0.035 ) : d < 0.8 ? vec3( 0.04, 0.05, 0.1 ) : vec3( 0.07, 0.06, 0.05 );
      float coffre = pmbBox( fy, 0.0, 3.75, wy ) * ( 1.0 - baie );
      t = mix( t, peint, coffre );
      lum += chaud * coffre * pmbBox( fy, 3.2, 3.6, wy ) * allume * 0.1;
    }
    t = mix( t, t * 0.34, baie );
    t = mix( t, vitre, verre );
    t = mix( t, immeuble ? vec3( 0.42, 0.4, 0.37 ) : vec3( 0.24, 0.22, 0.2 ), verre * bois * 0.8 );
    lum += chaud * ( allume * verre * piece * ( 1.0 - 0.85 * bois ) * ( boutique ? ( balcons || riviera ? 0.5 : 0.8 ) : 0.34 + 0.4 * vie ) );
    // L'embrasure prend la lumière de la pièce.
    lum += chaud * allume * ( baie - verre ) * 0.1;
    // Garde-corps : filant au premier et au dernier étage, sinon devant chaque fenêtre.
    if ( immeuble && !rez && ( !ocre || balcons || riviera ) ) {
      float filant = etage < 1.5 || ( etages > 3.0 && etage > etages - 0.5 && etage < etages + 0.5 ) ? 1.0 : pmbBox( x, -dl - 0.12, dl + 0.12, wx );
      float grille = pmbBox( fy, 0.0, 0.98, wy ) * filant;
      float barreau = 1.0 - pmbBox( fract( x * 7.0 ), 0.14, 0.86, wx * 7.0 );
      float volute = 1.0 - smoothstep( 0.03, 0.07, abs( length( vec2( fract( x * 1.72 ) - 0.5, ( fy - 0.45 ) * 1.4 ) ) - 0.3 ) );
      float fer = max( max( barreau, 1.0 - pmbBox( fy, 0.08, 0.9, wy ) ), volute * 0.8 ) * detail + 0.42 * ( 1.0 - detail );
      t = mix( t, vec3( 0.015 ), grille * fer );
      lum *= 1.0 - grille * fer;
    }
    ${RIVIERA_PIED}
    pmbGlass = verre * ( 1.0 - bois ) * detail;
    roughnessFactor = mix( roughnessFactor, 0.12, pmbGlass );
  } else if ( style == ${st.arcades} || style == ${st.lancettes} ) {
    // Arcades en plein cintre, ou hautes fenêtres en ogive : le fond est en retrait.
    bool ogive = style == ${st.lancettes};
    vec2 c = vec2( abs( fract( q.x ) - 0.5 ), fract( q.y ) );
    vec2 f2 = vec2( fract( q.x ) - 0.5, fract( q.y ) ) - derive * ( ogive ? 0.05 : 0.12 );
    float r = ogive ? 0.24 : 0.33;
    float pied = ogive ? 0.14 : 0.0;
    float nais = ogive ? 0.66 : 0.56;
    #define PMB_ARC( p ) ( ( p ).y < nais ? r - ( p ).x : ( ogive ? r * ( 1.0 - ( ( p ).y - nais ) / 0.27 ) - ( p ).x + 0.05 * ( ( p ).y - nais ) : r - length( vec2( ( p ).x, ( ( p ).y - nais ) * 0.92 ) ) ) )
    float w = max( fw.x, fw.y );
    float baie = clamp( PMB_ARC( c ) / w + 0.5, 0.0, 1.0 ) * step( pied, c.y );
    vec2 cf = vec2( abs( f2.x ), f2.y );
    float creux = baie * clamp( PMB_ARC( cf ) / w + 0.5, 0.0, 1.0 ) * step( pied, cf.y );
    float cadre = clamp( ( PMB_ARC( c ) + 0.07 ) / w + 0.5, 0.0, 1.0 ) * ( 1.0 - baie );
    t *= 1.0 + 0.24 * cadre;
    t *= 0.85 + 0.25 * pmbNoise( vPmbWorld.xz * 0.4 + vPmbWorld.y );
    t *= 1.0 - 0.3 * ( 1.0 - pmbBox( fract( q.y ), 0.0, 0.95, fw.y ) );
    h = q.y * 8.0;
    if ( ogive ) {
      // Vitrail éteint le jour, allumé du dedans la nuit : mosaïque bleue, rouge et ambre.
      vec2 m = vec2( f2.x * 14.0, f2.y * 26.0 );
      float g = pmbHash( floor( m ) + floor( q ) * 17.0 );
      vec3 v = g < 0.4 ? vec3( 0.1, 0.22, 0.75 ) : g < 0.68 ? vec3( 0.75, 0.1, 0.1 ) : g < 0.9 ? vec3( 0.95, 0.55, 0.16 ) : vec3( 0.2, 0.6, 0.35 );
      v = mix( v, vec3( 0.55, 0.36, 0.34 ), smoothstep( 0.15, 0.6, w * 14.0 ) );
      float plomb = ( 1.0 - pmbBox( fract( m.x ), 0.1, 0.9, w * 14.0 ) ) * 0.6;
      float meneau = 1.0 - pmbBox( abs( f2.x ), 0.018, 0.5, w );
      t = mix( t, vec3( 0.02 ), baie );
      lum += v * creux * ( 1.0 - plomb ) * ( 1.0 - meneau ) * 0.75;
    } else {
      // Mètres par travée et par étage, à l'échelle du pixel : les bois des vitres et les claveaux ont leur vraie taille.
      vec2 sol = vec2( dot( dFdx( vPmbWorld ).xz, vec2( -nW.z, nW.x ) ), dot( dFdy( vPmbWorld ).xz, vec2( -nW.z, nW.x ) ) );
      vec2 taille = vec2( length( sol ), length( vec2( dFdx( vPmbWorld.y ), dFdy( vPmbWorld.y ) ) ) ) / vec2( length( vec2( dFdx( q.x ), dFdy( q.x ) ) ), length( vec2( dFdx( q.y ), dFdy( q.y ) ) ) );
      vec2 g = f2 * taille;
      float detail = 1.0 - smoothstep( 0.12, 0.6, px );
      // Pilastres entre les baies, imposte, claveaux.
      float pilier = ( 0.5 - c.x ) * taille.x;
      t *= 1.0 + ( 0.2 * pmbBox( pilier, -1.0, 0.36, px ) - 0.36 * pmbBox( pilier, 0.36, 0.5, px ) ) * detail;
      float imposte = ( c.y - nais ) * taille.y;
      t *= 1.0 + ( 0.2 * pmbBox( imposte, -0.18, 0.12, px ) - 0.35 * pmbBox( imposte, -0.3, -0.18, px ) ) * ( 1.0 - baie ) * detail;
      float angle = atan( c.x * taille.x, max( imposte, 0.0 ) ) * 12.0 / 3.14159;
      t *= 1.0 - 0.28 * cadre * step( nais, c.y ) * ( 1.0 - pmbBox( fract( angle ), 0.06, 0.94, fwidth( angle ) ) ) * detail;
      // Verrière au fond de la baie : bois tous les 1,1 m, meneaux tous les 3,3 m, traverse à la naissance de l'arc.
      vec2 pas = vec2( 1.1, 1.5 );
      vec2 m = abs( fract( g / pas + vec2( 0.5, 0.0 ) ) - 0.5 ) * pas;
      float bois = max( 1.0 - pmbBox( m.x, 0.035, 9.0, px ), 1.0 - pmbBox( m.y, 0.03, 9.0, px ) );
      bois = max( bois, 1.0 - pmbBox( abs( fract( g.x / 3.3 + 0.5 ) - 0.5 ) * 3.3, 0.1, 9.0, px ) );
      bois = max( bois, pmbBox( abs( ( f2.y - nais ) * taille.y ), -1.0, 0.16, px ) );
      bois = mix( 0.16, bois, detail );
      float carreau = pmbHash( floor( g / pas + vec2( 0.5, 0.0 ) ) + floor( q ) * 31.0 );
      t = mix( t, t * 0.42, baie );
      t = mix( t, mix( vec3( 0.045, 0.056, 0.07 ) * ( 0.75 + 0.5 * carreau ), vec3( 0.2, 0.19, 0.17 ), bois ), creux );
      lum += vec3( 1.0, 0.6, 0.28 ) * creux * ( 1.0 - 0.8 * bois ) * ( 0.75 + 0.5 * carreau ) * ( 0.16 + 0.55 * exp( -2.2 * f2.y ) ) * ( 0.4 + eclat );
      pmbGlass = creux * ( 1.0 - bois ) * detail;
      roughnessFactor = mix( roughnessFactor, 0.12, pmbGlass );
    }
  } else if ( style == ${st.colonnade} ) {
    // Colonnes engagées : fût arrondi, fond sombre baigné d'en bas, entablement.
    float x = abs( fract( q.x ) - 0.5 ) * 2.0;
    float fy = fract( q.y );
    float ent = 1.0 - pmbBox( fy, 0.05, 0.86, fw.y );
    float fut = 1.0 - smoothstep( 0.4 - fw.x * 2.0, 0.4 + fw.x * 2.0, x );
    float rond = sqrt( max( 0.0, 1.0 - x * x / 0.17 ) );
    float cannele = 1.0 - 0.2 * ( 1.0 - loin ) * step( 0.5, fract( x * 9.0 ) );
    vec3 fond = t * 0.24;
    t = mix( fond, t * ( 0.55 + 0.5 * rond ) * cannele, max( fut, ent ) );
    t *= 1.0 - 0.34 * ( 1.0 - pmbBox( fy, 0.05, 0.84, fw.y ) ) * ( 1.0 - ent ) - 0.25 * ( 1.0 - pmbBox( fy, 0.0, 0.93, fw.y ) );
    h = fy * 9.0;
    lum += vec3( 1.0, 0.56, 0.24 ) * ( 1.0 - max( fut, ent ) ) * exp( -2.2 * fy ) * 0.42 * eclat;
  } else if ( style == ${st.arche} ) {
    // Arche ouverte d'une ruine antique : embrasure profonde, galerie éclairée du dedans, demi-colonnes et entablement.
    vec2 c = vec2( abs( fract( q.x ) - 0.5 ), fract( q.y ) );
    vec2 f2 = vec2( fract( q.x ) - 0.5, fract( q.y ) ) - derive * vec2( 0.2, 0.12 );
    float w = max( fw.x, fw.y );
    #define PMB_CINTRE( p ) ( ( p ).y < 0.5 ? 0.31 - ( p ).x : 0.31 - length( vec2( ( p ).x, ( ( p ).y - 0.5 ) * 1.25 ) ) )
    float baie = clamp( PMB_CINTRE( c ) / w + 0.5, 0.0, 1.0 ) * step( 0.03, c.y );
    vec2 cf = vec2( abs( f2.x ), f2.y );
    float creux = baie * clamp( PMB_CINTRE( cf ) / w + 0.5, 0.0, 1.0 );
    float detail = 1.0 - smoothstep( 0.12, 0.6, px );
    t *= 0.74 + 0.42 * pmbNoise( vPmbWorld.xz * 0.45 + vPmbWorld.y * 0.6 );
    t *= 1.0 - 0.3 * detail * ( 1.0 - pmbBox( fract( vPmbWorld.y * 1.1 ), 0.05, 0.95, fwidth( vPmbWorld.y ) * 1.1 ) );
    float fut = smoothstep( 0.415, 0.43, c.x ) * step( c.y, 0.86 );
    t *= 1.0 + fut * ( 0.35 - 0.9 * ( c.x - 0.43 ) * 7.0 * 0.4 );
    t *= 1.0 - 0.45 * smoothstep( 0.395, 0.415, c.x ) * ( 1.0 - fut ) * step( c.y, 0.86 );
    t *= 1.0 - 0.4 * pmbBox( c.y, 0.84, 0.87, fw.y ) + 0.22 * pmbBox( c.y, 0.87, 0.97, fw.y );
    h = q.y * 6.0;
    vec3 braise = mix( vec3( 1.0, 0.24, 0.03 ), vec3( 1.0, 0.44, 0.1 ), exp( -3.0 * f2.y ) );
    float vif = 0.7 + 0.6 * pmbHash( floor( q ) + 3.0 );
    lum += braise * ( baie - creux ) * ( 0.1 + 0.34 * exp( -1.6 * c.y ) ) * vif * ( 0.4 + eclat );
    lum += braise * creux * ( 0.07 + 0.95 * exp( -3.0 * max( f2.y, 0.0 ) ) ) * vif * ( 0.4 + eclat );
    t = mix( t, t * 0.16, baie );
    t = mix( t, vec3( 0.05, 0.036, 0.026 ), creux );
  } else if ( style == ${st.tuile} ) {
    // Tuiles canal : rangs de demi-ronds de 24 cm, teintes brassées, mousse et ombre d'un rang sur l'autre.
    float net = 1.0 - smoothstep( 0.05, 0.22, px );
    float rond = abs( fract( q.x / 0.24 ) - 0.5 ) * 2.0;
    t *= mix( 0.8, 1.12 - 0.62 * rond * rond, net );
    t *= mix( 1.0, 0.72 + 0.5 * pmbHash( floor( vec2( q.x / 0.24, q.y / 0.38 ) ) ), net );
    t *= 1.0 - 0.3 * net * ( 1.0 - pmbBox( fract( q.y / 0.38 ), 0.12, 1.0, fw.y / 0.38 ) );
    t *= 0.7 + 0.5 * pmbNoise( vPmbWorld.xz * 0.5 );
    roughnessFactor = 0.85;
    eclat *= 0.4;
  } else if ( style == ${st.rosace} || style == ${st.horloge} ) {
    float r = length( q );
    float a = atan( q.y, q.x );
    float w = max( fw.x, fw.y );
    if ( style == ${st.rosace} ) {
      float rayon = abs( fract( a * 12.0 / 6.28318 ) - 0.5 ) * 2.0;
      float reseau = max( 1.0 - smoothstep( 0.1, 0.1 + 12.0 * w, rayon * r ), 1.0 - pmbBox( abs( r - 0.34 ), 0.03, 9.0, w ) );
      reseau = max( reseau, 1.0 - pmbBox( abs( r - 0.68 ), 0.025, 9.0, w ) );
      float bord = 1.0 - pmbBox( r, -1.0, 0.92, w );
      float g = pmbHash( vec2( floor( a * 12.0 / 6.28318 ) + 20.0, floor( r * 6.0 ) ) );
      vec3 v = g < 0.45 ? vec3( 0.16, 0.28, 0.95 ) : g < 0.75 ? vec3( 0.95, 0.16, 0.16 ) : vec3( 1.0, 0.6, 0.2 );
      float plein = max( reseau, bord );
      t = mix( vec3( 0.03 ), t, plein );
      lum += v * ( 1.0 - plein ) * 1.1;
    } else {
      // Cadran : heures, minutes, aiguilles ; de l'or autour.
      float bord = 1.0 - pmbBox( r, -1.0, 0.86, w );
      float h12 = abs( fract( a * 12.0 / 6.28318 + 0.5 ) - 0.5 ) * r;
      float heures = pmbBox( r, 0.62, 0.8, w ) * ( 1.0 - smoothstep( 0.05, 0.05 + 4.0 * w, h12 ) );
      vec2 d1 = vec2( 0.56, 0.83 );
      vec2 d2 = vec2( -0.94, 0.34 );
      float aig = max( ( 1.0 - smoothstep( 0.035, 0.035 + 2.0 * w, abs( q.x * d1.y - q.y * d1.x ) ) ) * step( 0.0, dot( q, d1 ) ) * step( r, 0.45 ),
        ( 1.0 - smoothstep( 0.025, 0.025 + 2.0 * w, abs( q.x * d2.y - q.y * d2.x ) ) ) * step( 0.0, dot( q, d2 ) ) * step( r, 0.68 ) );
      float noir = max( heures, aig ) * ( 1.0 - bord );
      lum += t * ( 1.0 - bord ) * ( 1.0 - noir ) * 1.25;
      t = mix( mix( vec3( 0.8, 0.77, 0.68 ), vec3( 0.03 ), noir ), vec3( 0.5, 0.33, 0.1 ), bord );
    }
    h = 6.0;
  } else if ( style == ${st.verriere} ) {
    // Verrière : fers et vitres, lumière du dedans.
    vec2 f = fract( q );
    float fer = 1.0 - pmbBox( f.x, 0.06, 0.94, fw.x ) * pmbBox( fract( q.y * 3.0 ), 0.05, 0.95, fw.y * 3.0 );
    float maitre = 1.0 - pmbBox( fract( q.x * 0.25 ), 0.04, 0.96, fw.x * 0.25 );
    fer = max( fer * 0.8, maitre );
    float g = pmbHash( floor( vec2( q.x, q.y * 3.0 ) ) );
    vec3 lueur = t * ( 0.32 + 0.3 * g ) + vec3( 0.02, 0.03, 0.05 );
    lum += lueur * ( 1.0 - fer * 0.85 ) * ( 0.35 + 0.65 * eclat );
    pmbGlass = ( 1.0 - fer ) * 0.8;
    roughnessFactor = mix( 0.5, 0.12, pmbGlass );
    t = mix( vec3( 0.06, 0.08, 0.09 ), vec3( 0.16, 0.2, 0.18 ), fer );
    eclat *= 0.35;
  } else if ( style == ${st.zinc} || style == ${st.comble} ) {
    if ( style == ${st.zinc} ) {
      // Zinc : joints debout tous les 60 cm, feuilles inégales.
      float j = 1.0 - pmbBox( fract( q.x / 0.62 ), 0.05, 0.95, fw.x / 0.62 );
      t *= 1.0 - 0.3 * j * ( 1.0 - smoothstep( 0.06, 0.3, px ) );
      t *= 0.86 + 0.26 * pmbHash( floor( vec2( q.x / 0.62, q.y / 2.2 ) ) );
      roughnessFactor = 0.55;
    } else {
      // Brisis d'ardoise et lucarnes : jouée claire, fronton rond, vitre.
      float x = ( fract( q.x ) - 0.5 ) * 2.9;
      float y = q.y * 3.2;
      float wx = fw.x * 2.9;
      float wy = fw.y * 3.2;
      float rang = 1.0 - pmbBox( fract( y * 3.4 ), 0.12, 1.0, wy * 3.4 );
      t *= ( 1.0 - 0.3 * rang * ( 1.0 - loin ) ) * ( 0.85 + 0.25 * pmbHash( floor( vec2( x * 4.0 + floor( y * 3.4 ) * 0.5, y * 3.4 ) ) + floor( q.x ) * 11.0 ) );
      float luc = pmbBox( x, -0.78, 0.78, wx ) * pmbBox( y + 0.42 * x * x, 0.25, 2.62, wy );
      float vit = pmbBox( x, -0.48, 0.48, wx ) * pmbBox( y + 0.5 * x * x, 0.5, 2.2, wy );
      float bois = 1.0 - pmbBox( abs( x ), 0.035, 0.44, wx );
      float g = pmbHash( floor( vec2( q.x, 3.0 ) ) + floor( vPmbWorld.xz / 23.0 ) * 5.0 );
      t = mix( t, vec3( 0.46, 0.44, 0.4 ), luc );
      t = mix( t, vec3( 0.03 ), vit * ( 1.0 - bois * 0.7 ) );
      lum += mix( vec3( 1.0, 0.6, 0.28 ), vec3( 1.0, 0.8, 0.55 ), g ) * vit * ( 1.0 - bois * 0.8 ) * step( 0.7, g ) * 0.55;
      pmbGlass = vit * ( 1.0 - bois ) * ( 1.0 - loin );
      roughnessFactor = 0.6;
    }
    eclat *= 0.5;
  } else if ( style == ${st.or} ) {
    float cote = 0.5 + 0.5 * cos( q.x * 6.28318 );
    t *= 0.62 + 0.5 * cote;
    roughnessFactor = 0.32;
    lum += vec3( 1.0, 0.62, 0.18 ) * ( 0.16 + 0.34 * cote ) * ( 0.4 + eclat );
    eclat = 0.0;
  } else if ( style == ${st.lueur} ) {
    // Tube ou surface qui éclaire.
    lum += t * 2.6;
    t = mix( vec3( 0.6 ), t, 0.6 );
    eclat = 0.0;
  } else if ( style == ${st.pave} ) {
    vec2 b = vec2( q.x * 4.0 + 0.5 * mod( floor( q.y * 5.0 ), 2.0 ), q.y * 5.0 );
    float net = 1.0 - smoothstep( 0.02, 0.1, px );
    float joint = 1.0 - pmbBox( fract( b.x ), 0.07, 0.93, fw.x * 4.0 ) * pmbBox( fract( b.y ), 0.09, 0.91, fw.y * 5.0 );
    t *= ( 1.0 - 0.4 * joint * net ) * mix( 1.0, 0.8 + 0.4 * pmbHash( floor( b ) ), net );
    t *= 0.78 + 0.4 * pmbNoise( vPmbWorld.xz * 0.35 );
  } else if ( style == ${st.rempart} ) {
    // Brique grise d'un rempart : rangs de 12 cm, joints clairs, coulures et lichen.
    float rang = floor( q.y / 0.12 );
    vec2 b = vec2( q.x / 0.4 + 0.5 * mod( rang, 2.0 ), q.y / 0.12 );
    float net = 1.0 - smoothstep( 0.012, 0.075, px );
    float joint = 1.0 - pmbBox( fract( b.x ), 0.04, 0.96, fw.x / 0.4 ) * pmbBox( fract( b.y ), 0.1, 0.9, fw.y / 0.12 );
    t *= mix( 1.0, 0.76 + 0.46 * pmbHash( floor( b ) ), net );
    t = mix( t, t * 1.32 + 0.02, joint * net * 0.8 );
    float usure = pmbNoise( vPmbWorld.xz * 0.33 + vPmbWorld.y * vec2( 0.5, 0.3 ) );
    t *= 0.7 + 0.5 * usure;
    t = mix( t, t * vec3( 0.86, 0.98, 0.7 ), smoothstep( 0.6, 0.8, pmbNoise( vPmbWorld.xz * 0.9 + vPmbWorld.y ) ) );
  } else if ( style == ${st.guet} ) {
    // Tour de guet : brique, deux étages de fenêtres en plein cintre, la lueur des lampes au fond la nuit.
    vec2 sol = vec2( dot( dFdx( vPmbWorld ).xz, vec2( -nW.z, nW.x ) ), dot( dFdy( vPmbWorld ).xz, vec2( -nW.z, nW.x ) ) );
    vec2 taille = vec2( length( sol ), length( vec2( dFdx( vPmbWorld.y ), dFdy( vPmbWorld.y ) ) ) ) / max( vec2( length( vec2( dFdx( q.x ), dFdy( q.x ) ) ), length( vec2( dFdx( q.y ), dFdy( q.y ) ) ) ), vec2( 1e-5 ) );
    vec2 m = q * taille;
    float rang = floor( m.y / 0.12 );
    float net = 1.0 - smoothstep( 0.012, 0.075, px );
    float joint = 1.0 - pmbBox( fract( m.x / 0.4 + 0.5 * mod( rang, 2.0 ) ), 0.04, 0.96, px / 0.4 ) * pmbBox( fract( m.y / 0.12 ), 0.1, 0.9, px / 0.12 );
    t = mix( t, t * 1.3 + 0.02, joint * net * 0.8 );
    t *= 0.72 + 0.46 * pmbNoise( vPmbWorld.xz * 0.33 + vPmbWorld.y * vec2( 0.5, 0.3 ) );
    vec2 c = ( vec2( fract( q.x ) - 0.5, fract( q.y ) - 0.5 ) ) * taille;
    #define PMB_OEIL( p ) ( ( p ).y < 0.35 ? 0.52 - abs( ( p ).x ) : 0.52 - length( vec2( ( p ).x, ( p ).y - 0.35 ) ) )
    float baie = clamp( PMB_OEIL( c ) / px + 0.5, 0.0, 1.0 ) * smoothstep( -0.95 - px, -0.95 + px, c.y );
    vec2 fo = c - derive * 0.42;
    float creux = baie * clamp( PMB_OEIL( fo ) / px + 0.5, 0.0, 1.0 ) * smoothstep( -0.95 - px, -0.95 + px, fo.y );
    float arc = clamp( ( PMB_OEIL( c ) + 0.2 ) / px + 0.5, 0.0, 1.0 ) * ( 1.0 - baie ) * step( -1.05, c.y );
    t *= 1.0 + 0.3 * arc;
    t = mix( t, t * 0.55, baie );
    t = mix( t, vec3( 0.02, 0.016, 0.012 ), creux );
    float veille = 0.45 + 0.55 * pmbHash( floor( q ) + floor( vPmbWorld.xz / 41.0 ) * 7.0 );
    lum += vec3( 1.0, 0.42, 0.12 ) * ( creux * ( 0.3 + 0.5 * smoothstep( 0.9, -0.9, fo.y ) ) + ( baie - creux ) * 0.34 ) * veille;
    h = q.y * taille.y;
  } ${DECO_BRANCHES} else if ( style == ${st.asphalte} ) {
    // La teinte de la chaussée du parcours (ROLE_LOOKS, moments.ts) ; u depuis l'axe : une file tous les 3,3 m.
    t = mix( vec3( 0.06, 0.062, 0.07 ), vec3( 0.105, 0.107, 0.119 ), pmbJour );
    t *= ( 0.8 + 0.4 * pmbNoise( vPmbWorld.xz * 1.3 ) ) * ( 0.86 + 0.28 * mix( pmbNoise( vPmbWorld.xz * 23.0 ), 0.5, loin ) );
    float file = abs( fract( q.x / 3.3 + 0.5 ) - 0.5 ) * 3.3;
    float axe = step( abs( q.x ), 1.0 );
    float trait = pmbBox( file, -1.0, 0.07, fw.x ) * max( axe, pmbBox( fract( q.y / 9.0 ), 0.0, 0.36, fw.y / 9.0 ) );
    t = mix( t, vec3( 0.5, 0.49, 0.46 ), trait * 0.85 );
  } ${BRIQUE_BRANCHES} ${MARBRE_BRANCHE} ${TOURS_BRANCHES} ${RIVIERA_BRANCHES} else {
    #ifdef PMB_AJOURE
    // Fer à claire-voie : membrures, croisillons, et leur moyenne quand la maille devient plus
    // fine qu'un pixel. L'opacité suit la part de métal.
    vec2 f = fract( q );
    vec2 d = min( f, 1.0 - f );
    vec2 e = fw * 0.75;
    bool tour = style == ${st.dentelle};
    float l = tour ? 0.045 : 0.09;
    float m = max( 1.0 - smoothstep( l - e.x, l + e.x, d.x ), 1.0 - smoothstep( l * 0.8 - e.y, l * 0.8 + e.y, d.y ) );
    // Croisillons : les deux diagonales, et des plus fines au quart de la maille.
    float w = fw.x + fw.y;
    float c1 = min( abs( f.x - f.y ), abs( f.x + f.y - 1.0 ) );
    m = max( m, 1.0 - smoothstep( l * 0.7 - w * 0.5, l * 0.7 + w * 0.5, c1 ) );
    if ( tour ) {
      vec2 g = fract( q * vec2( 4.0, 4.0 ) );
      float c2 = min( abs( g.x - g.y ), abs( g.x + g.y - 1.0 ) );
      m = max( m, 0.8 * ( 1.0 - smoothstep( 0.09 - w * 2.0, 0.09 + w * 2.0, c2 ) ) );
    }
    float fin = smoothstep( 0.16, 0.6, max( fw.x, fw.y ) );
    float part = mix( m, tour ? 0.56 : 0.5, fin );
    diffuseColor.a = part;
    if ( part < 0.02 ) discard;
    if ( tour ) {
      // Tour de fer : lumière chaude du bas vers le haut, de l'ambre au rose, sans scintillement.
      float H = vPmbTeinte.r;
      t = vec3( 0.075, 0.055, 0.042 );
      vec3 bas = vec3( 1.0, 0.44, 0.1 );
      vec3 hautT = vec3( 1.0, 0.14, 0.42 );
      lum += mix( bas, hautT, smoothstep( 0.12, 0.95, H ) ) * ( 0.62 + 0.5 * m ) * ( 0.82 + 0.3 * pmbNoise( q * 2.1 ) );
      eclat = 0.0;
    }
    #endif
  }
  // Projecteurs : une façade éclairée d'en bas, plus vive sur les faces tournées vers eux.
  float face = 0.7 + 0.3 * dot( nW, vec3( 0.52, 0.0, -0.85 ) );
  float pied = mix( 0.34, 1.0, exp( -max( h, 0.0 ) / 13.0 ) );
  vec3 feu = mix( vec3( 1.0, 0.58, 0.26 ), vec3( 1.0, 0.72, 0.46 ), pied );
  lum += t * feu * eclat * face * mix( 0.3, 1.0, mur ) * pied * 2.1;
  // Lampadaires au loin : le pied des murs reste chaud au-delà des seize lampes calculées.
  if ( style == ${st.immeuble} || style == ${st.pierre} ) lum += t * vec3( 1.0, 0.6, 0.3 ) * mur * 0.2 * exp( -max( h, 0.0 ) / 5.0 );
  diffuseColor.rgb = t * mix( 0.42, 1.0, pmbJour ) * ombre;
  // La neige tient sur les créneaux, les terrasses et les toits de tuiles.
  if ( style >= ${st.rempart} && style <= ${st.arche} ) {
    // Bourrelet de neige en haut des merlons (lumière 1, v de 1 à 1,8 : crete.mjs).
    float bourrelet = style == ${st.rempart} && code >> 5 == 1 ? pmbSnowL * smoothstep( 1.56, 1.6, q.y + 0.12 * ( grain - 0.5 ) ) : 0.0;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.72, 0.75, 0.8 ), max( pmbSnowCover, bourrelet ) );
  }
  pmbFacadeEmit = lum;
}
#endif
`;
