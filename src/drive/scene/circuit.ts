// Piste fermée (route.json, « modeles.bord »: « piste ») : dessin de ses abords. L'accotement porte dans sa teinte la
// nature du sol (tools/maps/vibreurs.mjs : rouge vibreur, vert graviers, bleu bitume peint) ; tribunes, grillages, pneus,
// bandes de motifs et stands sont des styles de plus du rôle « neon » (tools/maps/tribunes.mjs, rangs de STYLES dans
// neons.mjs). Ce qui bouge suit `pmbVent`, arrêté en économie et avec « moins de mouvement ».

export const PISTE_VERTEX_HEAD = /* glsl */ `
#ifdef PMB_PISTE_BORD
attribute vec4 color;
varying vec3 vPmbPiste;
#endif
`;

export const PISTE_VERTEX = /* glsl */ `
#ifdef PMB_PISTE_BORD
  vPmbPiste = color.rgb;
#endif
`;

export const PISTE_FRAGMENT_HEAD = /* glsl */ `
#ifdef PMB_PISTE_BORD
varying vec3 vPmbPiste;
#endif
`;

/** Accotement d'une piste, à la place des gravillons et de l'herbe des routes (sol.ts : q, px, d, w, lum en place). */
export const PISTE_BORD = /* glsl */ `
      vec4 t = pmbSolTex( pmbSolTerrain, q, pmbSolTuiles.z );
      vec4 g = pmbSolTex( pmbSolEnrobe, q, pmbSolTuiles.x );
      float s = vPmbRoad.x;
      // Les lampadaires éclairent fort l'accotement sombre des routes : peintures et graviers clairs s'y accordent la nuit.
      float clair = mix( 0.26, 1.0, pmbJour );
      vec3 herbe = pmbPrairie * ( 0.5 + 1.0 * t.b ) * ( 0.93 + 0.14 * step( 0.5, fract( s / 9.0 ) ) );
      if ( pmbJour > 0.0 ) herbe = mix( herbe, herbe * pmbDayGrass( q ), pmbJour );
      herbe *= pmbBrins( q, px );
      // Graviers ratissés le long de la piste, grain fin de près.
      float rateau = 0.9 + 0.1 * sin( d * 21.0 + 2.0 * pmbNoise( q * 0.5 ) ) * ( 1.0 - smoothstep( 0.05, 0.2, px ) );
      vec3 graviers = vec3( 0.47, 0.41, 0.33 ) * clair * ( 0.45 + 1.1 * g.b ) * rateau * ( 0.86 + 0.28 * pmbNoise( q * 0.27 ) );
      // Bitume peint : bandes en biais usées par les pneus, sur un enrobé clair.
      vec3 enrobe = vec3( 0.115, 0.118, 0.125 ) * mix( 0.5, 1.0, pmbJour ) * ( 0.4 + 1.2 * g.b );
      float usure = 0.55 + 0.45 * smoothstep( 0.25, 0.6, pmbNoise( q * vec2( 0.9, 0.7 ) ) * 0.7 + g.b * 0.3 );
      float wb = max( w * 1.5, 0.02 );
      float biais = mod( s + 0.9 * d, 5.0 );
      vec3 bitume = mix( enrobe, vec3( 0.02, 0.16, 0.42 ) * clair, usure * pmbBox( biais, 0.0, 2.1, wb ) * smoothstep( 1.5, 1.6, d ) );
      bitume = mix( bitume, vec3( 0.62 ) * clair, usure * pmbBox( biais, 2.1, 2.4, wb ) * smoothstep( 1.5, 1.6, d ) );
      vec3 sol = mix( mix( herbe, graviers, smoothstep( 0.35, 0.65, vPmbPiste.g ) ), bitume, smoothstep( 0.35, 0.65, vPmbPiste.b ) );
      // Lisière d'enrobé sous la ligne blanche.
      float lisiere = 1.0 - smoothstep( 0.3, 0.42, d + 0.22 * ( pmbNoise( q * 1.9 ) - 0.5 ) );
      sol = mix( sol, enrobe, lisiere );
      float rugueux = mix( 0.95, 0.8, max( lisiere, vPmbPiste.b ) );
      // Vibreur : blocs rouges et blancs de 1,2 m, crantés, noircis de gomme.
      float large = 1.25 * vPmbPiste.r;
      float vib = pmbBox( d, -0.05, large, w ) * step( 0.1, vPmbPiste.r );
      float bloc = pmbBox( mod( s, 2.4 ), 0.0, 1.2, max( fwidth( s ), 0.02 ) );
      bloc = mix( bloc, 0.5, smoothstep( 0.7, 1.6, fwidth( s ) ) );
      float cran = 1.0 - 0.26 * smoothstep( 0.55, 0.9, sin( s * 31.4 ) ) * ( 1.0 - smoothstep( 0.02, 0.08, fwidth( s ) ) );
      vec3 peinture = mix( vec3( 0.66, 0.65, 0.62 ), vec3( 0.55, 0.018, 0.014 ), bloc ) * clair * cran;
      peinture *= 0.62 + 0.38 * smoothstep( 0.2, 0.55, pmbNoise( vec2( s * 0.35, d * 3.0 ) ) + 0.35 * d );
      diffuseColor.rgb = mix( sol, peinture, vib );
      roughnessFactor = mix( rugueux, 0.55, vib );
      vec2 n = ( mix( t.xy, g.xy, max( vPmbPiste.g, vPmbPiste.b ) ) - 0.5 ) * 2.0;
      pmbSolN = vec3( n.x, 0.0, n.y ) * mix( 0.35, 0.1, max( vib, vPmbPiste.b ) ) * reliefNear;
`;

/** Styles 6 à 12 du rôle « neon » (villeNeon.ts : code, style, variante, c, q en place). */
export const CIRCUIT_STYLES = /* glsl */ `
#ifdef PMB_PISTE
  else if ( style == 6 ) {
    // Foule d'un rang, un siège tous les 52 cm ; sous les pieds, la contremarche.
    float px = max( fwidth( q.x ), 0.002 );
    float py = max( fwidth( q.y ), 0.002 );
    float siege = floor( q.x / 0.52 );
    float x = q.x - ( siege + 0.5 ) * 0.52;
    float h = pmbHash( vec2( siege, 3.0 ) );
    float h2 = fract( h * 17.3 );
    float h3 = fract( h * 71.9 );
    float loin = smoothstep( 0.1, 0.3, px );
    // Une travée d'escalier tous les 11 m, quelques places vides.
    float assis = step( 0.13, h ) * step( 1.1, mod( q.x, 11.0 ) );
    float saut = 0.07 * max( 0.0, sin( pmbVent * ( 1.6 + h3 ) * 2.2 + h * 40.0 ) ) * step( 0.55, h2 );
    float corps = pmbBox( x, -0.19, 0.19, px ) * ( 1.0 - smoothstep( 0.0, py, q.y - 0.9 - saut - 0.12 * h3 ) );
    float tete = 1.0 - smoothstep( 0.095, 0.095 + px, length( vec2( x, ( q.y - 1.09 - saut - 0.12 * h3 ) * 0.86 ) ) );
    float bras = step( 0.8, h2 ) * pmbBox( abs( x ), 0.17, 0.23, px ) * step( q.y, 1.3 );
    float dossier = pmbBox( x, -0.22, 0.22, px ) * step( q.y, 0.42 );
    float plein = mix( max( assis * max( corps, max( tete, bras ) ), dossier ), step( q.y, 0.95 + 0.15 * pmbNoise( vec2( q.x * 0.9, 1.0 ) ) ), loin );
    if ( q.y > 0.0 && plein < 0.5 ) discard;
    vec3 habit = h2 < 0.24 ? vec3( 0.55, 0.03, 0.03 ) : ( h2 < 0.42 ? vec3( 0.04, 0.09, 0.3 ) : ( h2 < 0.58 ? vec3( 0.55, 0.54, 0.5 ) : ( h2 < 0.72 ? vec3( 0.6, 0.36, 0.03 ) : vec3( 0.05, 0.055, 0.065 ) ) ) );
    vec3 peau = mix( vec3( 0.42, 0.24, 0.16 ), vec3( 0.13, 0.065, 0.04 ), step( 0.7, h3 ) );
    vec3 col = mix( c * 0.55, habit, assis * step( 0.3, q.y ) );
    col = mix( col, peau, assis * max( tete, bras * step( 0.95, q.y ) ) );
    col = mix( col, vec3( 0.19, 0.17, 0.17 ), 0.65 * loin );
    if ( q.y < 0.0 ) col = vec3( 0.2 );
    diffuseColor.rgb = col;
    // Projecteurs sous les toits, et de loin en loin l'éclair d'une photo.
    float flash = step( 0.9988, pmbHash( vec2( siege + q.x * 0.0, floor( pmbVent * 5.0 ) + h * 300.0 ) ) ) * step( 0.9, q.y );
    pmbFacadeEmit = col * 0.42 + vec3( 5.0 ) * flash * tete * ( 1.0 - pmbJour );
    roughnessFactor = 0.9;
  } else if ( style == 7 ) {
    // Grillage : mailles en losange de près, un voile tramé de loin ; poteaux et câbles pleins.
    vec2 f = fwidth( q );
    float px = max( max( f.x, f.y ), 0.001 );
    vec2 m = abs( fract( vec2( q.x + q.y, q.x - q.y ) * 7.0 ) - 0.5 );
    float fil = 1.0 - smoothstep( 0.03, 0.03 + px * 7.0, min( m.x, m.y ) );
    float voile = mix( fil, 0.2, smoothstep( 0.012, 0.03, px ) );
    float mat = pmbBox( mod( q.x + 2.0, 4.0 ), 1.94, 2.06, px ) + pmbBox( q.y, 3.28, 3.36, px ) + pmbBox( q.y, 1.66, 1.72, px );
    float trame = fract( 52.982 * fract( dot( gl_FragCoord.xy, vec2( 0.06711, 0.00584 ) ) ) );
    if ( max( voile, min( mat, 1.0 ) ) <= trame ) discard;
    diffuseColor.rgb = c * mix( 0.4, 0.8, pmbJour );
    roughnessFactor = 0.5;
  } else if ( style == 8 ) {
    float px = max( fwidth( q.x ), 0.004 );
    vec3 clair = vec3( 0.78, 0.77, 0.73 );
    float k = 0.0;
    if ( variante == 0 ) k = pmbBox( mod( q.x + abs( q.y - 0.8 ), 1.9 ), 0.0, 0.8, px );
    else if ( variante == 1 ) k = abs( step( 0.5, fract( q.x / 1.2 ) ) - step( 0.5, fract( q.y / 1.2 + 0.08 ) ) );
    else if ( variante == 2 ) k = pmbBox( mod( q.x - q.y * 0.9, 6.0 ), 0.0, 0.5, px ) + pmbBox( mod( q.x - q.y * 0.9, 6.0 ), 1.0, 2.6, px );
    else if ( variante == 3 ) { float v = q.y - 0.8 - 0.32 * sin( q.x * 0.9 ); k = pmbBox( v, -0.16, 0.16, 0.03 ) + pmbBox( v, 0.34, 0.44, 0.03 ); }
    k = mix( clamp( k, 0.0, 1.0 ), 0.4, smoothstep( 0.5, 1.4, px ) );
    vec3 col = mix( c, clair, k );
    if ( variante >= 4 ) {
      // Panneau de distance : une à trois barres noires en biais.
      float barre = 0.0;
      for ( int i = 0; i < variante - 3; i ++ ) barre += pmbBox( q.y - 0.28 * q.x - 0.16 - 0.24 * float( i ), 0.0, 0.13, 0.015 );
      col = mix( clair, vec3( 0.012 ), clamp( barre, 0.0, 1.0 ) * pmbBox( q.x, 0.08, 0.92, 0.015 ) );
      col = mix( vec3( 0.6, 0.02, 0.02 ), col, pmbBox( q.x, 0.04, 0.96, 0.01 ) * pmbBox( q.y, 0.03, 0.97, 0.01 ) );
    }
    diffuseColor.rgb = col * ( 0.86 + 0.14 * pmbNoise( q * 1.7 ) );
    pmbFacadeEmit = diffuseColor.rgb * ( variante >= 4 ? 0.3 : 0.09 );
    roughnessFactor = 0.5;
  } else if ( style == 9 ) {
    // Mur de pneus : piles de quatre, une bande transporteuse peinte par pans de 2,4 m.
    float px = max( fwidth( q.x ), 0.003 );
    float fin = 1.0 - smoothstep( 0.08, 0.3, px );
    float x = fract( q.x / 0.62 ) * 2.0 - 1.0;
    float bloc = mix( pmbBox( mod( q.x, 4.8 ), 0.0, 2.4, px ), 0.5, smoothstep( 1.0, 2.4, px ) );
    vec3 peint = mix( vec3( 0.62, 0.61, 0.58 ), c, bloc );
    if ( variante == 1 ) {
      float r = length( vec2( x, ( q.y / 0.75 ) * 2.0 - 1.0 ) );
      diffuseColor.rgb = mix( vec3( 0.03 ), mix( vec3( 0.012 ), peint * 0.8, smoothstep( 0.42, 0.5, r ) * ( 1.0 - smoothstep( 0.92, 1.0, r ) ) ), max( fin, 0.4 ) );
    } else {
      float rond = sqrt( max( 0.0, 1.0 - x * x ) );
      float joint = smoothstep( 0.0, 0.16, abs( fract( q.y / 0.268 ) - 0.5 ) * 2.0 * -1.0 + 1.0 );
      diffuseColor.rgb = peint * mix( 0.62, ( 0.25 + 0.75 * rond ) * ( 0.35 + 0.65 * joint ), fin ) * ( 0.8 + 0.3 * pmbNoise( q * 2.1 ) );
    }
    roughnessFactor = 0.8;
  } else if ( style == 10 ) {
    float px = max( fwidth( q.x ), 0.004 );
    float py = max( fwidth( q.y ), 0.004 );
    if ( variante == 0 ) {
      // Garages : porte de 4,6 m sur 3,2 m, un sur cinq fermé, atelier éclairé derrière.
      float n = floor( q.x / 5.5 );
      float x = q.x - n * 5.5;
      float h = pmbHash( vec2( n, 5.0 ) );
      float porte = pmbBox( x, 0.45, 5.05, px ) * step( q.y, 3.2 );
      float ouvert = step( 0.2, h );
      float fond = pmbBox( x, 1.1, 4.4, 0.05 ) * pmbBox( q.y, 0.7, 2.6, 0.05 );
      float outils = step( 0.45, pmbHash( floor( vec2( x * 4.0, q.y * 5.0 ) ) + n * 7.0 ) );
      vec3 atelier = vec3( 1.0, 0.95, 0.84 ) * ( 0.28 + 0.34 * smoothstep( 0.4, 3.0, q.y ) ) * mix( 0.72, mix( 0.85, 1.25, outils ), fond );
      atelier += vec3( 1.0 ) * pmbBox( q.y, 2.95, 3.06, py ) * pmbBox( abs( x - 2.75 ), 0.4, 1.9, px );
      atelier = mix( atelier, vec3( 0.02 ), 0.8 * pmbBox( x, 1.4, 4.1, 0.08 ) * smoothstep( 0.0, 0.05, 0.62 + 0.5 * ( 1.0 - pow( abs( x - 2.75 ) / 1.35, 3.0 ) ) - q.y ) );
      vec3 volet = vec3( 0.5 ) * ( 0.75 + 0.25 * step( 0.5, fract( q.y * 5.0 ) ) );
      vec3 teinte = 0.42 + 0.4 * cos( 6.28 * ( fract( h * 9.7 ) + vec3( 0.0, 0.33, 0.67 ) ) );
      vec3 mur = q.y > 3.45 ? teinte * 0.8 : vec3( 0.62, 0.63, 0.64 );
      diffuseColor.rgb = mix( mur, mix( volet, vec3( 0.05 ), ouvert ), porte );
      pmbFacadeEmit = mix( mur * 0.14, atelier * ouvert, porte );
    } else if ( variante == 3 ) {
      // Toile de tente, une lampe dedans ; couture au milieu.
      float lampe = 0.12 + 0.5 * exp( -4.0 * dot( q - vec2( 0.5, 0.3 ), q - vec2( 0.5, 0.3 ) ) );
      diffuseColor.rgb = c * ( 1.0 - 0.3 * pmbBox( q.x, 0.49, 0.51, 0.02 ) );
      pmbFacadeEmit = ( c * 0.7 + vec3( 0.18, 0.09, 0.03 ) ) * lampe * step( 0.35, fract( c.r * 37.0 + c.b * 11.0 + floor( vPmbWorld.x * 0.2 ) * 0.37 ) );
    } else {
      // Salons (1) et vigie (2) : verre du sol au plafond, montants, silhouettes.
      float trame = variante == 2 ? 1.55 : 2.75;
      float haut = variante == 2 ? 3.7 : 3.1;
      float x = mod( q.x, trame );
      float vitre = pmbBox( x, 0.07, trame - 0.07, px ) * pmbBox( q.y, 0.5, haut, py );
      float h = pmbHash( vec2( floor( q.x / trame ), 9.0 ) );
      float gens = step( 0.4, h ) * ( 1.0 - smoothstep( 0.2, 0.24, length( vec2( x - trame * 0.5, ( q.y - 1.25 ) * 0.34 ) ) ) );
      vec3 salon = mix( vec3( 1.0, 0.74, 0.44 ), vec3( 0.5, 0.85, 1.0 ), variante == 2 ? 0.75 : 0.0 ) * ( 0.3 + 0.35 * smoothstep( 1.4, haut, q.y ) ) * ( 0.75 + 0.5 * fract( h * 7.0 ) );
      diffuseColor.rgb = mix( c * 0.9, vec3( 0.05, 0.07, 0.09 ), vitre );
      pmbFacadeEmit = mix( c * 0.1, salon * ( 1.0 - 0.85 * gens ), vitre );
      pmbGlass = vitre;
      pmbGlassR0 = 0.08;
    }
    roughnessFactor = 0.5;
  } else if ( style == 11 ) {
    // Guirlande : ampoules tous les 60 cm sous un fil.
    float px = max( fwidth( q.x ), 0.002 );
    float x = ( fract( q.x / 0.6 ) - 0.5 ) * 0.6;
    float ampoule = 1.0 - smoothstep( 0.05, 0.05 + px, length( vec2( x, ( q.y - 0.4 ) * 0.24 ) ) );
    float fil = pmbBox( q.y, 0.78, 0.86, 0.05 );
    if ( max( ampoule, fil ) < 0.4 ) discard;
    diffuseColor.rgb = mix( vec3( 0.02 ), c, ampoule );
    pmbFacadeEmit = c * 2.4 * ampoule;
  } else if ( style == 12 ) {
    // Lisière au second plan : trois rideaux de sapins et de hêtres découpés dans la même paroi.
    float dessus = 0.0;
    float ombre = 0.4;
    for ( int i = 0; i < 3; i ++ ) {
      float f = float( i );
      float pas = 3.1 + 0.8 * f;
      float k = q.x / pas + 0.37 * f;
      float h = pmbHash( vec2( floor( k ), 11.0 + f ) );
      float haut = ( 15.5 - 2.4 * f ) * ( 0.62 + 0.38 * h );
      float x = ( fract( k ) - 0.5 - 0.3 * ( fract( h * 9.1 ) - 0.5 ) ) * pas;
      float y = q.y / haut;
      float touffe = pmbNoise( q * vec2( 1.7, 2.3 ) + f * 7.0 );
      float sapin = 2.1 * ( 1.0 - y ) * ( 0.62 + 0.38 * ( 1.0 - fract( q.y * 0.62 + h ) ) ) + 0.3 * ( touffe - 0.5 );
      float hetre = 2.5 * sqrt( max( 0.0, 1.0 - 1.9 * ( y - 0.52 ) * ( y - 0.52 ) / 0.42 ) ) * step( y, 0.99 ) + 0.9 * ( touffe - 0.5 );
      float large = pmbNoise( vec2( q.x * 0.021, 2.0 ) ) > 0.56 ? hetre : sapin;
      if ( y < 1.0 && abs( x ) < large ) {
        dessus = 1.0;
        ombre = ( 0.5 + 0.25 * f ) * ( 0.3 + 0.7 * y ) * ( 0.62 + 0.76 * touffe );
      }
    }
    if ( q.y < 3.2 + 1.6 * pmbNoise( vec2( q.x * 0.8, 1.0 ) ) ) { if ( dessus < 0.5 ) ombre = 0.13; dessus = 1.0; }
    if ( dessus < 0.5 ) discard;
    diffuseColor.rgb = c * ombre;
    roughnessFactor = 1.0;
  }
#endif
`;
