// Front de mer des années trente : petits hôtels pastel à fenêtres d'angle, hublots et filets de néon ; barres blanches
// à balcons continus. Suite des styles du bâti de pierre (pierre.ts), dans son nuanceur et avec ses variables ; les
// volumes viennent de tools/maps/deco.mjs. Aucune ville n'est nommée ici.

/** Styles, mêmes numéros que STYLES de tools/maps/volumes.mjs : 30 et 31 y servent aussi à d'autres bâtis, sans PMB_DECO. */
export const STYLES_DECO = { deco: 30, barre: 31 } as const;
const st = STYLES_DECO;

/** Dans la suite des « else if » de PIERRE_FRAGMENT, avant toute autre branche des styles 30 et 31. La mise en lumière (0 à 7) y choisit la teinte du néon. */
export const DECO_BRANCHES = /* glsl */ `
  #ifdef PMB_DECO
  else if ( style >= ${st.deco} ) {
    // Néons, mêmes teintes que NEONS de tools/maps/deco.mjs, en linéaire.
    int tube = code >> 5;
    vec3 neon = tube == 0 ? vec3( 0.0 ) : tube == 1 ? vec3( 1.0, 0.02, 0.24 ) : tube == 2 ? vec3( 0.01, 0.69, 1.0 ) : tube == 3 ? vec3( 0.01, 1.0, 0.38 )
      : tube == 4 ? vec3( 1.0, 0.2, 0.015 ) : tube == 5 ? vec3( 0.35, 0.06, 1.0 ) : tube == 6 ? vec3( 0.03, 0.15, 1.0 ) : vec3( 1.0, 0.53, 0.03 );
    float graine = pmbHash( floor( vPmbTeinte.rb * 255.0 ) + float( tube ) * 7.0 );
    vec3 blanc = vec3( 0.86, 0.82, 0.74 );
    float wy = max( fw.y, 1e-3 );
    if ( style == ${st.deco} ) {
      // Travées de 3,6 m ; rez-de-chaussée de 3,9 m, étages de 3,2 m.
      bool rez = q.y < 3.9;
      float etage = rez ? 0.0 : 1.0 + floor( ( q.y - 3.9 ) / 3.2 );
      float fy = rez ? q.y : fract( ( q.y - 3.9 ) / 3.2 ) * 3.2;
      float travee = floor( q.x );
      float x = ( fract( q.x ) - 0.5 ) * 3.6;
      float wx = fw.x * 3.6;
      float net = 1.0 - smoothstep( 0.12, 0.7, max( wx, wy ) );
      vec3 vif = graine < 0.2 ? vec3( 0.02, 0.36, 0.38 ) : graine < 0.4 ? vec3( 0.78, 0.19, 0.2 ) : graine < 0.6 ? vec3( 0.86, 0.45, 0.08 ) : graine < 0.8 ? vec3( 0.62, 0.16, 0.36 ) : vec3( 0.08, 0.27, 0.52 );
      t *= 0.93 + 0.12 * pmbNoise( vPmbWorld.xz * 0.35 + vPmbWorld.y * vec2( 0.4, 0.15 ) );
      float tirage = pmbHash( vec2( travee * 1.7 + graine * 91.0, etage * 5.0 + 3.0 ) );
      float verre = 0.0;
      if ( rez ) {
        // Grande baie vitrée entre deux piles : hall, comptoir, lustres, montants de laiton.
        float baie = pmbBox( x, -1.45, 1.45, wx ) * pmbBox( fy, 0.38, 2.86, wy );
        vec2 fond = vec2( x, fy ) - derive * 0.5;
        float montant = 1.0 - pmbBox( abs( fract( x / 0.97 + 0.5 ) - 0.5 ) * 0.97, 0.035, 9.0, wx );
        montant = max( montant, pmbBox( fy, 2.18, 2.26, wy ) );
        verre = baie * ( 1.0 - montant );
        float comptoir = pmbBox( fond.y, 0.3, 1.15 + 0.25 * step( 0.5, tirage ), wy );
        float etagere = pmbBox( fract( fond.y * 2.4 ), 0.0, 0.62, wy * 2.4 ) * step( 1.25, fond.y );
        float lustre = 1.0 - smoothstep( 0.05, 0.3, length( vec2( fract( fond.x * 0.7 + tirage ) - 0.5, ( fond.y - 2.32 ) * 0.9 ) ) );
        vec3 salle = mix( vec3( 1.0, 0.56, 0.24 ), vec3( 1.0, 0.72, 0.46 ), tirage );
        salle = mix( salle, neon, tube > 0 && tirage > 0.72 ? 0.65 : 0.0 );
        float clair = mix( 0.62, 0.3 + 0.32 * smoothstep( 0.4, 2.6, fond.y ) - 0.22 * comptoir + 0.2 * etagere + 1.3 * lustre, net );
        lum += salle * verre * clair * step( 0.14, pmbHash( vec2( travee, graine * 53.0 ) ) );
        // Soubassement de carreaux, moulure au-dessus des baies.
        float socle = pmbBox( q.y, -9.0, 0.38, wy );
        t = mix( t, vif * ( 0.6 + 0.3 * pmbBox( fract( q.x * 9.0 ), 0.06, 0.94, fw.x * 9.0 ) ), socle );
        t = mix( t, blanc, pmbBox( fy, 2.86, 3.0, wy ) );
        t = mix( t, mix( vec3( 0.36, 0.22, 0.08 ), vec3( 0.02, 0.03, 0.04 ), verre ), baie );
      } else {
        bool hublot = tirage < 0.15;
        float baie = hublot ? clamp( ( 0.52 - length( vec2( x, fy - 1.62 ) ) ) / max( wx, wy ) + 0.5, 0.0, 1.0 ) : pmbBox( x, -1.2, 1.2, wx ) * pmbBox( fy, 0.92, 2.28, wy );
        float cadre = ( hublot ? clamp( ( 0.68 - length( vec2( x, fy - 1.62 ) ) ) / max( wx, wy ) + 0.5, 0.0, 1.0 ) : pmbBox( x, -1.32, 1.32, wx ) * pmbBox( fy, 0.8, 2.36, wy ) ) - baie;
        vec2 fond = vec2( x, fy ) - derive * 0.16;
        float montant = hublot ? 1.0 - pmbBox( abs( x ), 0.03, 9.0, wx ) : max( 1.0 - pmbBox( abs( abs( x ) - 0.42 ), 0.03, 9.0, wx ), 0.6 * ( 1.0 - pmbBox( fract( fy * 2.2 ), 0.08, 9.0, wy * 2.2 ) ) );
        float embrasure = baie * ( 1.0 - ( hublot ? 1.0 : pmbBox( fond.x, -1.2, 1.2, wx ) * pmbBox( fond.y, 0.92, 2.28, wy ) ) );
        verre = baie * ( 1.0 - montant ) * ( 1.0 - embrasure );
        // Trois rainures vives entre les fenêtres, une bande au ras du plancher : les lignes de vitesse.
        float entre = pmbBox( abs( x ), 1.44, 9.0, wx );
        float rainure = entre * pmbBox( abs( fract( ( fy - 0.92 ) / 0.45 ) - 0.5 ), -1.0, 0.13, wy / 0.45 ) * pmbBox( fy, 0.92, 2.27, wy );
        t = mix( t, vif, max( rainure * 0.85, 0.9 * pmbBox( fy, 0.2, 0.42, wy ) ) * mix( 0.5, 1.0, net ) );
        t = mix( t, blanc, max( cadre, 0.0 ) );
        // Ombre sous l'auvent.
        t *= 1.0 - 0.32 * smoothstep( 2.0, 2.42, fy ) * step( fy, 2.44 );
        float allume = step( 0.5, pmbHash( vec2( travee + graine * 37.0, etage * 3.0 ) ) );
        float rideau = 0.55 + 0.45 * pmbBox( abs( fond.x ), -1.0, 0.7, wx );
        lum += mix( vec3( 1.0, 0.58, 0.28 ), vec3( 1.0, 0.8, 0.58 ), tirage ) * verre * allume * rideau * ( 0.3 + 0.4 * smoothstep( 0.9, 2.3, fy ) );
        t = mix( t, mix( blanc * 0.55, vec3( 0.03, 0.05, 0.065 ), verre ), baie );
        // Le tube sous l'auvent : l'enduit prend sa couleur au-dessus et au-dessous.
        float d = fy - 2.44;
        lum += ( t * 0.85 + 0.03 ) * neon * ( d < 0.0 ? exp( d * 1.15 ) * 1.05 : exp( -d * 2.6 ) * 0.7 );
        lum += neon * 1.5 * pmbBox( fy, 2.4, 2.47, max( wy, 0.03 ) );
      }
      // Sous la véranda, la rive éclaire le haut du rez-de-chaussée.
      if ( rez ) lum += ( t * 0.85 + 0.02 ) * neon * exp( -abs( fy - 3.0 ) * 1.3 ) * 0.7;
      pmbGlass = verre;
      pmbGlassR0 = 0.14 * verre;
      roughnessFactor = mix( roughnessFactor, 0.14, verre );
    } else {
      // Loges de 4 m, niveaux de 3,1 m : garde-corps plein, baie vitrée dans l'ombre du balcon du dessus.
      float etage = floor( q.y / 3.1 );
      float fy = fract( q.y / 3.1 ) * 3.1;
      float x = ( fract( q.x ) - 0.5 ) * 4.0;
      float wx = fw.x * 4.0;
      float net = 1.0 - smoothstep( 0.4, 1.6, wy );
      float creux = pmbBox( fy, 1.02, 2.94, wy );
      float refend = 1.0 - pmbBox( abs( x ), -1.0, 1.86, wx );
      float fondY = fy - derive.y * 1.0;
      float verre = creux * ( 1.0 - refend ) * step( abs( fract( q.x * 2.0 ) - 0.5 ), 0.46 );
      float ombreB = mix( 0.62, mix( 1.0, 0.34, creux * smoothstep( 1.1, 2.5, fy ) ), net );
      t *= 0.95 + 0.08 * pmbNoise( vPmbWorld.xz * 0.2 + vPmbWorld.y * 0.1 );
      t = mix( t * ombreB, vec3( 0.035, 0.07, 0.085 ), verre * 0.86 * mix( 0.5, 1.0, net ) );
      // Un trait d'ombre sous chaque dalle, une bande de couleur à l'acrotère de la première travée.
      t *= 1.0 - 0.35 * pmbBox( fy, 2.94, 3.1, wy ) * net;
      float loge = pmbHash( vec2( floor( q.x ) + graine * 71.0, etage * 1.3 ) );
      float allume = step( 0.62, loge );
      lum += mix( vec3( 1.0, 0.58, 0.28 ), vec3( 0.95, 0.85, 0.72 ), fract( loge * 7.0 ) ) * verre * allume * ( 0.22 + 0.4 * smoothstep( 1.0, 2.9, fondY ) );
      // Rampe de lumière au nez des balcons, un étage sur quatre.
      lum += neon * 1.1 * step( 3.0, mod( etage, 4.0 ) ) * pmbBox( fy, 0.0, 0.14, max( wy, 0.05 ) );
      lum += t * neon * 0.35 * step( 3.0, mod( etage, 4.0 ) ) * exp( -fy * 1.4 );
      pmbGlass = verre;
      pmbGlassR0 = 0.16 * verre;
      roughnessFactor = mix( roughnessFactor, 0.12, verre );
    }
    eclat = 0.0;
  }
  #endif
`;

/**
 * La nuit, une façade claire au ras des phares ou sous un lampadaire garde sa teinte et son dessin : la lumière reçue se
 * comprime avant le blanc, plus tôt sur les enduits pastel (PMB_DECO). La lumière propre (néons, vitrines) n'y perd rien, et le jour rien ne change.
 */
export const PIERRE_LUMIERE = /* glsl */ `
  #ifdef PMB_DECO
  const float seuilNuit = 0.26;
  #else
  const float seuilNuit = 0.5;
  #endif
  vec3 recue = outgoingLight - totalEmissiveRadiance;
  float picD = max( max( recue.r, recue.g ), recue.b );
  float seuilD = mix( seuilNuit, PMB_GLARE_MAX, pmbJour );
  float tropD = max( 0.0, picD - seuilD );
  outgoingLight = totalEmissiveRadiance + recue * ( seuilD + tropD / ( 1.0 + 2.6 * tropD ) ) / ( seuilD + tropD );
`;

/** Projecteurs au pied des palmiers (feuillage, PMB_PALMES) : le stipe s'éclaire par le bas, le dessous des palmes ensuite. */
export const PALMES_NUIT = /* glsl */ `
  bool palme = vPmbBranch.x >= 4.0 && vPmbBranch.x <= 5.0;
  float tirageP = pmbHash( floor( vPmbTree.xy * 2.0 ) + 7.5 );
  if ( ( palme || vPmbTrunk > 0.5 ) && tirageP > 0.28 ) {
    vec3 feuP = tirageP < 0.72 ? vec3( 1.0, 0.56, 0.24 ) : tirageP < 0.86 ? vec3( 1.0, 0.3, 0.55 ) : vec3( 0.24, 0.8, 0.74 );
    float monte = palme ? 0.34 * ( 1.0 - 0.55 * smoothstep( 4.0, 5.0, vPmbBranch.x ) ) : ( 0.62 * exp( -vPmbTree.z * 0.46 ) + 0.035 ) * ( 0.7 + 0.3 * step( 0.3, fract( vPmbTree.z * 2.5 ) ) );
    monte *= palme ? 1.0 : 0.25 + 0.75 * abs( normalize( vNormal ).z );
    outgoingLight += feuP * ( palme ? vec3( 0.36, 0.55, 0.24 ) : vec3( 0.62, 0.52, 0.42 ) ) * monte * ( 1.0 - pmbJour ) * pmbGlow;
  }
`;
