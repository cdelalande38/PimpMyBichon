// Plateau de montagne (climat « montagnard » et « modeles.bati »: « montagne ») : maisons de pierre et d'enduit à volets de
// bois, toits d'ardoise, de tuile grise ou de tôle, granges, vitrines sans enseigne ; prés fauchés, grève de galets au
// bord des lacs, trottoirs de village, versants à falaises claires et neige sur les crêtes. Morceaux de nuanceur branchés
// par une ligne dans materiaux.ts, sol.ts et decor.ts. Un pan de mur est décrit par `codePan` (tools/maps/montagne.mjs).

export const MONTAGNE_VERTEX_HEAD = /* glsl */ `
#if defined( PMB_MONTAGNE ) && ( defined( PMB_FACADE ) || defined( PMB_ROOF ) )
flat varying float vPmbPan;
varying float vPmbU;
#endif
#if defined( PMB_MONTAGNE ) && defined( PMB_SOL_TERRAIN )
varying float vPmbRive;
#endif
`;

export const MONTAGNE_VERTEX = /* glsl */ `
#if defined( PMB_MONTAGNE ) && ( defined( PMB_FACADE ) || defined( PMB_ROOF ) )
  vPmbU = uv.x;
  vPmbPan = uv.y;
#endif
#if defined( PMB_MONTAGNE ) && defined( PMB_SOL_TERRAIN )
  vPmbRive = uv.y / 64.0;
#endif
`;

export const MONTAGNE_FRAGMENT_HEAD = /* glsl */ `
#ifdef PMB_MONTAGNE
#if defined( PMB_FACADE ) || defined( PMB_ROOF )
flat varying float vPmbPan;
varying float vPmbU;
#endif
#ifdef PMB_SOL_TERRAIN
/** Hauteur au-dessus du lac voisin : 1 à 3 m sous l'eau, 0,5 au ras, 0 à 3 m au-dessus ou loin du bord (tools/maps/montagne.mjs, marquerRives). */
varying float vPmbRive;
#endif
/** Niveau du lac voisin (repère de la carte), très bas quand il n'y en a pas. */
uniform float pmbRive;
#ifdef PMB_FACADE
// Moellons en assises irrégulières : x, joint (1 au creux) ; y, ton de la pierre, moyennés au loin.
vec2 pmbMoellons( vec2 p, float px ) {
  float a = p.y / 0.26 + 0.35 * pmbNoise( vec2( p.x * 0.7, p.y * 0.3 ) );
  float r = floor( a );
  float b = p.x / ( 0.34 + 0.2 * pmbHash( vec2( r, 3.0 ) ) ) + 9.0 * pmbHash( vec2( r, 8.0 ) ) + 0.5 * pmbNoise( p * 1.9 );
  vec2 f = abs( vec2( fract( b ), fract( a ) ) - 0.5 );
  float net = 1.0 - smoothstep( 0.025, 0.1, px );
  float joint = smoothstep( 0.37, 0.49, max( f.x, f.y ) );
  return mix( vec2( 0.2, 0.5 ), vec2( joint, pmbHash( vec2( floor( b ), r ) ) ), net );
}
#endif
#endif
`;

/** Façades : première branche de la matière des murs. */
export const MONTAGNE_FACADE = /* glsl */ `
#ifdef PMB_MONTAGNE
if ( genre < 1.5 || ( genre > 2.5 && genre < 4.5 ) ) {
  int code = int( vPmbPan + 0.5 );
  int type = code >> 21;
  float L = float( ( code >> 12 ) & 511 ) * 0.1;
  float lot = float( code & 63 ) / 64.0;
  float v = y - float( ( code >> 6 ) & 63 ) * 0.1;
  float eg = vPmbFacade.y - base - y + v;
  float u = vPmbU;
  vec2 ax = normalize( vec2( -nW.z, nW.x ) + 1e-5 );
  // Mur de soutènement : son abscisse, car sa normale lissée tourne avec la route.
  vec2 p = abs( nW.y ) > 0.6 ? vPmbWorld.xz : vec2( genre > 2.5 && genre < 3.5 && u > 0.0 ? u : dot( vPmbWorld.xz, ax ), vPmbWorld.y );
  float px = max( length( fwidth( p ) ), 5e-4 );
  float l1 = fract( lot * 7.31 );
  float l2 = fract( lot * 13.7 );
  // Pierre du pays, gris-beige ; enduit gris, sable ou crème, usé par plaques, chaîne d'angle et soubassement de pierre.
  vec2 m = pmbMoellons( p, px );
  vec3 pierre = mix( vec3( 0.29, 0.265, 0.23 ), vec3( 0.52, 0.475, 0.41 ), m.y ) * ( 1.0 - 0.42 * m.x ) * ( 0.8 + 0.4 * pmbNoise( p * 0.5 ) );
  vec3 enduit = l2 < 0.3 ? vec3( 0.5, 0.47, 0.42 ) : ( l2 < 0.58 ? vec3( 0.58, 0.5, 0.385 ) : ( l2 < 0.82 ? vec3( 0.63, 0.58, 0.49 ) : vec3( 0.52, 0.41, 0.3 ) ) );
  enduit *= 0.84 + 0.2 * pmbNoise( p * 0.45 + lot * 31.0 ) + 0.12 * pmbNoise( p * vec2( 2.7, 0.35 ) );
  float angle = L > 1.5 ? step( min( u, L - u ), 0.3 + 0.2 * step( 0.5, fract( vPmbWorld.y * 1.35 ) ) ) : 0.0;
  float nue = genre > 2.5 || l1 < 0.36 || type == 2 ? 1.0 : max( max( angle, step( v, 0.45 + 0.3 * l1 ) ), smoothstep( 0.7, 0.76, pmbNoise( p * 0.55 + lot * 17.0 ) ) * step( l1, 0.62 ) );
  vec3 mur = mix( enduit, pierre, nue );
  if ( genre > 2.5 && genre < 3.5 ) mur *= mix( 1.0, 1.2, smoothstep( hgt - 0.14, hgt - 0.1, y ) );
  float relief = nue * ( 1.0 - m.x );
  vec3 volet = l2 < 0.36 ? vec3( 0.2, 0.115, 0.065 ) : ( l2 < 0.55 ? vec3( 0.1, 0.17, 0.12 ) : ( l2 < 0.74 ? vec3( 0.2, 0.26, 0.29 ) : ( l2 < 0.86 ? vec3( 0.27, 0.075, 0.05 ) : vec3( 0.36, 0.25, 0.15 ) ) ) );
  vec3 bois = vec3( 0.23, 0.165, 0.11 ) * ( 0.72 + 0.56 * pmbNoise( vec2( p.x * 5.6, p.y * 0.8 ) ) );
  // Planches debout de 16 cm.
  float lames = smoothstep( 0.4, 0.5, abs( fract( p.x / 0.16 ) - 0.5 ) ) * ( 1.0 - smoothstep( 0.02, 0.07, px ) );
  float baie = 0.0;
  float menuiserie = 0.0;
  float ferme = 0.0;
  float cadre = 0.0;
  float allume = 0.0;
  float fond = 1.0;
  float halo = 0.0;
  float boutique = 0.0;
  vec3 teinte = mix( vec3( 1.0, 0.55, 0.22 ), vec3( 1.0, 0.75, 0.42 ), l1 );
  if ( type == 2 ) {
    // Grange : grande porte à deux battants sous un linteau de chêne, bardage de bois au-dessus.
    float h = min( 3.2, eg - 0.3 );
    float a = min( 1.65, L * 0.32 );
    float x = u - L * 0.5;
    mur = mix( mur, bois * ( 1.0 - 0.5 * lames ), step( 0.4, l1 ) * smoothstep( -px, px, v - h - 0.32 ) );
    ferme = pmbBox( x, -a, a, px ) * pmbBox( v, -0.5, h, px );
    cadre = pmbBox( x, -a - 0.22, a + 0.22, px ) * pmbBox( v, h, h + 0.27, px );
    volet = mix( bois * 1.15, volet, step( 0.6, l2 ) );
    volet *= 1.0 - 0.75 * pmbBox( x, -0.02, 0.02, px ) - 0.5 * ( pmbBox( v, 0.62, 0.7, px ) + pmbBox( v, h - 0.6, h - 0.52, px ) );
  } else if ( type == 3 ) {
    // Pignon : une fenêtre de grenier.
    float x = u - L * 0.5;
    baie = L > 5.0 && l1 > 0.3 ? pmbBox( x, -0.32, 0.32, px ) * pmbBox( y, 0.7, 1.55, px ) : 0.0;
    cadre = L > 5.0 && l1 > 0.3 ? pmbBox( x, -0.46, 0.46, px ) * pmbBox( y, 0.58, 1.69, px ) - baie : 0.0;
    allume = step( 0.72, l1 );
    menuiserie = pmbBox( x, -0.03, 0.03, px );
  } else if ( type == 4 ) {
    // Clocher : abat-son en plein cintre sous la corniche.
    float x = abs( u - L * 0.5 );
    float bas = eg - 2.7;
    float arc = bas + 1.35 + sqrt( max( 0.0, 0.3 - x * x ) );
    float ouie = step( x, 0.55 ) * step( bas, v ) * step( v, arc );
    ferme = ouie;
    volet = vec3( 0.12, 0.1, 0.085 ) * ( 0.5 + 0.9 * step( 0.45, fract( v * 4.2 ) ) );
    cadre = step( x, 0.75 ) * step( bas - 0.18, v ) * step( v, arc + 0.2 ) * ( 1.0 - ouie );
    mur *= 1.0 + 0.3 * ( pmbBox( v, eg - 3.35, eg - 3.15, px ) + step( eg - 0.3, v ) );
  } else if ( genre > 3.5 ) {
    // Église : baies hautes en plein cintre, à peine éclairées ; porte sous son arc.
    if ( L > 2.4 && type > 0 ) {
      float n = max( 1.0, floor( L / 3.3 ) );
      float x = abs( ( fract( u / L * n ) - 0.5 ) * L / n );
      bool porte = type == 1 && floor( u / L * n ) == floor( n * 0.5 );
      float a = porte ? 0.7 : 0.38;
      float h0 = porte ? -0.2 : 1.7;
      float h1 = porte ? 2.0 : max( 2.4, min( 4.4, eg - 1.4 ) );
      float ouvert = step( x, a ) * step( h0, v ) * step( v, h1 + sqrt( max( 0.0, a * a - x * x ) ) );
      cadre = step( x, a + 0.2 ) * step( h0 - 0.14, v ) * step( v, h1 + sqrt( max( 0.0, ( a + 0.2 ) * ( a + 0.2 ) - x * x ) ) ) * ( 1.0 - ouvert );
      if ( porte ) ferme = ouvert; else baie = ouvert;
      allume = 0.4;
      teinte = mix( vec3( 1.0, 0.56, 0.2 ), vec3( 0.35, 0.5, 1.0 ), step( 0.55, pmbHash( floor( p * 3.4 ) ) ) * 0.6 );
    }
  } else if ( type > 0 && L > 1.9 ) {
    float n = max( 1.0, floor( ( L - 0.5 ) / 2.7 ) );
    float pas = L / n;
    float k = floor( u / pas );
    float x = u - ( k + 0.5 ) * pas;
    float ne = max( 1.0, floor( ( eg + 0.35 ) / 2.65 ) );
    float he = eg / ne;
    float e = clamp( floor( v / he ), 0.0, ne - 1.0 );
    float f = v - e * he;
    float t1 = pmbHash( vec2( k + lot * 640.0, e * 7.0 + float( type ) * 3.0 + 13.0 ) );
    float t2 = fract( t1 * 17.3 );
    float t3 = fract( t1 * 53.1 );
    float devant = step( -0.35, v );
    if ( type == 5 && e < 0.5 ) {
      // Commerce : devanture de bois peint, vitrine éclairée et son étal ; ni nom ni enseigne.
      float dv = pmbBox( u, 0.35, L - 0.35, px ) * pmbBox( abs( u - L * 0.5 ), -1.0, 4.4, px ) * pmbBox( v, -0.4, 2.75, px );
      float porte = pmbBox( u - L * 0.5, -0.5, 0.5, px );
      float g = abs( fract( u / 1.35 ) - 0.5 ) * 1.35;
      baie = dv * pmbBox( v, mix( 0.62, 0.35, porte ), 2.2, px ) * pmbBox( u, 0.55, L - 0.55, px ) * pmbBox( abs( u - L * 0.5 ), -1.0, 4.2, px );
      menuiserie = max( smoothstep( 0.62, 0.66, g ), 0.9 * ( pmbBox( u - L * 0.5, -0.56, -0.5, px ) + pmbBox( u - L * 0.5, 0.5, 0.56, px ) ) );
      volet = volet * 1.25 + 0.02;
      ferme = clamp( dv - baie, 0.0, 1.0 );
      vec2 casier = vec2( u / 0.34, v / 0.42 );
      float article = pmbHash( floor( casier ) + 3.0 );
      float net = 1.0 - smoothstep( 0.05, 0.2, px );
      float etal = step( fract( casier.y ), 0.35 + 0.5 * article ) * step( 0.12, fract( casier.x ) ) * step( v, 1.65 );
      // Fond de boutique sombre, lampe haute, étagères chargées : jamais un rectangle uni.
      fond = mix( 0.3, ( 0.12 + 0.5 * smoothstep( 0.9, 2.3, v ) ) * ( 1.0 - 0.6 * smoothstep( 0.1, 0.62, g ) ) + etal * ( 0.1 + 0.3 * article ), net );
      teinte = mix( vec3( 1.0, 0.62, 0.3 ), mix( vec3( 1.0, 0.36, 0.14 ), vec3( 0.7, 0.8, 0.42 ), fract( article * 7.0 ) ), 0.75 * net * etal );
      allume = 1.0;
      boutique = 1.0;
      halo = exp( -max( 0.0, abs( v - 1.4 ) - 0.8 ) * 2.2 ) * 0.5;
    } else if ( type == 1 && e < 0.5 && k == floor( l2 * n * 0.999 ) ) {
      // Porte de planches sous son linteau, un jour vitré en haut.
      ferme = pmbBox( x, -0.5, 0.5, px ) * pmbBox( v, -0.5, 2.05, px );
      cadre = pmbBox( x, -0.72, 0.72, px ) * pmbBox( v, -0.5, 2.3, px ) - ferme;
      baie = pmbBox( x, -0.24, 0.24, px ) * pmbBox( v, 1.5, 1.85, px );
      allume = step( 0.5, l1 );
    } else if ( t2 < ( type == 1 || type == 5 ? 0.93 : 0.66 ) && eg > 2.2 ) {
      float bas = e < 0.5 ? 0.95 : 0.8;
      float hb = min( bas + 1.22, he - 0.28 );
      float ouvert = pmbBox( x, -0.45, 0.45, px ) * pmbBox( f, bas, hb, px );
      cadre = pmbBox( x, -0.6, 0.6, px ) * ( pmbBox( f, hb, hb + 0.17, px ) + pmbBox( f, bas - 0.12, bas, px ) );
      float clos = step( 0.74, t3 );
      ferme = max( pmbBox( abs( x ), 0.46, 0.92, px ) * pmbBox( f, bas - 0.03, hb + 0.03, px ) * ( 1.0 - clos ), ouvert * clos );
      baie = ouvert * ( 1.0 - clos );
      menuiserie = max( pmbBox( x, -0.035, 0.035, px ), pmbBox( fract( ( f - bas ) / ( hb - bas ) * 2.0 ), 0.0, 0.07, px * 2.0 ) );
      allume = step( 0.5, fract( t1 * 7.7 + l1 ) );
      fond = 0.55 + 0.45 * smoothstep( bas, hb, f ) - 0.3 * step( 0.2, abs( x ) ) * step( 0.5, t3 );
      halo = allume * ( 1.0 - clos ) * exp( -length( vec2( max( 0.0, abs( x ) - 0.45 ), max( 0.0, abs( f - ( bas + hb ) * 0.5 ) - 0.6 ) ) ) * 3.6 ) * 0.4;
    }
    ferme *= devant;
  }
  cadre = clamp( cadre, 0.0, 1.0 );
  mur = mix( mur, l1 < 0.5 ? vec3( 0.55, 0.51, 0.44 ) : bois * 1.3, cadre );
  mur = mix( mur, volet * ( 1.0 - 0.45 * lames ), clamp( ferme, 0.0, 1.0 ) );
  mur = mix( mur, vec3( 0.42, 0.39, 0.34 ), baie * menuiserie );
  float vitre = baie * ( 1.0 - menuiserie );
  mur = mix( mur, mix( vec3( 0.02 ), vec3( 0.045, 0.045, 0.043 ) + boutique * 0.5 * teinte * fond, pmbJour ), vitre );
  // Éclaboussures au pied, ombre sous l'avancée du toit.
  mur *= 0.7 + 0.3 * smoothstep( -0.3, 0.9, v );
  if ( type > 0 && type != 3 ) mur *= 1.0 - 0.34 * smoothstep( eg - 0.8, eg, v );
  diffuseColor.rgb = mur * mix( 0.17, 1.0, pmbJour );
  // La lumière ne vient que des carreaux ; elle effleure l'encadrement.
  pmbFacadeEmit = teinte * ( vitre * allume * fond * mix( 1.25, 0.5, pmbJour ) + mur * halo * ( 1.0 - baie ) );
  // De jour, une devanture laisse voir l'étal derrière son reflet.
  pmbGlass = vitre * ( 1.0 - 0.7 * boutique * pmbJour );
  pmbGlassR0 = 0.07;
  roughnessFactor = mix( 0.93, 0.15, vitre );
  pmbSolN = pmbSolN * 0.3 + ( relief - 0.5 ) * nue * 0.05 * vec3( ax.x, 0.6, ax.y ) * ( 1.0 - smoothstep( 0.02, 0.08, px ) );
} else
#endif
`;

/** Toits : remplace la couleur posée par la matière des toits, avant ses salissures. */
export const MONTAGNE_TOIT = /* glsl */ `
#ifdef PMB_MONTAGNE
{
  int code = int( vPmbPan + 0.5 );
  int genre = code >> 21;
  float lot = float( code & 63 ) / 64.0;
  vec2 hd = normalize( vec2( -nW.z, nW.x ) + vec2( 1e-4 ) );
  float col = dot( q, hd );
  float monte = vPmbWorld.y / max( 0.25, sqrt( max( 0.0, 1.0 - nW.y * nW.y ) ) );
  float pxr = max( length( fwidth( vec2( col, monte ) ) ), 5e-4 );
  float net = 1.0 - smoothstep( 0.03, 0.12, pxr );
  vec3 c;
  if ( nW.y < 0.25 ) {
    // Rive et dessous du débord : planches.
    c = vec3( 0.17, 0.12, 0.08 ) * ( 0.75 + 0.5 * pmbNoise( vec2( col * 6.0, monte ) ) ) * ( nW.y < -0.1 ? 0.7 : 1.0 );
    roughnessFactor = 0.9;
  } else if ( genre == 2 ) {
    // Tôle nervurée brune ou grise, coulures de rouille.
    float onde = col / 0.2;
    c = lot < 0.62 ? vec3( 0.17, 0.09, 0.062 ) : vec3( 0.25, 0.26, 0.265 );
    c = mix( c, vec3( 0.27, 0.12, 0.055 ), 0.55 * smoothstep( 0.55, 0.85, pmbNoise( vec2( col * 1.7, monte * 0.16 ) + lot * 23.0 ) ) );
    c *= mix( 1.0, 0.72 + 0.56 * smoothstep( 0.1, 0.3, abs( fract( onde ) - 0.5 ) ), 1.0 - smoothstep( 0.2, 0.6, fwidth( onde ) ) );
    roughnessFactor = 0.62;
  } else {
    vec2 maille = genre == 0 ? vec2( 0.24, 0.17 ) : vec2( 0.25, 0.3 );
    float rang = floor( monte / maille.y );
    float a = col / maille.x + 0.5 * mod( rang, 2.0 );
    float ton = mix( 0.5, pmbHash( vec2( floor( a ), rang ) ), net );
    vec2 f = vec2( abs( fract( a ) - 0.5 ), fract( monte / maille.y ) );
    float joint = max( smoothstep( 0.42, 0.5, f.x ), 1.0 - smoothstep( 0.0, 0.16, f.y ) ) * net;
    c = genre == 0 ? mix( vec3( 0.105, 0.118, 0.14 ), vec3( 0.2, 0.215, 0.24 ), ton ) : mix( mix( vec3( 0.2, 0.17, 0.15 ), vec3( 0.29, 0.2, 0.15 ), fract( lot * 5.3 ) ), vec3( 0.33, 0.29, 0.26 ), 0.55 * ton );
    c *= 1.0 - 0.55 * joint;
    roughnessFactor = genre == 0 ? 0.55 : 0.85;
  }
  diffuseColor.rgb = c * ( 0.85 + 0.3 * pmbNoise( q * 0.6 ) ) * 1.25 * mix( 0.32, 1.0, pmbJour );
}
#endif
`;

/** Prés et grève : appelés par sol.ts (terrain et bas-côté). */
export const MONTAGNE_SOL = /* glsl */ `
#ifdef PMB_MONTAGNE
// Prés du plateau : parcelles inégales, les unes fauchées en andains, d'autres pâturées ou montées en herbe.
vec3 pmbPre( vec2 q ) {
  vec2 r = mat2( 0.83, 0.56, -0.56, 0.83 ) * q + 9.0 * ( pmbNoise( q * 0.011 ) - 0.5 );
  vec2 id = floor( r / vec2( 118.0, 74.0 ) );
  vec2 b = abs( fract( r / vec2( 118.0, 74.0 ) ) - 0.5 );
  float h = pmbHash( id + 4.0 );
  float andain = r.y / 3.4;
  float raie = mix( smoothstep( 0.28, 0.5, abs( fract( andain ) - 0.5 ) * 2.0 ), 0.5, smoothstep( 0.25, 0.7, fwidth( andain ) ) );
  // Touffes, fleurs et passages de bêtes : jamais un aplat.
  float touffe = pmbNoise( q * 0.55 + h * 40.0 ) * 0.5 + pmbNoise( q * 1.9 ) * 0.3 + pmbNoise( q * 0.09 ) * 0.2;
  vec3 c = h < 0.42 ? mix( vec3( 1.75, 1.36, 0.82 ), vec3( 1.05, 1.08, 0.68 ), raie ) : ( h < 0.7 ? vec3( 0.88, 0.98, 0.9 ) : vec3( 1.3, 1.1, 0.7 ) );
  c *= mix( vec3( 0.66, 0.74, 0.78 ), vec3( 1.3, 1.22, 1.04 ), smoothstep( 0.3, 0.7, touffe ) );
  // Limite de parcelle : une bande d'herbe haute.
  float haie = smoothstep( 0.478, 0.492, max( b.x, b.y ) );
  return mix( c, vec3( 0.72, 0.84, 0.62 ), 0.7 * haie );
}
// Galets de la grève : x, ton ; y, creux entre deux galets.
vec2 pmbGalets( vec2 q, float px ) {
  vec2 a = q * 5.5 + 1.9 * vec2( pmbNoise( q * 2.3 ), pmbNoise( q * 2.3 + 19.0 ) );
  float net = 1.0 - smoothstep( 0.04, 0.16, px );
  vec2 f = fract( a ) - 0.5;
  vec2 o = 0.28 * ( vec2( pmbHash( floor( a ) ), pmbHash( floor( a ) + 31.0 ) ) - 0.5 );
  float gros = pmbNoise( q * 0.8 + 3.0 );
  return mix( vec2( 0.5, 0.35 ), vec2( pmbHash( floor( a ) + 7.0 ), smoothstep( 0.28, 0.5, length( f - o ) ) ), net * ( 0.6 + 0.4 * gros ) );
}
#endif
`;

/** Versants raides : touffes d'herbe, éboulis et bancs de roche au lieu d'une terre unie. */
export const MONTAGNE_VERSANT = /* glsl */ `
#ifdef PMB_MONTAGNE
if ( dirtM > 0.0 && up < 0.93 ) {
  float px2 = max( length( fwidth( pr ) ), 5e-4 );
  float a = pmbNoise( pr * 0.21 + 3.0 );
  float b = pmbNoise( pr * 0.83 + 11.0 );
  float c = mix( 0.5, pmbNoise( pr * 4.1 ), 1.0 - smoothstep( 0.1, 0.5, px2 ) );
  vec2 g = pmbGalets( pr * 0.55, px2 * 0.55 );
  vec3 pierre = lum * mix( vec3( 1.25, 1.18, 1.06 ), vec3( 2.2, 2.05, 1.78 ), g.x ) * ( 1.0 - 0.34 * g.y ) * ( 0.5 + t.a );
  dirt = mix( dirt * ( 0.75 + 0.5 * c ), pierre, 0.72 * smoothstep( 0.56, 0.7, a * 0.6 + b * 0.4 ) );
  vec3 herbe = base * mix( vec3( 0.86, 0.9, 0.7 ), vec3( 1.5, 1.24, 0.72 ), c ) * ( 0.45 + 1.1 * t.b );
  dirt = mix( dirt, herbe, smoothstep( 0.42, 0.56, 0.45 * ( 1.0 - a ) + 0.3 * b + 0.25 * c + 0.1 * ( up - 0.8 ) * 5.0 ) );
}
#endif
`;

/** Grève au ras de l'eau, au bout du dessin du terrain (variables : q, px, macro, lum, t, rockM). */
export const MONTAGNE_GREVE = /* glsl */ `
#ifdef PMB_MONTAGNE
{
  float haut = 3.0 - 6.0 * vPmbRive;
  float greve = ( 1.0 - smoothstep( 1.0, 2.0, haut + 0.7 * ( macro - 0.5 ) ) );
  if ( greve > 0.0 ) {
    vec2 g = pmbGalets( q, px );
    float banc = pmbNoise( q * 0.31 + 8.0 );
    vec3 galet = lum * mix( vec3( 1.5, 1.34, 1.1 ), vec3( 3.5, 2.95, 2.15 ), 0.65 * g.x + 0.35 * banc ) * ( 1.0 - 0.6 * g.y ) * ( 0.55 + 0.9 * t.a );
    // L'herbe descend sur la grève par langues ; une laisse de brindilles sombres au plus haut de l'eau.
    greve *= 1.0 - 0.92 * smoothstep( 0.46, 0.58, 0.7 * pmbNoise( q * 0.17 + 21.0 ) + 0.3 * pmbNoise( q * 0.9 ) ) * smoothstep( 0.05, 0.5, haut );
    galet *= 1.0 - 0.45 * smoothstep( 0.07, 0.0, abs( haut - 0.33 - 0.12 * banc ) );
    galet = mix( galet * vec3( 0.4, 0.42, 0.45 ), galet, smoothstep( 0.02, 0.3, haut + 0.16 * pmbNoise( q * 0.6 ) ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, galet, greve );
    roughnessFactor = mix( roughnessFactor, mix( 0.45, 0.95, smoothstep( 0.0, 0.3, haut ) ), greve );
    rockM = max( rockM, 0.6 * greve );
  }
}
#endif
`;

/** Relief lointain (decor.ts) : forêt jusqu'à la limite des arbres, alpages, falaises claires, neige des crêtes, jour et nuit. */
export const MONTAGNE_LOINTAIN = /* glsl */ `
        {
          vec3 terrain = cameraPosition - vViewPosition * mat3( viewMatrix );
          vec3 normale = normal * mat3( viewMatrix );
          vec2 q = mat2( 0.8, 0.6, -0.6, 0.8 ) * terrain.xz;
          float m1 = pmbNoise( q * 0.0021 + terrain.y * 0.0011 );
          float m2 = pmbNoise( vec2( q.x * 0.011 + terrain.y * 0.004, q.y * 0.011 - terrain.y * 0.006 ) );
          float m3 = pmbNoise( vec2( q.x * 0.034, terrain.y * 0.03 + q.y * 0.012 ) );
          float cran = 0.5 * m1 + 0.3 * m2 + 0.2 * m3 - 0.5;
          float haut = terrain.y + 420.0 * cran;
          float raide = 1.0 - smoothstep( 0.72, 0.93, normale.y + 0.3 * cran );
          float alpage = smoothstep( 1120.0, 1330.0, haut );
          float falaise = smoothstep( 1230.0, 1560.0, haut + 420.0 * raide ) * smoothstep( 0.12, 0.6, raide + 0.35 * smoothstep( 1500.0, 1900.0, haut ) );
          float neige = smoothstep( 1560.0, 1860.0, haut ) * ( 1.0 - 0.75 * smoothstep( 0.35, 0.9, raide + 0.3 * m3 ) );
          vec3 c = outgoingLight;
          vec3 eclat = lumiereNue / max( diffuse, vec3( 1e-3 ) );
          c = mix( c, eclat * vec3( 0.17, 0.19, 0.075 ) * ( 0.7 + 0.6 * m2 ), alpage * uDay );
          c = mix( c, eclat * vec3( 0.47, 0.42, 0.35 ) * ( 0.45 + 0.6 * m3 + 0.35 * m2 ), falaise * mix( 0.5, 1.0, uDay ) );
          c = mix( c, eclat * vec3( 0.84, 0.88, 0.95 ) * ( 0.82 + 0.3 * m2 ), neige * mix( 0.3, 1.0, uDay ) );
          outgoingLight = c;
        }
`;
