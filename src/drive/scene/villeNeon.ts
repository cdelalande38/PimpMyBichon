// Ville de néons (route.json, « neons » et « modeles.bati »: « neon ») : le nuanceur du rôle « neon » (enseignes, écrans,
// liserés, viaducs et métro posés par tools/maps/neons.mjs) et celui des façades d'une grande ville d'Asie : lots étroits,
// étages vitrés, boutiques ouvertes tard. Teinte et style de chaque sommet dans COLOR_0 ; les mots viennent de l'atlas de
// la carte, un champ de distance. Ce qui bouge suit `pmbVent`, arrêté en économie et avec « moins de mouvement ».

import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, TextureLoader, type Texture } from 'three';
import { CIRCUIT_STYLES } from './circuit.ts';
import { PORT_STYLES } from './docks.ts';

const VIDE = new DataTexture(new Uint8Array([0]), 1, 1, RedFormat);
VIDE.needsUpdate = true;

/** Atlas des mots de la carte en cours (partagé par les programmes du rôle « neon »). */
export const NEON_UNIFORMS: { pmbNeonAtlas: { value: Texture } } = { pmbNeonAtlas: { value: VIDE } };

/** Charge l'atlas ; sans lui (hors ligne), les caissons restent des aplats de lumière. Rend de quoi le libérer. */
export function chargerAtlasNeon(url: string): () => void {
  if (typeof document === 'undefined') return () => undefined;
  let fini = false;
  let atlas: Texture | null = null;
  new TextureLoader().load(
    url,
    (t) => {
      if (fini) return t.dispose();
      atlas = t;
      t.format = RedFormat;
      t.minFilter = LinearMipmapLinearFilter;
      t.magFilter = LinearFilter;
      t.anisotropy = 4;
      t.needsUpdate = true;
      NEON_UNIFORMS.pmbNeonAtlas.value = t;
    },
    undefined,
    () => undefined,
  );
  return () => {
    fini = true;
    if (atlas && NEON_UNIFORMS.pmbNeonAtlas.value === atlas) NEON_UNIFORMS.pmbNeonAtlas.value = VIDE;
    atlas?.dispose();
  };
}

export const NEON_VERTEX_HEAD = /* glsl */ `
#ifdef PMB_NEON
attribute vec4 color;
varying vec2 vPmbPose;
flat varying vec4 vPmbNeon;
#endif
`;

export const NEON_VERTEX = /* glsl */ `
#ifdef PMB_NEON
  // Coordonnées écrites au 1/64 (tools/maps/maillage.mjs).
  vPmbPose = uv / 64.0;
  vPmbNeon = color;
#endif
`;

export const NEON_FRAGMENT_HEAD = /* glsl */ `
#ifdef PMB_NEON
uniform float pmbVent;
uniform sampler2D pmbNeonAtlas;
varying vec2 vPmbPose;
flat varying vec4 vPmbNeon;
// Écrans : motifs dessinés, p en hauteurs d'écran (y de 0 à 1), t en secondes.
vec3 pmbEcran( int motif, vec2 p, float g, float t ) {
  if ( motif == 0 ) {
    // Vagues : cinq lames qui se recouvrent, un trait d'écume sur chacune, un disque au-dessus.
    vec3 c = mix( vec3( 0.02, 0.05, 0.2 ), vec3( 0.35, 0.1, 0.32 ), p.y );
    c = mix( c, vec3( 1.0, 0.24, 0.1 ), 1.0 - smoothstep( 0.17, 0.18, length( p - vec2( 0.7 + g, 0.72 ) ) ) );
    for ( int k = 0; k < 5; k ++ ) {
      float f = float( k );
      float x = p.x * ( 5.0 - 0.5 * f ) + t * ( 0.35 + 0.13 * f ) * ( mod( f, 2.0 ) < 1.0 ? 1.0 : -1.0 ) + f * 1.7;
      float crete = 0.66 - 0.13 * f + 0.055 * ( abs( sin( x ) ) * 1.6 - 0.8 + 0.3 * sin( x * 2.3 + t * 0.5 ) );
      float d = crete - p.y;
      vec3 eau = mix( vec3( 0.03, 0.34, 0.75 ), vec3( 0.02, 0.09, 0.4 ), f / 4.0 );
      c = mix( c, mix( eau, vec3( 0.85, 0.97, 1.0 ), 1.0 - smoothstep( 0.012, 0.03, d ) ), smoothstep( -0.004, 0.004, d ) );
    }
    return c;
  }
  if ( motif == 1 ) {
    // Poissons : des carpes orange et blanches qui traversent une eau turquoise.
    float onde = sin( p.x * 13.0 + t * 0.9 + 3.0 * sin( p.y * 7.0 - t * 0.4 ) ) * sin( p.y * 17.0 + t * 0.7 );
    vec3 c = mix( vec3( 0.0, 0.16, 0.24 ), vec3( 0.02, 0.5, 0.55 ), p.y ) + vec3( 0.05, 0.16, 0.16 ) * smoothstep( 0.55, 1.0, onde );
    for ( int k = 0; k < 6; k ++ ) {
      float f = float( k );
      float sens = mod( f, 2.0 ) < 1.0 ? 1.0 : -1.0;
      vec2 o = vec2( fract( 0.17 * f + g + sens * t * ( 0.035 + 0.008 * f ) ) * 2.6 - 0.3, 0.16 + 0.135 * f );
      vec2 q = ( p - o ) * vec2( sens, 1.0 ) / ( 0.8 + 0.12 * mod( f, 3.0 ) );
      q.y += 0.018 * sin( q.x * 16.0 - t * 4.0 );
      float corps = length( q / vec2( 0.15, 0.047 ) );
      float queue = step( q.x, -0.11 ) * step( -0.23, q.x ) * step( abs( q.y ), 0.008 + 0.42 * ( -0.11 - q.x ) );
      vec3 robe = mix( vec3( 1.0, 0.3, 0.04 ), vec3( 1.0, 0.93, 0.85 ), step( 0.5, fract( q.x * 6.0 + f * 0.37 ) ) );
      c = mix( c, robe, max( 1.0 - smoothstep( 0.92, 1.0, corps ), queue ) );
    }
    return c;
  }
  if ( motif == 2 ) {
    // Écailles : arcs concentriques en quinconce, dont la couleur monte lentement.
    vec2 q = p * vec2( 4.0, 8.0 );
    vec3 c = vec3( 0.0 );
    for ( int k = 0; k < 3; k ++ ) {
      float rang = floor( q.y ) - float( k );
      vec2 e = vec2( fract( q.x + 0.5 * mod( rang, 2.0 ) ) - 0.5, ( q.y - rang ) * 0.5 );
      float r = length( e ) * 2.0;
      if ( r > 1.0 ) continue;
      float a = 0.5 + 0.5 * sin( rang * 0.7 - t * 0.8 + g * 9.0 );
      vec3 teinte = mix( vec3( 0.9, 0.06, 0.3 ), vec3( 0.08, 0.3, 1.0 ), a );
      c = mix( teinte, vec3( 1.0, 0.85, 0.6 ), step( 0.72, fract( r * 2.99 ) ) ) * ( 0.55 + 0.45 * r );
    }
    return c;
  }
  // Pluie de lumière : colonnes qui tombent à des vitesses différentes.
  vec2 q = vec2( floor( p.x * 22.0 ), p.y );
  float h = pmbHash( vec2( q.x, 7.0 + floor( g * 60.0 ) ) );
  float v = fract( q.y * ( 0.7 + 0.8 * h ) + t * ( 0.12 + 0.22 * h ) + h * 5.0 );
  vec3 teinte = mix( vec3( 0.55, 0.1, 1.0 ), vec3( 0.05, 0.9, 1.0 ), fract( h * 3.7 ) );
  return vec3( 0.02, 0.0, 0.06 ) + teinte * v * v * v * step( 0.12, fract( p.x * 22.0 ) ) + vec3( 1.0 ) * step( 0.975, v );
}
#endif
`;

/** Après la rugosité : teinte et lumière propre des enseignes, des écrans et des viaducs. */
export const NEON_FRAGMENT = /* glsl */ `
#ifdef PMB_NEON
{
  int code = int( vPmbNeon.a * 255.0 + 0.5 );
  int style = code >> 4;
  int variante = code & 15;
  vec3 c = pow( vPmbNeon.rgb, vec3( 2.2 ) );
  vec2 q = vPmbPose;
  if ( style == 0 ) {
    float grain = variante == 1 ? 0.72 + 0.56 * pmbNoise( vec2( vPmbWorld.x + vPmbWorld.z, vPmbWorld.y * 1.7 ) * 0.9 ) : 1.0;
    diffuseColor.rgb = c * grain;
    roughnessFactor = 0.85;
  } else if ( style == 1 || style == 2 ) {
    float d = texture2D( pmbNeonAtlas, vec2( q.x / 16.0, 1.0 - q.y / 8.0 ) ).r;
    float w = max( fwidth( d ) * 0.7, 0.02 );
    float mot = smoothstep( 0.5 - w, 0.5 + w, d );
    if ( style == 1 ) {
      // Caisson lumineux : mot blanc sur la teinte, ou teinte sur blanc ; encre sombre quand la teinte est claire.
      float encre = step( 0.55, dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) );
      vec3 col = variante == 1 ? mix( vec3( 0.92, 0.88, 0.78 ), c * mix( 0.55, 0.05, encre ), mot ) : mix( c * 0.8, mix( vec3( 1.0, 0.97, 0.9 ), vec3( 0.04 ), encre ), mot );
      // La nuit il éclaire et ne reçoit presque rien : sa propre lueur, posée devant lui, effaçait le mot.
      diffuseColor.rgb = col * mix( 0.05, 0.75, pmbJour );
      pmbFacadeEmit = col * ( variante == 1 ? 0.7 : 1.15 );
    } else {
      // Tube : cœur presque blanc, bord de la teinte, halo sur le panneau noir.
      float halo = smoothstep( 0.02, 0.5, d );
      diffuseColor.rgb = mix( vec3( 0.014, 0.014, 0.018 ), c * 0.8 + 0.12, mot );
      pmbFacadeEmit = c * ( 0.5 * halo * halo + 2.2 * mot ) + vec3( 0.75 ) * smoothstep( 0.6, 0.78, d );
    }
    roughnessFactor = 0.45;
  } else if ( style == 3 ) {
    vec3 image = pmbEcran( variante, q, vPmbNeon.r, pmbVent );
    // Les diodes ne se voient que de près.
    vec2 led = q * 90.0;
    float pres = 1.0 - smoothstep( 0.18, 0.5, max( fwidth( led.x ), fwidth( led.y ) ) );
    vec2 point = abs( fract( led ) - 0.5 );
    image *= mix( 1.0, 1.35 * ( 1.0 - smoothstep( 0.3, 0.48, max( point.x, point.y ) ) ), pres );
    diffuseColor.rgb = vec3( 0.01 );
    totalEmissiveRadiance += image * mix( 1.55, 0.75, pmbJour );
    roughnessFactor = 0.3;
  } else if ( style == 4 ) {
    // Métro : une rame de quatre voitures toutes les 20 s, arrêtée sur le viaduc quand rien ne bouge.
    float rel = mod( pmbVent * 15.0 + 200.0, 300.0 ) - 150.0 - q.x;
    if ( rel < 0.0 || rel > 80.0 ) discard;
    float cx = mod( rel, 20.0 );
    float px = max( fwidth( q.x ), 0.004 );
    float py = max( fwidth( q.y ), 0.004 );
    float soufflet = 1.0 - pmbBox( cx, 0.3, 19.7, px );
    float porte = mod( cx, 5.0 );
    float vitre = pmbBox( q.y, 1.35, 2.65, py ) * pmbBox( mod( cx, 2.5 ), 0.22, 2.28, px ) * ( 1.0 - soufflet );
    float ligne = pmbBox( q.y, 0.85, 1.12, py ) + pmbBox( q.y, 2.95, 3.1, py );
    vec3 caisse = mix( c, vec3( 0.62, 0.02, 0.03 ), ligne ) * mix( 1.0, 0.62, pmbBox( porte, 0.0, 0.08, px ) );
    caisse = mix( caisse, vec3( 0.03 ), max( soufflet, 1.0 - smoothstep( 0.38, 0.45, q.y ) ) );
    diffuseColor.rgb = mix( caisse, vec3( 0.05 ), vitre );
    float monde = 0.55 + 0.45 * smoothstep( 1.5, 2.1, q.y - 0.35 * pmbNoise( vec2( rel * 1.7, 3.0 ) ) );
    totalEmissiveRadiance += vec3( 1.0, 0.95, 0.82 ) * vitre * monde * mix( 1.7, 0.25, pmbJour );
    roughnessFactor = 0.4;
  }
${CIRCUIT_STYLES}${PORT_STYLES}
  else {
    diffuseColor.rgb = c * 0.6;
    pmbFacadeEmit = c * ( variante == 0 ? 0.6 : ( variante == 1 ? 1.9 : 1.2 ) );
    roughnessFactor = 0.4;
  }
}
#endif
`;

/**
 * Façades : première branche de la matière des murs. Un long mur se partage en lots de 6 à 10 m, chacun sa teinte et son dessin
 * (bandes vitrées, mur-rideau, logements à balcons) ; au-dessus de 40 m, une tour de bureaux allumée par plateaux.
 */
export const NEON_FACADE = /* glsl */ `
#ifdef PMB_VILLE_NEON
if ( genre < 0.5 && abs( nW.y ) < 0.6 ) {
  vec2 td = normalize( vec2( -nW.z, nW.x ) + vec2( 1e-4 ) );
  float u = dot( vPmbWorld.xz, td ) + 37.0 * seed;
  bool tour = hgt > 40.0;
  float large = tour ? 900.0 : 6.2 + 3.6 * fract( seed * 5.3 );
  float lot = floor( u / large );
  float hl = pmbHash( vec2( lot + 3.0, floor( seed * 97.0 ) + 1.0 ) );
  float hl2 = fract( hl * 17.3 );
  float hl3 = fract( hl * 53.1 );
  float ul = u - lot * large;
  float px = max( fwidth( u ), 0.001 );
  float py = max( fwidth( y ), 0.001 );
  float rdc = 4.1;
  float etage = tour ? 3.9 : 3.0 + 0.5 * hl2;
  bool bas = y < rdc;
  float niv = bas ? 0.0 : 1.0 + floor( ( y - rdc ) / etage );
  float fy = bas ? y : y - rdc - ( niv - 1.0 ) * etage;
  float lib = hgt - y;
  // Carrelage et béton des petits immeubles, pierre claire ou verre sombre des tours.
  vec3 mur = hl2 < 0.2 ? vec3( 0.62, 0.55, 0.45 ) : ( hl2 < 0.4 ? vec3( 0.66, 0.66, 0.65 ) : ( hl2 < 0.55 ? vec3( 0.36, 0.2, 0.14 ) : ( hl2 < 0.75 ? vec3( 0.78, 0.76, 0.72 ) : vec3( 0.22, 0.23, 0.25 ) ) ) );
  if ( tour ) mur = hs < 0.4 ? vec3( 0.2, 0.24, 0.28 ) : ( hs < 0.75 ? vec3( 0.55, 0.54, 0.52 ) : vec3( 0.36, 0.33, 0.3 ) );
  mur *= mix( 0.42, 1.0, pmbJour ) * ( 0.86 + 0.28 * pmbNoise( vec2( u * 0.5, y * 0.21 ) ) );
  // Joint entre deux lots, acrotère.
  mur *= 1.0 - 0.6 * ( 1.0 - pmbBox( ul, 0.12, large - 0.12, px ) ) * ( tour ? 0.0 : 1.0 );
  mur *= 1.0 + 0.25 * step( lib, 0.7 );
  float trame = tour ? 1.6 : ( hl < 0.38 ? 1.5 : ( hl < 0.68 ? 1.05 : 3.0 ) );
  float ub = ul / trame;
  float case0 = floor( ub );
  float fx = fract( ub ) * trame;
  // Vitrage de l'étage : bas, haut, montants.
  float v0 = tour ? 0.95 : ( hl < 0.38 ? 0.95 : ( hl < 0.68 ? 0.22 : 0.25 ) );
  float v1 = tour ? 3.5 : etage - ( hl < 0.68 && hl >= 0.38 ? 0.16 : 0.55 );
  float jour0 = tour ? 0.05 : ( hl < 0.68 ? 0.04 : 0.38 );
  float loin = smoothstep( 0.35, 1.3, max( px / trame * 2.0, py / etage * 1.6 ) );
  vec3 lueur = vec3( 0.0 );
  float vitre;
  vec3 dedans = vec3( 0.014 );
  vec3 froid = vec3( 0.78, 0.92, 1.0 );
  vec3 chaud = vec3( 1.0, 0.72, 0.42 );
  if ( bas ) {
    // Boutique : vitrine de plain-pied, rayons clairs ; rideau de fer parfois ; hall d'une tour.
    float ferme = tour ? 0.0 : step( 0.86, hl3 );
    vitre = pmbBox( y, 0.35, 2.95, py ) * ( tour ? 1.0 : pmbBox( ul, 0.45, large - 0.45, px ) );
    float montant = 1.0 - pmbBox( mod( ul, tour ? 3.0 : 1.7 ), 0.045, 9.0, px );
    vec3 ambiance = hl3 < 0.4 ? froid : ( hl3 < 0.7 ? chaud : vec3( 1.0, 0.88, 0.7 ) );
    // Trois étagères d'articles de tailles inégales, sous un fond clair.
    float etagere = y * 1.75;
    vec2 place = vec2( floor( u * 7.0 ), floor( etagere ) );
    float ha = pmbHash( place + 0.5 );
    float detail = 1.0 - smoothstep( 0.03, 0.14, px );
    float bloc = step( fract( etagere ), 0.28 + 0.6 * ha ) * step( 0.1, fract( u * 7.0 ) ) * step( 0.1, ha ) * ( 1.0 - smoothstep( 1.68, 1.72, y ) );
    float planche = pmbBox( fract( etagere ), 0.0, 0.07, py * 1.75 ) * ( 1.0 - smoothstep( 1.72, 1.76, y ) );
    float lampe = 0.62 + 0.38 * smoothstep( 1.9, 2.9, y ) + 0.25 * pmbNoise( vec2( u * 0.7, 4.0 ) );
    float etal = lampe * mix( 0.5, 0.52 - 0.2 * step( y, 1.7 ) + 0.14 * bloc * ha - 0.18 * planche, detail );
    vec3 article = mix( ambiance, 0.42 + 0.4 * cos( 6.28 * ( fract( ha * 9.7 ) + vec3( 0.0, 0.33, 0.67 ) ) ), 0.62 * detail * bloc );
    lueur = article * vitre * etal * ( 1.0 - montant ) * ( tour ? 0.6 : 1.0 );
    float lames = 0.75 + 0.25 * pmbBox( fract( y * 9.0 ), 0.2, 0.9, min( 0.5, py * 9.0 ) );
    vec3 fer = vec3( 0.34, 0.36, 0.37 ) * lames * mix( 0.4, 1.0, pmbJour );
    lueur *= 1.0 - ferme;
    mur = mix( mur, fer, vitre * ferme );
    vitre *= 1.0 - ferme;
    // Bandeau peint au-dessus de la vitrine, faiblement éclairé.
    float bandeau = tour ? 0.0 : pmbBox( y, 3.15, 3.95, py ) * pmbBox( ul, 0.2, large - 0.2, px );
    // Un sur trois est peint de couleur franche, les autres restent sombres ou crème.
    float peint = step( 0.66, fract( hl * 31.7 ) );
    vec3 enseigne = mix( hl2 < 0.6 ? vec3( 0.06, 0.06, 0.07 ) : vec3( 0.62, 0.56, 0.46 ), 0.62 * pow( 0.5 + 0.5 * cos( 6.28 * ( hl3 + vec3( 0.0, 0.62, 0.35 ) ) ), vec3( 1.5 ) ), peint );
    mur = mix( mur, enseigne * mix( 0.3, 0.8, pmbJour ), bandeau );
    lueur += enseigne * bandeau * mix( 0.12, 0.34, peint );
    dedans = mix( vec3( 0.014 ), vec3( 0.04, 0.048, 0.055 ) + 0.2 * article * etal * ( 1.0 - montant ), pmbJour );
    loin = 0.0;
  } else {
    float cadre = 1.0 - pmbBox( fx, jour0, trame - jour0, px );
    vitre = pmbBox( fy, v0, v1, py ) * ( 1.0 - cadre ) * step( 0.9, lib );
    if ( !tour ) vitre *= pmbBox( ul, 0.35, large - 0.35, px );
    // Pièces de deux trames ; dans une tour, des plateaux entiers.
    float piece = floor( ub * ( hl < 0.68 ? 0.5 : 1.0 ) );
    float h1 = pmbHash( vec2( piece + lot * 13.0, niv + seed * 71.0 ) );
    float h2 = fract( h1 * 23.7 );
    float plateau = pmbHash( vec2( niv, seed * 53.0 ) );
    float allume = tour ? step( 0.42, plateau ) * step( 0.2, h1 ) : step( hl < 0.68 ? 0.38 : 0.5, h1 );
    vec3 teinte = tour ? mix( froid, vec3( 1.0, 0.93, 0.8 ), step( 0.55, plateau ) ) : ( h2 < 0.45 ? froid : ( h2 < 0.93 ? chaud : vec3( 1.0, 0.35, 0.6 ) ) );
    // Plafonniers en haut de la pièce, store plus ou moins baissé.
    float haut = clamp( ( fy - v0 ) / max( v1 - v0, 0.1 ), 0.0, 1.0 );
    float store = step( haut, 1.0 - 0.75 * fract( h1 * 7.0 ) * step( 0.6, h2 ) );
    float force = ( 0.34 + 0.5 * haut + 0.75 * smoothstep( 0.86, 0.93, haut ) * step( 0.35, fract( u * 0.41 ) ) ) * mix( 0.45, 1.0, store );
    float part = ( v1 - v0 ) / etage * 0.9;
    lueur = mix( teinte * vitre * allume * force, mix( froid, chaud, 0.4 ) * part * ( tour ? step( 0.42, plateau ) * 0.42 : 0.3 ), loin ) * ( tour ? 0.95 : 0.85 );
    lueur += vec3( 0.012, 0.022, 0.045 ) * vitre * ( 1.0 - allume );
    if ( !tour && hl >= 0.68 ) {
      // Garde-corps des balcons, lampe du palier.
      float garde = pmbBox( fy, 0.0, 1.05, py );
      mur = mix( mur, mur * 1.3, garde * ( 1.0 - loin ) );
      vitre *= 1.0 - garde;
      lueur *= 1.0 - garde * ( 1.0 - loin );
    }
    dedans = mix( dedans, mix( vec3( 0.07, 0.1, 0.13 ), vec3( 0.4, 0.4, 0.38 ), ( 1.0 - store ) * 0.6 ) + 0.05 * haut, pmbJour );
    vitre = mix( vitre, part * 0.9, loin );
  }
  // La rue renvoie ses couleurs sur le bas des immeubles : jamais noirs, de plus en plus sombres en montant.
  vec3 rue = mix( vec3( 1.0, 0.24, 0.42 ), vec3( 0.2, 0.45, 1.0 ), pmbNoise( vPmbWorld.xz * 0.045 ) );
  lueur += mur * ( 1.0 - vitre ) * ( rue * 0.34 * exp( -y * 0.075 ) + vec3( 0.05, 0.055, 0.085 ) );
  diffuseColor.rgb = mix( mur, dedans, vitre );
  pmbFacadeEmit = lueur;
  pmbGlass = vitre * ( 1.0 - loin );
  pmbGlassFar = vitre * loin;
  pmbGlassR0 = tour ? 0.24 : mix( 0.12, bas ? 0.035 : 0.07, pmbJour );
  roughnessFactor = mix( 0.82, 0.12, pmbGlass );
} else
#endif
`;
