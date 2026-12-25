// Port de commerce (route.json, « modeles.bord »: « port ») : dessin de ce que pose tools/maps/port.mjs. Le sol, d'un seul
// béton de la chaussée aux terre-pleins (dalles, joints, reprises, gomme des virages) ; conteneurs, grues, hangars, cuves,
// navire et ville au large, des styles de plus du rôle « neon » (rangs de DOCKS dans port.mjs). Rien de téléchargé, aucun
// mot, aucun logo.

import type { MapRoute } from '../../data/mapTypes.ts';

/** Définitions du sol : virages du tracé (début, fin, côté de la corde), où la gomme se dépose. */
export function definesPort(piste: MapRoute['piste']): Record<string, string> {
  const v = piste?.virages ?? [];
  const liste = (v.length ? v : [[-1, -1, 1]]).map(([de = 0, a = 0, cote = 1]) => `vec3(${de.toFixed(1)},${a.toFixed(1)},${cote.toFixed(1)})`);
  return { PMB_DOCKS_SOL: '', PMB_DOCKS_N: String(liste.length), PMB_DOCKS_VIRAGES: liste.join(',') };
}

export const PORT_VERTEX_HEAD = /* glsl */ `
#if defined( PMB_DOCKS_SOL ) && defined( PMB_ROAD )
varying vec2 vPmbVirage;
const vec3 PMB_VIRAGES[ PMB_DOCKS_N ] = vec3[ PMB_DOCKS_N ]( PMB_DOCKS_VIRAGES );
#endif
`;

/** Gomme : force, et milieu de la trajectoire en demi-chaussées (large à l'entrée, à la corde, large à la sortie). */
export const PORT_VERTEX = /* glsl */ `
#if defined( PMB_DOCKS_SOL ) && defined( PMB_ROAD )
  {
    vec2 somme = vec2( 0.0 );
    for ( int i = 0; i < PMB_DOCKS_N; i ++ ) {
      float t = ( pmbRoad.x - PMB_VIRAGES[ i ].x + 30.0 ) / ( PMB_VIRAGES[ i ].y - PMB_VIRAGES[ i ].x + 74.0 );
      float f = smoothstep( 0.0, 0.14, t ) * ( 1.0 - smoothstep( 0.78, 1.0, t ) );
      somme += f * vec2( 1.0, PMB_VIRAGES[ i ].z * ( 1.3 * sin( 3.1416 * clamp( t * 1.12, 0.0, 1.0 ) ) - 0.62 ) );
    }
    vPmbVirage = vec2( min( somme.x, 1.0 ), somme.y / max( somme.x, 1e-3 ) );
  }
#endif
`;

export const PORT_FRAGMENT_HEAD = /* glsl */ `
#if defined( PMB_DOCKS_SOL ) && defined( PMB_ROAD )
varying vec2 vPmbVirage;
#endif
#ifdef PMB_DOCKS
// Relief des tôles (repère du monde), ajouté à la normale après la matière.
vec3 pmbTole = vec3( 0.0 );
// Ce que les projecteurs du port renvoient sur les volumes, par grandes flaques de sodium et de blanc froid.
vec3 pmbPort0( vec3 w ) {
  float n = pmbNoise( w.xz * 0.021 + 3.0 );
  float m = pmbNoise( w.xz * 0.033 + 11.0 );
  return mix( vec3( 1.0, 0.6, 0.3 ), vec3( 0.72, 0.86, 1.0 ), smoothstep( 0.4, 0.6, m ) ) * ( 0.05 + 0.24 * smoothstep( 0.34, 0.72, n ) ) * ( 0.45 + 0.55 * exp( -max( w.y - 3.0, 0.0 ) * 0.07 ) );
}
#endif
`;

export const PORT_NORMAL = /* glsl */ `
#ifdef PMB_DOCKS
normal = normalize( normal + ( viewMatrix * vec4( pmbTole, 0.0 ) ).xyz );
#endif
`;

/** Tout le sol du port (sol.ts : q, px, reliefNear en place), à la place de l'enrobé, du bas-côté et de l'herbe. */
export const PORT_SOL = /* glsl */ `
  {
    vec4 g = pmbSolTex( pmbSolEnrobe, q, pmbSolTuiles.x );
    // La nuit, le béton reste humide même sans pluie : il renvoie les projecteurs.
    pmbWetL = max( pmbWetL, 0.42 * ( 1.0 - pmbJour ) );
    // Dalles de 7,5 m sur 5 m, dans le sens de la route ou du terre-plein.
    #ifdef PMB_ROAD
    vec2 p = vPmbRoad.yx;
    #else
    vec2 p = vec2( 0.894 * q.x + 0.448 * q.y, -0.448 * q.x + 0.894 * q.y );
    #endif
    vec2 pp = max( fwidth( p ), vec2( 0.008 ) );
    vec2 taille = vec2( 5.0, 7.5 );
    vec2 id = floor( p / taille );
    vec2 f = p - id * taille;
    float h = pmbHash( id + 3.0 );
    float h2 = fract( h * 17.31 );
    float w = max( px, 0.012 );
    float net = 1.0 - smoothstep( 0.25, 1.4, px );
    vec3 beton = mix( vec3( 0.245, 0.24, 0.225 ), vec3( 0.35, 0.342, 0.32 ), mix( 0.5, h, net ) );
    beton *= ( 0.5 + 1.0 * g.b ) * ( 0.74 + 0.52 * pmbNoise( q * 0.11 + 1.7 ) );
    // Reprises : un carré d'enrobé noir dans une dalle sur sept, une dalle neuve plus claire sur dix.
    vec2 c0 = taille * ( 0.12 + 0.3 * vec2( h2, fract( h * 5.7 ) ) );
    vec2 c1 = c0 + taille * ( 0.25 + 0.3 * vec2( fract( h * 9.1 ), fract( h * 29.0 ) ) );
    float reprise = step( 0.9, h ) * pmbBox( f.x, c0.x, c1.x, w ) * pmbBox( f.y, c0.y, c1.y, w );
    beton = mix( beton, vec3( 0.11, 0.112, 0.118 ) * ( 0.4 + 1.2 * g.b ), reprise );
    beton *= 1.0 + 0.26 * step( h, 0.1 );
    // Fissures qui serpentent, bouchées au bitume.
    float veine = abs( pmbNoise( p * 0.42 + 0.35 * pmbNoise( p * 2.3 ) + 5.0 ) - 0.5 );
    float fissure = ( 1.0 - smoothstep( 0.0, 0.006 + 0.42 * w, veine ) ) * smoothstep( 0.62, 0.74, pmbNoise( q * 0.09 + 21.0 ) ) * ( 1.0 - smoothstep( 0.03, 0.2, px ) );
    // Joints : trait noir de 5 cm, arêtes épaufrées.
    vec2 b = min( f, taille - f );
    float bord = min( b.x, b.y ) - 0.03 * pmbNoise( q * 3.1 );
    vec2 traits = ( 1.0 - smoothstep( vec2( 0.015 ), 0.025 + pp, b ) ) * min( vec2( 1.0 ), 0.05 / pp );
    float joint = max( traits.x, traits.y );
    float sale = 1.0 - smoothstep( 0.0, 0.55, bord );
    beton *= 1.0 - 0.6 * joint - 0.16 * sale * net - 0.38 * fissure;
    // Huile et rouille.
    float huile = smoothstep( 0.68, 0.84, pmbNoise( q * 0.37 + 9.0 ) * 0.75 + 0.25 * g.b );
    beton *= 1.0 - 0.4 * huile;
    beton = mix( beton, beton * vec3( 1.12, 0.84, 0.62 ), 0.6 * smoothstep( 0.62, 0.8, pmbNoise( q * 0.071 + 31.0 ) ) );
    // Gomme : ronds de dérapage sur les terre-pleins, un tous les cinquante mètres environ.
    vec2 cd = floor( q / 48.0 );
    float hd = pmbHash( cd + 41.0 );
    vec2 e = q - ( cd + 0.35 + 0.3 * vec2( hd, fract( hd * 13.7 ) ) ) * 48.0;
    float r = length( e );
    float rayon = 4.2 + 3.0 * fract( hd * 7.9 );
    float tours = pmbNoise( vec2( atan( e.y, e.x ) * 2.2, r * 5.0 + hd * 50.0 ) );
    float gomme = step( 0.52, hd ) * exp( -2.6 * ( r - rayon ) * ( r - rayon ) ) * smoothstep( 0.3, 0.62, tours ) * 0.8;
    #ifdef PMB_ROAD
    {
      float lat = vPmbRoad.y;
      float hw = max( abs( vPmbRoad.w ), 1.5 );
      float s = vPmbRoad.x;
      float k = lat - vPmbVirage.y * hw;
      float latPx = max( fwidth( lat ), 0.01 );
      float fin = 1.0 - smoothstep( 0.12, 0.6, latPx );
      float stries = mix( 0.55, smoothstep( 0.32, 0.68, 0.62 * pmbNoise( vec2( k * 2.7, s * 0.038 ) ) + 0.38 * pmbNoise( vec2( k * 9.5, s * 0.07 + 4.0 ) ) ), fin );
      gomme = max( gomme * 0.6, vPmbVirage.x * exp( -k * k * 0.11 ) * ( 0.14 + 0.86 * stries ) );
      // En ligne droite, deux bandes de roulement à peine plus sombres.
      float roue = abs( abs( lat ) - hw * 0.42 ) - 0.8;
      gomme = max( gomme, 0.3 * exp( -3.0 * roue * roue ) * ( 0.5 + 0.5 * pmbNoise( vec2( s * 0.05, lat * 2.0 ) ) ) );
    }
    #else
    {
      // Cases peintes des terre-pleins : blanc usé, par pans de soixante mètres.
      vec2 pan = floor( p / vec2( 31.2, 62.0 ) );
      vec2 m = p - pan * vec2( 31.2, 62.0 );
      float trait = max( 1.0 - pmbBox( mod( m.x, 2.6 ), 0.12, 2.48, w ), 1.0 - pmbBox( mod( m.y, 12.4 ), 0.12, 12.28, w ) ) * min( 1.0, 0.24 / w );
      trait *= step( 0.45, pmbHash( pan + 17.0 ) ) * pmbBox( m.x, 1.0, 27.0, w ) * pmbBox( m.y, 1.0, 50.8, w );
      beton = mix( beton, vec3( 0.52, 0.5, 0.42 ), 0.55 * trait * smoothstep( 0.35, 0.62, pmbNoise( q * 0.8 ) * 0.6 + g.b * 0.4 ) );
    }
    #endif
    gomme = clamp( gomme, 0.0, 1.0 );
    beton = mix( beton, vec3( 0.022, 0.022, 0.024 ), 0.86 * gomme );
    // La nuit, le béton clair prendrait toute la lumière des lampes : il s'accorde au reste du décor.
    diffuseColor.rgb = beton * mix( 0.36, 1.0, pmbJour );
    roughnessFactor = clamp( mix( 0.66 + 0.26 * ( 1.0 - g.b ), 0.46, max( gomme * 0.8, max( huile * 0.7, reprise * 0.5 ) ) ), 0.1, 1.0 );
    vec2 n = ( g.xy - 0.5 ) * 2.0;
    pmbSolN = vec3( n.x, 0.0, n.y ) * 0.2 * reliefNear;
    pmbSolGrain = g.b;
    // L'eau dort dans les joints et sur les dalles affaissées.
    pmbSolLow = clamp( 0.32 + 0.5 * h2 * net + 0.6 * joint + 0.3 * huile, 0.0, 1.0 );
  }
`;

/** Styles 6 à 13 du rôle « neon » (villeNeon.ts : code, style, variante, c, q en place). */
export const PORT_STYLES = /* glsl */ `
#ifdef PMB_DOCKS
  else if ( style == 6 ) {
    // Conteneur : 0 et 1, long côté (quarante, vingt pieds) ; 2, portes ; 3, fond ; 4, toit.
    float px = max( fwidth( q.x ), 0.001 );
    float py = max( fwidth( q.y ), 0.001 );
    float L = variante == 0 ? 12.4 : ( variante == 1 ? 6.2 : ( variante == 4 ? 12.4 : 2.6 ) );
    float g = fract( dot( vPmbNeon.rgb, vec3( 91.7, 47.3, 73.1 ) ) );
    vec3 nW = normalize( vPmbNormal );
    vec3 T = variante == 4 ? vec3( nW.y, 0.0, 0.0 ) : normalize( vec3( nW.z, 0.0, -nW.x ) + 1e-4 );
    float bas = min( q.x, L - q.x );
    float vide = 1.0 - smoothstep( 0.05, 0.05 + px, bas );
    if ( variante == 4 ) vide = max( vide, 1.0 - smoothstep( 0.05, 0.05 + py, min( q.y, 2.6 - q.y ) ) );
    float cadre = variante == 4 ? 0.0 : max( 1.0 - pmbBox( q.x, 0.2, L - 0.2, px ), 1.0 - pmbBox( q.y, 0.17, 2.42, py ) );
    // Usure : pâle au soleil, coulures de rouille sous les longerons et aux angles.
    float passe = pmbNoise( vec2( q.x * 0.35 + g * 90.0, q.y * 0.6 ) );
    vec3 col = c * ( 0.78 + 0.44 * passe );
    float coule = pmbNoise( vec2( q.x * 4.3 + g * 170.0, q.y * 0.45 + g * 9.0 ) );
    float rouille = smoothstep( 0.6, 0.82, coule * 0.72 + 0.34 * abs( q.y / 2.6 - 0.5 ) * 2.0 * pmbNoise( vec2( q.x * 0.6 + g * 31.0, 2.0 ) ) );
    rouille = max( rouille, cadre * smoothstep( 0.5, 0.7, pmbNoise( q * 3.1 + g * 57.0 ) ) );
    float onde = 0.0;
    if ( variante == 2 ) {
      // Deux vantaux, quatre barres de verrouillage, leurs poignées et leurs paliers.
      float x = abs( q.x - 1.3 );
      float joint = 1.0 - smoothstep( 0.012, 0.02 + px, x );
      float barre = pmbBox( x, 0.33, 0.39, px ) + pmbBox( x, 0.83, 0.89, px );
      float palier = ( pmbBox( x, 0.27, 0.45, px ) + pmbBox( x, 0.77, 0.95, px ) ) * ( pmbBox( mod( q.y - 0.28, 0.66 ), 0.0, 0.07, py ) );
      float poignee = pmbBox( x, 0.36, 0.72, px ) * pmbBox( q.y, 1.02, 1.07, py );
      float nervure = pmbBox( mod( q.y - 0.17, 0.75 ), 0.0, 0.05, py );
      col *= 1.0 - 0.35 * nervure * ( 1.0 - cadre );
      col = mix( col, col * 0.4 + vec3( 0.2 ), clamp( barre + palier + poignee, 0.0, 1.0 ) );
      col *= 1.0 - 0.8 * joint - 0.3 * pmbBox( x, 0.39, 0.44, px );
    } else {
      // Tôle ondulée : pans inclinés, un creux et une bosse tous les 28 cm.
      float pasT = 0.28;
      float t = fract( q.x / pasT );
      float pres = 1.0 - smoothstep( 0.16, 0.42, px / pasT );
      float d = px / pasT;
      float monte = pmbBox( t, 0.1, 0.26, d );
      float creux = pmbBox( t, 0.26, 0.6, d );
      float descend = pmbBox( t, 0.6, 0.76, d );
      onde = pres * ( 1.0 - cadre );
      pmbTole = T * ( descend - monte ) * 0.72 * onde * ( variante == 4 ? 0.4 : 1.0 );
      col *= mix( 0.86, 1.0 - 0.3 * creux - 0.16 * monte + 0.1 * descend, onde );
      rouille *= mix( 1.0, 0.6 + 0.8 * creux, onde );
      // Un sur trois porte une bande claire, un sur cinq une bande sombre ; ni mot ni emblème.
      if ( variante < 2 && g > 0.68 ) col = mix( col, g > 0.88 ? col * 0.45 : mix( col, vec3( 0.42 ), 0.6 ), pmbBox( q.y, g > 0.88 ? 0.5 : 1.55, g > 0.88 ? 0.95 : 1.95, py ) * ( 1.0 - cadre ) );
    }
    col *= 1.0 - 0.22 * cadre * step( 0.17, abs( q.y - 1.3 ) );
    col = mix( col, vec3( 0.16, 0.062, 0.028 ) * ( 0.7 + 0.6 * coule ), 0.72 * rouille * ( variante == 4 ? 0.5 : 1.0 ) );
    // Pièces de coin en acier moulé, leur trou noir.
    if ( variante != 4 ) {
      vec2 coin = vec2( bas - 0.05, min( q.y, 2.6 - q.y ) );
      float piece = ( 1.0 - smoothstep( 0.17, 0.17 + px, coin.x ) ) * ( 1.0 - smoothstep( 0.13, 0.13 + py, coin.y ) );
      float trou = 1.0 - smoothstep( 0.036, 0.036 + px, length( ( coin - vec2( 0.09, 0.066 ) ) * vec2( 0.75, 1.0 ) ) );
      col = mix( col, vec3( 0.12, 0.115, 0.11 ), 0.7 * piece );
      col *= 1.0 - 0.9 * trou;
      // Ombre entre deux étages.
      vide = max( vide, 1.0 - smoothstep( 0.02, 0.03 + py, min( q.y, 2.6 - q.y ) ) );
    } else col *= 0.75 + 0.3 * pmbNoise( q * 0.9 + g * 20.0 );
    col *= 1.0 - 0.88 * vide;
    diffuseColor.rgb = col;
    pmbFacadeEmit = col * pmbPort0( vPmbWorld );
    roughnessFactor = mix( 0.52, 0.85, rouille );
  } else if ( style == 7 ) {
    // Acier peint : 0, caissons et leurs soudures ; 1, bandes de danger ; 2, claire-voie ; 3, passerelle et ses lampes.
    float px = max( fwidth( q.x ), 0.002 );
    float py = max( fwidth( q.y ), 0.002 );
    vec3 col = c * ( 0.8 + 0.35 * pmbNoise( vPmbWorld.xz * 0.7 + vPmbWorld.y * 0.31 ) );
    if ( variante == 1 ) {
      float k = pmbBox( mod( vPmbWorld.y * 1.0 + ( vPmbWorld.x + vPmbWorld.z ) * 0.7, 1.1 ), 0.0, 0.55, max( px, py ) );
      col = mix( c * 0.85, vec3( 0.014 ), mix( k, 0.5, smoothstep( 0.4, 1.0, px ) ) );
    } else if ( variante >= 2 ) {
      float main = pmbBox( q.y, variante == 3 ? 0.98 : 1.05, 1.1, py ) + pmbBox( q.y, 0.5, 0.55, py );
      float poteau = pmbBox( mod( q.x, 1.5 ), 0.0, 0.06, px );
      float voile = clamp( mix( main + poteau, 0.24, smoothstep( 0.05, 0.3, max( px, py ) ) ), 0.0, 1.0 );
      if ( variante == 3 ) {
        float lampe = 1.0 - smoothstep( 0.16, 0.16 + max( px, py ), length( vec2( mod( q.x, 3.0 ) - 1.5, q.y - 0.75 ) ) );
        lampe = max( lampe, 0.12 * smoothstep( 0.6, 2.0, px ) );
        pmbFacadeEmit = c * 3.2 * lampe;
        voile = max( voile, lampe );
      } else if ( q.y > 1.3 ) voile = max( voile, mix( pmbBox( mod( q.y, 0.34 ), 0.0, 0.05, py ), 0.2, smoothstep( 0.05, 0.2, py ) ) );
      float trame = fract( 52.982 * fract( dot( gl_FragCoord.xy, vec2( 0.06711, 0.00584 ) ) ) );
      if ( voile <= trame ) discard;
    } else {
      float soudure = 1.0 - pmbBox( mod( q.x, 3.2 ), 0.03, 3.17, px );
      col *= 1.0 - 0.3 * soudure * ( 1.0 - smoothstep( 0.1, 0.4, px ) );
      col = mix( col, vec3( 0.15, 0.06, 0.028 ), 0.6 * smoothstep( 0.66, 0.84, pmbNoise( vec2( ( vPmbWorld.x + vPmbWorld.z ) * 1.9, vPmbWorld.y * 0.4 ) ) ) );
    }
    diffuseColor.rgb = col;
    // Éclairée d'en bas et par ses propres rampes : elle se lit entière sur le ciel de nuit.
    pmbFacadeEmit += col * ( 0.05 + 0.2 * exp( -vPmbWorld.y * 0.035 ) );
    roughnessFactor = 0.55;
  } else if ( style == 8 ) {
    // Béton : 0, glissière ; 1, la même peinte en rouge et blanc ; 2, massif à arête jaune ; 3, bois de palette.
    float px = max( fwidth( q.x ), 0.003 );
    float n = pmbNoise( vec2( q.x * 0.8, q.y * 2.6 ) + floor( q.x / 4.0 ) * 3.7 );
    vec3 col = c * ( 0.5 + 0.5 * n ) * ( 0.75 + 0.5 * pmbHash( vec2( floor( q.x / 4.0 ), 3.0 ) ) );
    if ( variante == 3 ) {
      col = c * ( 0.55 + 0.5 * pmbNoise( vec2( q.x * 9.0, q.y * 1.3 ) ) ) * mix( 1.0, 0.35, pmbBox( mod( q.y, 0.16 ), 0.0, 0.05, max( fwidth( q.y ), 0.003 ) ) );
    } else if ( variante == 2 ) {
      col = mix( col, vec3( 0.6, 0.36, 0.02 ) * ( 0.6 + 0.5 * n ), step( 0.92, q.y ) * step( 0.4, n + 0.2 ) );
    } else {
      float bloc = pmbBox( mod( q.x, 8.0 ), 0.0, 4.0, px );
      if ( variante == 1 ) {
        vec3 peint = mix( vec3( 0.6, 0.58, 0.54 ), vec3( 0.5, 0.03, 0.02 ), mix( bloc, 0.5, smoothstep( 2.0, 6.0, px ) ) );
        col = mix( col, peint * ( 0.6 + 0.5 * n ), smoothstep( 0.2, 0.42, n + 0.25 * step( 0.36, q.y ) ) );
      }
      // Joint entre deux blocs, traces de pneus et salissures au pied.
      col *= 1.0 - 0.75 * ( 1.0 - pmbBox( mod( q.x, 4.0 ), 0.025, 3.975, px ) ) * min( 1.0, 0.1 / px );
      col *= 0.55 + 0.45 * smoothstep( 0.0, 0.35, q.y + 0.2 * n );
      col *= 1.0 - 0.6 * smoothstep( 0.6, 0.75, pmbNoise( vec2( q.x * 0.32 + 9.0, q.y * 5.0 ) ) );
    }
    diffuseColor.rgb = col;
    pmbFacadeEmit = col * ( pmbPort0( vPmbWorld ) + ( variante == 1 ? 0.1 : 0.0 ) );
    roughnessFactor = 0.8;
  } else if ( style == 9 ) {
    // Pneus empilés devant la glissière, peints par pans de 2,4 m ; 1, vus de dessus.
    float px = max( fwidth( q.x ), 0.003 );
    float fin = 1.0 - smoothstep( 0.08, 0.3, px );
    float x = fract( q.x / 0.62 ) * 2.0 - 1.0;
    vec3 peint = mix( vec3( 0.62, 0.61, 0.58 ), c, mix( pmbBox( mod( q.x, 4.8 ), 0.0, 2.4, px ), 0.5, smoothstep( 1.0, 2.4, px ) ) );
    if ( vPmbNeon.r < 0.3 ) peint = c;
    if ( variante == 1 ) {
      float r = length( vec2( x, ( q.y / 0.95 ) * 2.0 - 1.0 ) );
      diffuseColor.rgb = mix( vec3( 0.03 ), mix( vec3( 0.012 ), peint * 0.8, smoothstep( 0.42, 0.5, r ) * ( 1.0 - smoothstep( 0.92, 1.0, r ) ) ), max( fin, 0.4 ) );
    } else {
      float rond = sqrt( max( 0.0, 1.0 - x * x ) );
      float joint = 1.0 - smoothstep( 0.7, 1.0, abs( fract( q.y / 0.27 ) - 0.5 ) * 2.0 );
      diffuseColor.rgb = peint * mix( 0.62, ( 0.25 + 0.75 * rond ) * ( 0.35 + 0.65 * joint ), fin ) * ( 0.75 + 0.35 * pmbNoise( q * 2.1 ) );
    }
    pmbFacadeEmit = diffuseColor.rgb * 0.1;
    roughnessFactor = 0.8;
  } else if ( style == 10 ) {
    // Hangar : 0, portes roulantes sur la cour ; 1, bardage et bandeau vitré ; 2, toit de tôle.
    float px = max( fwidth( q.x ), 0.003 );
    float py = max( fwidth( q.y ), 0.003 );
    vec3 nW = normalize( vPmbNormal );
    vec3 T = normalize( vec3( nW.z, 0.0, -nW.x ) + 1e-4 );
    float t = fract( q.x / 0.32 );
    float pres = 1.0 - smoothstep( 0.18, 0.45, px / 0.32 );
    float rainure = pmbBox( t, 0.0, 0.16, px / 0.32 );
    vec3 col = c * ( 0.72 + 0.4 * pmbNoise( vec2( q.x * 0.11, q.y * 0.4 ) + c.r * 40.0 ) ) * ( 1.0 - 0.3 * rainure * pres );
    pmbTole = T * ( pmbBox( t, 0.0, 0.06, px / 0.32 ) - pmbBox( t, 0.1, 0.16, px / 0.32 ) ) * 0.5 * pres;
    col = mix( col, vec3( 0.15, 0.07, 0.035 ), 0.65 * smoothstep( 0.62, 0.82, pmbNoise( vec2( q.x * 2.3, q.y * 0.3 ) ) * 0.8 + 0.2 * step( q.y, 0.8 ) ) );
    if ( variante == 2 ) col *= 0.7;
    else {
      // Soubassement de béton, fenêtres hautes allumées par travées.
      float socle = 1.0 - smoothstep( 1.0, 1.0 + py, q.y );
      col = mix( col, vec3( 0.26, 0.255, 0.24 ) * ( 0.7 + 0.4 * pmbNoise( q * 0.8 ) ), socle );
      if ( variante == 0 ) {
        float n = floor( q.x / 6.0 );
        float x = q.x - n * 6.0;
        float h = pmbHash( vec2( n, floor( c.g * 90.0 ) ) );
        float porte = pmbBox( x, 0.9, 5.1, px ) * pmbBox( q.y, 1.15, 5.0, py );
        float tablier = h > 0.72 ? 0.35 : 0.0;
        float levee = step( q.y, 1.15 + 3.85 * tablier ) * step( 0.01, tablier );
        float lames = 0.74 + 0.26 * pmbBox( fract( q.y * 7.0 ), 0.16, 0.92, min( 0.5, py * 7.0 ) );
        vec3 teinte = h < 0.3 ? vec3( 0.05, 0.12, 0.2 ) : ( h < 0.52 ? vec3( 0.3, 0.07, 0.04 ) : vec3( 0.36, 0.37, 0.36 ) );
        vec3 dedans = vec3( 1.0, 0.78, 0.5 ) * ( 0.25 + 0.35 * pmbHash( floor( vec2( x * 1.6, q.y * 1.9 ) ) + n ) );
        col = mix( col, mix( teinte * lames, dedans * 0.25, levee ), porte );
        col = mix( col, vec3( 0.55, 0.36, 0.03 ), ( pmbBox( x, 0.68, 0.9, px ) + pmbBox( x, 5.1, 5.32, px ) ) * step( q.y, 3.0 ) * step( 1.15, q.y ) );
        pmbTole *= 1.0 - porte;
        pmbFacadeEmit = dedans * porte * levee;
        float lampe = 1.0 - smoothstep( 0.1, 0.12 + px, length( vec2( x - 3.0, q.y - 5.6 ) * vec2( 0.5, 1.0 ) ) );
        pmbFacadeEmit += vec3( 1.0, 0.66, 0.32 ) * ( 2.4 * lampe + 0.22 * exp( -0.7 * length( vec2( x - 3.0, max( 5.6 - q.y, 0.0 ) ) ) ) * step( q.y, 5.7 ) );
      }
      float vitre = pmbBox( q.y, 6.4, 7.5, py ) * pmbBox( mod( q.x, 2.0 ), 0.12, 1.88, px );
      float hv = pmbHash( vec2( floor( q.x / 8.0 ), floor( c.b * 70.0 ) + 5.0 ) );
      col = mix( col, vec3( 0.05, 0.07, 0.08 ), vitre );
      pmbFacadeEmit += vec3( 1.0, 0.84, 0.6 ) * vitre * step( 0.55, hv ) * 0.55;
      pmbTole *= 1.0 - max( vitre, socle );
    }
    diffuseColor.rgb = col;
    pmbFacadeEmit += col * pmbPort0( vPmbWorld );
    roughnessFactor = 0.6;
  } else if ( style == 11 ) {
    // Cuve : viroles soudées, coulures, escalier en hélice et sa main courante.
    float px = max( fwidth( q.x ), 0.004 );
    float py = max( fwidth( q.y ), 0.004 );
    float virole = floor( q.y / 2.0 );
    float soudure = max( 1.0 - pmbBox( mod( q.y, 2.0 ), 0.03, 1.97, py ), 1.0 - pmbBox( mod( q.x + virole * 2.7, 6.0 ), 0.03, 5.97, px ) );
    vec3 col = c * ( 0.8 + 0.3 * pmbNoise( vec2( q.x * 0.3, q.y * 0.2 ) ) ) * ( 1.0 - 0.28 * soudure * ( 1.0 - smoothstep( 0.1, 0.5, px ) ) );
    col = mix( col, vec3( 0.2, 0.09, 0.045 ), 0.7 * smoothstep( 0.58, 0.8, pmbNoise( vec2( q.x * 1.7, q.y * 0.16 ) ) ) );
    float marche = q.y - ( mod( q.x, 62.0 ) - 8.0 ) * 0.55;
    col = mix( col, vec3( 0.05, 0.052, 0.055 ), pmbBox( marche, 0.0, 0.3, py ) + 0.8 * pmbBox( marche, 1.2, 1.28, py ) );
    diffuseColor.rgb = col;
    pmbFacadeEmit = col * pmbPort0( vPmbWorld );
    roughnessFactor = 0.6;
  } else if ( style == 12 ) {
    float px = max( fwidth( q.x ), 0.004 );
    float py = max( fwidth( q.y ), 0.004 );
    if ( variante == 0 ) {
      // Coque, q.y au-dessus de l'eau : carène rouge, tôles soudées, coulures sous les dalots, liseré clair.
      vec3 col = mix( vec3( 0.24, 0.045, 0.03 ), c, smoothstep( 1.55, 1.55 + py, q.y ) );
      col *= 0.8 + 0.34 * pmbNoise( vec2( q.x * 0.13, q.y * 0.5 ) );
      float tole = max( 1.0 - pmbBox( mod( q.y, 2.6 ), 0.04, 2.56, py ), 1.0 - pmbBox( mod( q.x + 4.0 * floor( q.y / 2.6 ), 9.0 ), 0.04, 8.96, px ) );
      col *= 1.0 - 0.24 * tole * ( 1.0 - smoothstep( 0.2, 0.8, px ) );
      float dalot = abs( mod( q.x + 7.0, 14.0 ) - 7.0 );
      float coule = ( 1.0 - smoothstep( 0.1, 0.55 + 0.3 * pmbNoise( vec2( q.x, q.y * 0.6 ) ), dalot ) ) * smoothstep( 1.5, 9.5, q.y );
      coule = max( coule, 0.8 * smoothstep( 0.6, 0.8, pmbNoise( vec2( q.x * 0.9, q.y * 0.09 ) ) ) );
      col = mix( col, vec3( 0.2, 0.085, 0.04 ), 0.62 * coule );
      col = mix( col, vec3( 0.55, 0.54, 0.5 ), pmbBox( q.y, 1.55, 1.8, py ) );
      diffuseColor.rgb = col;
      pmbFacadeEmit = col * ( 0.1 + 0.2 * smoothstep( 0.35, 0.7, pmbNoise( vec2( q.x * 0.03, 5.0 ) ) ) );
    } else {
      // Château : rangs de hublots (1), passerelle vitrée d'un bord à l'autre (2).
      float etage = floor( q.y / 2.7 );
      float fy = q.y - etage * 2.7;
      float x = mod( q.x, 1.9 );
      float h = pmbHash( vec2( floor( q.x / 1.9 ), etage + 3.0 ) );
      float vitre = variante == 2 ? pmbBox( q.y, 1.1, 2.3, py ) * pmbBox( mod( q.x, 1.3 ), 0.06, 1.24, px ) : pmbBox( x, 0.6, 1.3, px ) * pmbBox( fy, 1.0, 1.85, py );
      vec3 col = c * ( 0.84 + 0.2 * pmbNoise( q * 0.5 ) ) * ( 1.0 - 0.22 * ( 1.0 - pmbBox( fy, 0.08, 2.62, py ) ) );
      col = mix( col, vec3( 0.2, 0.1, 0.05 ), 0.4 * smoothstep( 0.66, 0.84, pmbNoise( vec2( q.x * 1.3, q.y * 0.2 ) ) ) );
      float allume = variante == 2 ? 0.35 : step( 0.42, h );
      diffuseColor.rgb = mix( col, vec3( 0.03, 0.04, 0.05 ), vitre );
      pmbFacadeEmit = mix( col * ( 0.1 + 0.16 * exp( -q.y * 0.06 ) ), mix( vec3( 1.0, 0.8, 0.52 ), vec3( 0.5, 0.95, 0.8 ), variante == 2 ? 0.7 : 0.0 ) * allume * 1.3, vitre );
    }
    roughnessFactor = 0.5;
  } else if ( style == 13 ) {
    // Au large. 0, tours et barres ; 1, nappe de haubans ; 2, tablier et ses lampes ; 3, pylône.
    float px = max( fwidth( q.x ), 0.01 );
    float py = max( fwidth( q.y ), 0.01 );
    float trame = fract( 52.982 * fract( dot( gl_FragCoord.xy, vec2( 0.06711, 0.00584 ) ) ) );
    diffuseColor.rgb = vec3( 0.2, 0.225, 0.26 );
    if ( variante == 0 ) {
      float g = vPmbNeon.r;
      vec2 m = vec2( 3.4, 3.6 );
      vec2 id = floor( q / m );
      vec2 f = q - id * m;
      float h = pmbHash( id + floor( g * 400.0 ) );
      float vitre = pmbBox( f.x, 0.6, 2.8, px ) * pmbBox( f.y, 1.0, 2.7, py );
      float allume = step( 0.52, h ) * ( 0.4 + 1.2 * fract( h * 23.0 ) );
      vec3 teinte = mix( vec3( 1.0, 0.7, 0.4 ), vec3( 0.78, 0.9, 1.0 ), step( 0.6, fract( h * 7.7 + g * 3.0 ) ) );
      float loin = smoothstep( 0.8, 2.6, max( px, py ) );
      // De loin, un pixel couvre plusieurs fenêtres : quelques plateaux allumés sur une masse sombre, pas une façade blanche.
      float grappe = pmbHash( floor( q / vec2( 10.2, 7.2 ) ) + floor( g * 300.0 ) );
      pmbFacadeEmit = teinte * mix( vitre * allume, 0.035 + 0.5 * smoothstep( 0.7, 1.0, grappe ), loin ) * 0.95 + vec3( 0.014, 0.017, 0.028 );
      diffuseColor.rgb = mix( vec3( 0.34, 0.37, 0.41 ), vec3( 0.5, 0.5, 0.48 ), g ) * mix( 1.0, 0.62, vitre * ( 1.0 - loin ) + 0.4 * loin );
    } else if ( variante == 1 ) {
      if ( trame > 0.17 ) discard;
      diffuseColor.rgb = vec3( 0.5 );
      pmbFacadeEmit = c * 0.16;
    } else if ( variante == 2 ) {
      float lampe = 1.0 - smoothstep( 1.2, 1.2 + px, length( vec2( mod( q.x, 32.0 ) - 16.0, q.y - 2.6 ) ) );
      pmbFacadeEmit = vec3( 1.0, 0.82, 0.55 ) * ( 0.1 + 2.6 * lampe );
      diffuseColor.rgb = c;
    } else {
      diffuseColor.rgb = c;
      pmbFacadeEmit = c * 0.22 * ( 0.4 + 0.6 * smoothstep( 20.0, 60.0, vPmbWorld.y ) );
    }
    roughnessFactor = 0.9;
  }
#endif
`;
