// Ville en gradins au bord de la mer : façades claires à persiennes, tours à balcons filants, murs de soutènement et
// balustrades. Suite des styles du bâti de pierre (pierre.ts), dans son nuanceur et avec ses variables. Aucune ville
// n'est nommée ici.

/** Styles, mêmes numéros que STYLES de tools/maps/volumes.mjs. */
export const STYLES_RIVIERA = { soutenement: 30, balustre: 31 } as const;
const st = STYLES_RIVIERA;

/** Immeubles (tools/maps/immeubles.mjs, `riviera`) : le bleu de la teinte vaut 12 ou 243, et 5 ou 250 pour une tour. */
export const EST_RIVIERA = 'abs( abs( don.b - 0.5 ) - 0.453 ) < 0.012';
export const EST_TOUR = 'abs( abs( vPmbTeinte.b - 0.5 ) - 0.4804 ) < 0.012';

/** Couleur du mur, sur le modèle de BALCONS (tours.ts). */
export const RIVIERA = /* glsl */ `
      if ( riviera ) {
        // Crème, blanc cassé, jaune pâle, ocre clair, rose, abricot.
        float d = fract( graine * 9.7 );
        creme = d < 0.28 ? vec3( 0.7, 0.6, 0.44 ) : d < 0.46 ? vec3( 0.69, 0.65, 0.56 ) : d < 0.64 ? vec3( 0.72, 0.56, 0.3 ) : d < 0.76 ? vec3( 0.64, 0.42, 0.2 ) : d < 0.9 ? vec3( 0.68, 0.42, 0.34 ) : vec3( 0.7, 0.45, 0.26 );
        // La nuit, un enduit clair sous un réverbère brûlait l'image.
        creme *= mix( 0.6, 1.0, pmbJour );
      }
`;

/** Persiennes : vert d'eau, gris bleu, blanc, vert sombre. */
export const RIVIERA_VOLETS = 'if ( riviera ) { float v = fract( graine * 5.1 ); peint = v < 0.36 ? vec3( 0.13, 0.23, 0.19 ) : v < 0.6 ? vec3( 0.2, 0.26, 0.31 ) : v < 0.82 ? vec3( 0.5, 0.49, 0.45 ) : vec3( 0.045, 0.11, 0.075 ); }';

/** Sous le seuil, quand la rue descend : assises de pierre, jamais un bandeau nu. @param teinte du mur @param u mètres le long du mur */
const SOUBASSEMENT = (teinte: string, u: string): string => /* glsl */ `if ( q.y < 0.0 ) {
      float rang = floor( q.y / 0.55 );
      float bloc = ${u} / 1.3 + 0.5 * mod( rang, 2.0 );
      float joint = max( 1.0 - pmbBox( fract( q.y / 0.55 ) * 0.55, 0.02, 0.53, wy ), 1.0 - pmbBox( fract( bloc ) * 1.3, 0.02, 1.28, wx ) );
      t = ${teinte} * vec3( 0.66, 0.6, 0.52 ) * ( 0.84 + 0.28 * pmbHash( vec2( floor( bloc ), rang ) ) ) * ( 1.0 - 0.35 * joint * detail );
    }`;

/** Après la façade d'un immeuble : rien de ses baies ne descend sous le seuil. */
export const RIVIERA_PIED = `if ( riviera ) { ${SOUBASSEMENT('enduit', '( q.x * 2.9 )')} }`;

/** Dans la suite des « else if » de PIERRE_FRAGMENT, avant celle des immeubles. */
export const TOUR_BRANCHE = /* glsl */ `
  else if ( style == 14 && ${EST_TOUR} ) {
    // Tour d'habitation : à chaque étage une dalle blanche, un garde-corps de verre, et le logement en retrait d'un mètre
    // et demi derrière sa loggia ; un refend toutes les deux travées.
    float graine = vPmbTeinte.r;
    float y = q.y < 4.2 ? max( q.y, 0.0 ) / 4.2 : 1.0 + ( q.y - 4.2 ) / 3.2;
    float haut = q.y < 4.2 ? 4.2 : 3.2;
    float etage = floor( y );
    float fy = ( y - etage ) * haut;
    float u = q.x * 2.9;
    float wx = max( fw.x * 2.9, 1e-3 );
    float wy = max( length( vec2( dFdx( vPmbWorld.y ), dFdy( vPmbWorld.y ) ) ), 1e-3 );
    float detail = 1.0 - smoothstep( 0.25, 1.0, max( wx, wy ) );
    float ton = fract( graine * 7.3 );
    vec3 clair = ton < 0.45 ? vec3( 0.68, 0.65, 0.58 ) : ton < 0.7 ? vec3( 0.66, 0.55, 0.42 ) : ton < 0.88 ? vec3( 0.6, 0.6, 0.58 ) : vec3( 0.62, 0.45, 0.36 );
    clair *= 0.9 + 0.16 * pmbNoise( vPmbWorld.xz * 0.2 + vPmbWorld.y * vec2( 0.3, 0.1 ) );
    clair *= mix( 0.55, 1.0, pmbJour );
    float cellule = floor( u / 5.8 );
    // Une cellule sur cinq, sur toute la hauteur : mur plein à petites fenêtres.
    float plein = step( 0.8, pmbHash( vec2( cellule, graine * 71.0 ) ) ) * step( 1.0, etage );
    vec2 f = vec2( u, fy ) - derive * mix( 1.5, 0.2, plein );
    float memeCellule = 1.0 - step( 0.5, abs( floor( f.x / 5.8 ) - cellule ) );
    float tirage = pmbHash( vec2( cellule + floor( graine * 97.0 ), etage + floor( graine * 41.0 ) * 3.0 ) );
    float allume = step( 0.6, tirage );
    vec3 chaud = mix( vec3( 1.0, 0.6, 0.28 ), vec3( 1.0, 0.82, 0.58 ), fract( tirage * 13.0 ) );
    float fx = fract( f.x / 5.8 ) * 5.8;
    float montant = 1.0 - pmbBox( fract( fx / 1.45 ) * 1.45, 0.05, 1.4, wx );
    float baie = mix( pmbBox( fx, 0.3, 5.5, wx ) * pmbBox( f.y, 0.1, 2.5, wy ), pmbBox( abs( fx - 2.9 ), 0.7, 1.7, wx ) * pmbBox( f.y, 1.0, 2.3, wy ), plein );
    float rideau = step( 0.5, pmbHash( vec2( floor( fx / 1.45 ) + cellule * 5.0, etage * 3.0 ) ) );
    vec3 fond = mix( clair * 0.62, mix( vec3( 0.03, 0.04, 0.05 ), vec3( 0.3, 0.28, 0.25 ), rideau * 0.5 ) * mix( 0.4, 1.0, pmbJour ), baie );
    fond = mix( fond, vec3( 0.32 ), montant * baie * 0.7 * detail );
    vec3 dedans = chaud * allume * baie * ( 1.0 - 0.7 * montant * detail ) * ( 0.3 + 0.42 * rideau + 0.16 * fract( tirage * 7.0 ) );
    // Sous-face de la dalle du dessus, éclairée par la pièce ; joue du refend.
    float plafond = smoothstep( haut - wy, haut + wy, f.y ) * ( 1.0 - plein );
    fond = mix( fond, clair * 0.5, plafond );
    dedans = mix( dedans, chaud * allume * 0.13, plafond );
    float joue = ( 1.0 - memeCellule ) * ( 1.0 - plein ) * detail;
    fond = mix( fond, clair * 0.72, joue );
    dedans = mix( dedans, chaud * allume * 0.1, joue );
    // Ombre de la loggia, puis l'avant : nez de dalle, garde-corps, lisse, refend.
    fond *= mix( 0.62, 1.0, plein );
    float dalle = 1.0 - pmbBox( fy, 0.24, 9.0, wy );
    float refend = ( 1.0 - pmbBox( fract( u / 5.8 ) * 5.8, 0.12, 5.68, wx ) ) * ( 1.0 - plein );
    float verre = pmbBox( fy, 0.24, 1.14, wy ) * ( 1.0 - plein ) * step( 1.0, etage );
    float lisse = pmbBox( fy, 1.1, 1.18, wy ) * ( 1.0 - plein ) * step( 1.0, etage );
    vec3 vitrage = ton < 0.6 ? vec3( 0.16, 0.25, 0.27 ) : vec3( 0.3, 0.28, 0.25 );
    t = mix( fond, vitrage, verre * 0.55 );
    lum += dedans * ( 1.0 - 0.45 * verre );
    float devant = max( max( dalle, refend ), plein * ( 1.0 - baie ) );
    t = mix( t, clair, devant );
    t = mix( t, vec3( 0.5 ), lisse * ( 1.0 - refend ) );
    lum *= 1.0 - max( devant, lisse );
    // Hall vitré au pied.
    if ( etage < 1.0 ) lum += vec3( 1.0, 0.74, 0.46 ) * baie * ( 1.0 - montant ) * ( 1.0 - devant ) * 0.16;
    ${SOUBASSEMENT('clair', 'u')}
    pmbGlass = max( verre * 0.6, baie * ( 1.0 - devant ) * 0.6 ) * detail;
    roughnessFactor = mix( roughnessFactor, 0.14, pmbGlass );
    h = q.y;
  }
`;

/** Dans la suite des « else if » de PIERRE_FRAGMENT. */
export const RIVIERA_BRANCHES = /* glsl */ `
  else if ( style == ${st.soutenement} ) {
    // Mur de soutènement. Teinte détournée : graine, hauteur (1/20 m), 255 le terrain monte derrière, 128 falaise nue.
    // v compte les mètres sous le couronnement.
    vec3 don = vPmbTeinte.rgb;
    float graine = don.r;
    float hm = don.g * 12.75;
    bool roche = abs( don.b - 0.5 ) < 0.1;
    float net = 1.0 - smoothstep( 0.05, 0.3, px );
    float large = pmbNoise( vec2( q.x * 0.13, q.y * 0.4 ) + graine * 31.0 );
    h = max( hm + q.y, 0.0 );
    if ( roche ) {
      // Calcaire gris et ocre : bancs, failles, coulures, touffes accrochées.
      vec2 a = vPmbWorld.xz;
      float vy = vPmbWorld.y;
      float banc = pmbNoise( vec2( vy * 0.34 + 1.6 * pmbNoise( a * 0.03 ), dot( a, vec2( 0.03, 0.04 ) ) ) );
      float faille = abs( pmbNoise( a * 0.19 + vy * vec2( 0.05, -0.04 ) + 0.6 * pmbNoise( a * 0.11 + vy * 0.17 ) ) - 0.5 );
      float grainR = pmbNoise( a * 0.9 + vy * vec2( 1.3, 0.7 ) );
      t = mix( vec3( 0.36, 0.32, 0.27 ), vec3( 0.5, 0.41, 0.29 ), banc ) * ( 0.55 + 0.55 * banc + 0.32 * grainR * ( 1.0 - loin * 0.7 ) );
      t *= 0.55 + 0.45 * smoothstep( 0.0, 0.07 + px * 0.2, faille );
      float touffe = smoothstep( 0.6, 0.74, pmbNoise( a * 0.13 + vy * vec2( 0.2, 0.1 ) + 7.0 ) * 0.7 + 0.3 * grainR );
      t = mix( t, vec3( 0.06, 0.085, 0.035 ) * ( 0.7 + 0.8 * grainR ), touffe );
    } else {
      bool enduit = graine > 0.62;
      float pilier = abs( fract( q.x / 5.8 ) - 0.5 ) * 5.8;
      if ( enduit ) {
        // Enduit clair, coulures sous le couronnement, chaînes de pierre tous les 5,8 m.
        t = graine > 0.82 ? vec3( 0.6, 0.44, 0.27 ) : vec3( 0.6, 0.53, 0.42 );
        t *= 0.8 + 0.24 * large + 0.12 * pmbNoise( vec2( q.x * 2.3, q.y * 0.35 ) );
        t = mix( t, vec3( 0.55, 0.5, 0.41 ), ( 1.0 - pmbBox( pilier, -1.0, 2.6, px ) ) * step( 2.0, hm ) );
      } else {
        // Moellons : assises de 42 cm de niveau, longueurs inégales, joints creux.
        float my = vPmbWorld.y / 0.42;
        float rang = floor( my );
        float bx = q.x / 0.78 + 0.37 * rang + 0.28 * sin( rang * 7.1 + 6.0 * pmbNoise( vec2( q.x * 0.5, rang ) ) );
        float bloc = pmbHash( vec2( floor( bx ), rang ) + graine * 13.0 );
        float netx = 1.0 - smoothstep( 0.25, 0.9, fw.x / 0.78 );
        float joint = max( ( 1.0 - pmbBox( fract( bx ), 0.04, 0.96, fw.x / 0.78 ) ) * netx, 1.0 - pmbBox( fract( my ), 0.07, 0.93, fwidth( my ) ) );
        t = mix( vec3( 0.42, 0.37, 0.29 ), vec3( 0.56, 0.48, 0.36 ), fract( graine * 5.3 ) );
        t *= mix( 0.92, mix( 0.95, 0.72 + 0.46 * bloc, netx ) * ( 1.0 - 0.3 * joint ), net );
        t *= 0.78 + 0.34 * large;
      }
      // Grand mur : arcades aveugles entre des contreforts.
      if ( hm > 4.2 ) {
        float r = 2.35;
        float nais = hm - 1.3 - r;
        float arc = h < nais ? r - pilier : r - length( vec2( pilier, h - nais ) );
        float w = max( px, 0.01 );
        float creux = clamp( arc / w + 0.5, 0.0, 1.0 );
        float claveau = clamp( ( arc + 0.38 ) / w + 0.5, 0.0, 1.0 ) - creux;
        float bordure = creux * ( 1.0 - clamp( ( arc - 0.45 ) / w + 0.5, 0.0, 1.0 ) );
        t *= 1.0 + 0.22 * claveau * step( nais, h ) - 0.24 * creux - 0.26 * bordure;
      }
      // Pied humide, couronnement clair et son ombre.
      t *= 1.0 - 0.3 * exp( -1.6 * h );
      float chaperon = 1.0 - pmbBox( -q.y, 0.24, 99.0, fw.y );
      t = mix( t * ( 1.0 - 0.36 * pmbBox( -q.y, 0.24, 0.42, fw.y ) ), vec3( 0.6, 0.54, 0.43 ), chaperon );
      // Verdure et bougainvilliers qui retombent, là où le jardin est derrière.
      if ( don.b > 0.8 ) {
        float tombe = 0.35 + 2.7 * smoothstep( 0.42, 0.8, pmbNoise( vec2( q.x * 0.19 + graine * 47.0, 2.0 ) ) );
        float feuille = mix( 0.55 * pmbNoise( vec2( q.x * 11.0 + q.y * 4.0, q.y * 9.0 - q.x * 3.0 ) ) + 0.45 * pmbNoise( vec2( q.x * 27.0 - q.y * 9.0, q.y * 24.0 + q.x * 8.0 ) ), 0.5, smoothstep( 0.05, 0.2, px ) );
        float brin = pmbNoise( vec2( q.x * 2.2, 5.0 ) );
        float vert = smoothstep( 0.0, 0.25 + px, tombe * ( 0.55 + 0.75 * brin ) + q.y + 0.5 * ( feuille - 0.5 ) ) * step( 0.36, pmbNoise( vec2( q.x * 0.11, graine * 9.0 ) ) );
        float fleur = smoothstep( 0.5, 0.62, pmbNoise( vec2( q.x * 0.27 + 11.0, q.y * 0.5 + graine * 5.0 ) ) );
        vec3 plante = mix( vec3( 0.045, 0.1, 0.03 ), mix( vec3( 0.5, 0.05, 0.26 ), vec3( 0.55, 0.12, 0.05 ), step( 0.75, fract( graine * 17.0 ) ) ), fleur * smoothstep( 0.42, 0.52, feuille ) );
        t = mix( t, plante * ( 0.3 + 1.4 * feuille ), vert );
      }
    }
    t *= mix( 0.62, 1.0, pmbJour );
    lum += t * vec3( 1.0, 0.66, 0.38 ) * mur * ( roche ? 0.05 : 0.13 ) * exp( -h / 7.0 );
  }
  #ifdef PMB_AJOURE
  else if ( style == ${st.balustre} ) {
    // Balustres de pierre tous les 22 cm, dé tous les 2,9 m : l'opacité est la part de pierre du pixel.
    float y = clamp( ( q.y - 0.14 ) / 0.7, 0.0, 1.0 );
    float galbe = 0.034 + 0.044 * pow( sin( 3.14159 * pow( y, 0.62 ) ), 2.0 ) + 0.04 * ( step( y, 0.08 ) + step( 0.92, y ) );
    float x = abs( fract( q.x / 0.22 ) - 0.5 ) * 0.22;
    float part = mix( pmbBox( x, -1.0, galbe, fw.x ), 0.55, smoothstep( 0.05, 0.16, fw.x ) );
    float de = pmbBox( abs( fract( q.x / 2.9 ) - 0.5 ) * 2.9, -1.0, 0.19, fw.x );
    part = max( part, de );
    if ( part < 0.02 ) discard;
    diffuseColor.a = part;
    t *= mix( 0.62 + 0.5 * sqrt( max( 0.0, 1.0 - x * x / ( galbe * galbe ) ) ), 0.95, max( de, loin ) );
  }
  #endif
`;
