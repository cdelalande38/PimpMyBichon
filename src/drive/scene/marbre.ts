// Marbre roman : blanc, assises grises, et arcatures aveugles à losanges. Suite des styles du bâti de pierre
// (pierre.ts), dans son nuanceur et avec ses variables. Aucune ville n'est nommée ici.

/** Styles, mêmes numéros que STYLES de tools/maps/volumes.mjs. */
export const STYLES_MARBRE = { marbre: 26, arcature: 27 } as const;
const st = STYLES_MARBRE;

/** Dans la suite des « else if » de PIERRE_FRAGMENT. */
export const MARBRE_BRANCHE = /* glsl */ `
  else if ( style == ${st.marbre} || style == ${st.arcature} ) {
    // Mètres depuis le pied : v est déjà en mètres sur un mur nu, en étages sous une arcature.
    float parV = length( vec2( dFdx( vPmbWorld.y ), dFdy( vPmbWorld.y ) ) ) / max( length( vec2( dFdx( q.y ), dFdy( q.y ) ) ), 1e-5 );
    float y = style == ${st.arcature} ? fract( q.y ) * parV : q.y;
    float net = 1.0 - smoothstep( 0.1, 0.45, px );
    // Une assise grise toutes les cinq, des blocs inégaux, des coulures.
    float assise = floor( y / 0.42 );
    t *= 1.0 - ( mod( assise, 5.0 ) == 3.0 ? 0.3 : 0.0 ) * ( 0.35 + 0.65 * net );
    t *= 1.0 - 0.16 * net * ( 1.0 - pmbBox( fract( y / 0.42 ), 0.06, 0.94, px / 0.42 ) );
    t *= 0.86 + 0.24 * pmbNoise( vPmbWorld.xz * 0.5 + vPmbWorld.y * vec2( 0.35, 0.2 ) );
    if ( style == ${st.arcature} ) {
      vec2 sol = vec2( dot( dFdx( vPmbWorld ).xz, vec2( -nW.z, nW.x ) ), dot( dFdy( vPmbWorld ).xz, vec2( -nW.z, nW.x ) ) );
      vec2 taille = vec2( length( sol ) / max( length( vec2( dFdx( q.x ), dFdy( q.x ) ) ), 1e-5 ), parV );
      float x = ( fract( q.x ) - 0.5 ) * taille.x;
      float r = 0.5 * taille.x - 0.3;
      float nais = taille.y - r - 0.9;
      vec2 e = vec2( x, max( y - nais, 0.0 ) );
      float arc = r - length( e );
      float champ = clamp( arc / px + 0.5, 0.0, 1.0 );
      // Champ en retrait : ombre portée de l'arc et de la demi-colonne, claveaux gris et blancs.
      t *= 1.0 - champ * ( 0.16 + 0.26 * ( 1.0 - smoothstep( 0.0, 0.35, arc ) ) );
      float bande = clamp( ( arc + 0.34 ) / px + 0.5, 0.0, 1.0 ) * ( 1.0 - champ );
      float tour = floor( atan( e.y, x ) * 14.0 / 3.14159 );
      t *= 1.0 + bande * ( y > nais ? ( mod( tour, 2.0 ) < 0.5 ? 0.16 : -0.3 * net ) : 0.2 );
      // Losange incrusté sous la clef, une travée sur deux ; fente vitrée au milieu des autres.
      float pair = mod( floor( q.x ), 2.0 );
      vec2 k = vec2( x, y - nais + 0.1 * r );
      float los = 0.62 * r - abs( k.x ) - abs( k.y );
      float dans = pair * clamp( los / px + 0.5, 0.0, 1.0 );
      t *= 1.0 - dans * ( los < 0.16 * r ? 0.5 : los < 0.3 * r ? 0.0 : 0.38 );
      float fente = ( 1.0 - pair ) * pmbBox( x, -0.17 * r - 0.1, 0.17 * r + 0.1, px ) * pmbBox( y + x * x * 1.6, 0.36 * nais, 0.92 * nais, px );
      t = mix( t, vec3( 0.03, 0.028, 0.026 ), fente );
      lum += vec3( 1.0, 0.6, 0.28 ) * fente * 0.16;
      // Corniche entre deux rangs et son ombre.
      float haut = taille.y - y;
      t *= 1.0 + 0.16 * pmbBox( haut, -1.0, 0.34, px ) - 0.42 * pmbBox( haut, 0.34, 0.52, px );
    }
    roughnessFactor = 0.6;
    // Projecteurs blancs, posés au pied : le marbre reste blanc à côté des façades dorées.
    lum += t * mix( vec3( 1.0, 0.8, 0.56 ), vec3( 1.0, 0.9, 0.74 ), exp( -y / 9.0 ) ) * eclat * ( 0.66 + 0.34 * dot( nW, vec3( 0.52, 0.0, 0.85 ) ) ) * mix( 0.3, 1.0, mur ) * mix( 0.5, 1.0, exp( -y / 11.0 ) ) * 0.72;
    eclat = 0.0;
  }
`;
