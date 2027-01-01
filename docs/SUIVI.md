# Suivi du projet : demandes, état, suite

Document de passation, tenu à jour à chaque étape. Il dit, pour quelqu'un qui arrive à froid : ce que le commanditaire a demandé (avec ses mots), ce qui est en ligne, ce qui reste faux dans ce qui est livré, et ce qui vient. Le détail technique de chaque lot est dans le message de son commit ; les règles de travail sont dans `CLAUDE.md` ; le périmètre est dans `CAHIER_DES_CHARGES.md` (§ 5.5 pour la sortie, § 11 pour ce que la publication attend) ; les substituts et ce qui manque sont dans `TODO_ASSETS.md`.

Dernière mise à jour le 1er janvier 2027.

## 1. Où on en est

- **En ligne depuis le 1er janvier, 12 h 40** (`cb8ab88`, publié avec son accord du jour : « Oui ») : les phares éclairent une zone devant le véhicule, qui ne se couche plus avec la moto (détail au § 2). Aucun essai sur téléphone.
- **En ligne depuis le 1er janvier, 1 h 26** (`08b4e23`, publié avec son accord de la même nuit : « Oui ») : flammes du NOS, effet de vitesse, herbe, feux arrière (détail au § 2). Aucun essai sur téléphone.
- **Version du 31 décembre, 23 h 52** (`e713cc0`, publié avec son accord du même soir : « Oui ») : rendu et cadence de la sortie (détail au § 2). Contrôles avant l'envoi : 3 392 tests unitaires et 306 parcours du navigateur réussis, 76 facultatifs non joués, un échec sous forte charge (la grille du peloton) rejoué seul trois fois sans échec. Aucun essai sur téléphone.
- **En pause, jusqu'à son feu vert** : les places de Rome, Moscou, Pise et Milan ; les défauts restants de Paris (murs aveugles, talus pavés) et de Tokyo (rez-de-chaussée répétés, ville grise de jour) ; le reste du § 4.
- **En ligne depuis le 26 décembre, 0 h 20** (`45471bc`, publié avec son accord du 25 décembre vers 23 h 05 : « Les musiques générées passe les dans le dépôt publique. Pousse tout une fois les contrôles terminés ») : la course à trois ou à six, l'ancien mode seul devenu « Contre la montre », l'histoire de la carrière, son intro et ses sons, la saison 6, neuf rendez-vous passés en course à plusieurs, seize morceaux de plus sur Atelier FM. Contrôles : 3 385 tests unitaires réussis et un échec corrigé puis rejoué (la grande finale de la saison 2, passée en Facile) ; 307 parcours du navigateur réussis sur la version envoyée, aucun échec, 76 facultatifs non joués ; chez GitHub, dix tranches sur onze réussies et la première arrêtée à sa limite de 60 min (trois courses de la carrière jouées jusqu'à l'arrivée, trop lentes en rendu logiciel ; corrigé en local le 26 décembre, à envoyer avec la prochaine publication) ; véhicules et cartes refabriqués à neuf. Cartes inchangées depuis `3b48318`. Aucun essai sur téléphone. Musiques : les six premières validées par lui à l'oreille, les dix dernières publiées à sa demande, sans avis détaillé pour l'instant.
- **En ligne depuis le 25 décembre, 20 h 09** (`3b48318`, publié avec son accord) : le camion et sa cabine, le ciel étoilé en roulant (surtout écran debout), le mode photo couché, les autocollants visibles sur la laque candy. Contrôles : 3 313 tests unitaires et 299 parcours du navigateur réussis, aucun échec, seize cartes conformes. Aucun essai sur téléphone. À 17 h 21 (`1e625b4`, publié avec son accord) : les docks de Yokohama, Monaco rhabillé, ville et circuit, le choix du circuit en paysage, la musique du garage au niveau de la course (journal du 25 décembre). Contrôles avant l'envoi : 3 215 tests unitaires et 297 parcours du navigateur réussis, seize cartes conformes (les quatorze autres identiques à l'octet), 18 départs photographiés dans le vrai jeu. Aucun essai sur téléphone. À 15 h 55 (`31109db`) : le son des moteurs refait, le hot rod, le garage aux laques et chromes repris, Miami et le plateau rhabillés, les virages notés du drift. Contrôles avant l'envoi : 3 184 tests unitaires et 296 parcours du navigateur réussis (deux rejoués seuls), 60 rendez-vous de la carrière gagnables. Aucun essai sur téléphone. À 11 h 10 (`d7d2d41`) : volumes réglables au garage, cartes de Pise, Milan et la côte australienne, saison 5 de la carrière, rues et places des villes, moteur diesel du van et du 4x4. À 10 h 09 (`9b405f2`) : départ de la Grande Muraille sans voile rouge, joystick en paysage, le buggy et le 4x4. À 0 h 12 (`0d43e37`) : cinq cartes neuves (Tokyo et Shibuya, le tour du Kremlin, Rome, la piste des Ardennes, la Grande Muraille) et la saison 4.
- **Version du 24 décembre, 20 h 56** (`3a8021e`) : voiture plus stable en virage et en drift, neige qui tombe pour de vrai, écran « Jouer » qui s'affiche d'un coup. Avant elle, le même jour : `bbf0962` à 15 h 42 (allure réduite en virage et en drift, impression de vitesse, départ du Rodéo en un geste, saison 3 de la carrière), `2c3665f` à 12 h 01 (conduite reprise, mode Rodéo, mont Haruna, route 66, Paris de près, médailles du drift, tutoriels et manette) et `5237f3c` à 9 h 13 (direction plus franche au pouce, trottoirs où l'on monte, écrans repris en paysage, concept à personnaliser).
- **Version du 23 décembre au soir** : direction libre par défaut partout, drift refait (score, fumée, traces, compteur), neuf courses à leur propre arrivée, carte de Paris au bord de la Seine. Détail au journal du 23 décembre (§ 2), ce qui n'est pas vérifié au § 3, la suite au § 4.
- **Version du 21 décembre, passes 24 à 36** — [passes 24 et 25](#embouts-podium), [reprise du garage](#reprise-garage), [reflets en conduite](#miroir-route), [virages et campagne](#tunnel-drift), [cadence des reflets](#sonde-route), [départ de Monaco](../captures/decembre/Nouveautes.html#tunnel-virage), [commandes au pouce](../captures/decembre/Nouveautes.html#pouce), [retour en portrait](#retour-manette), [garage et performances](#banc-moteurs), son sans pack, nouveaux [écrans de chargement](#photos-chargement) et [améliorations par pièce](#booster-moteur). Ouvrir la [démo légère](../captures/decembre/Nouveautes.html#prepa-banc) de 17 Mo, 46 chapitres et 60 vues. **E** ouvre les échappements, **K** les saisons, **M** la montagne, **G** le drift et **D** le mode côte à côte. Les scores et les bilans sont des exemples.
- [Publication du 19 décembre](https://github.com/cdelalande38/PimpMyBichon/actions/runs/50549975184) vérifiée sur [GitHub Pages](https://cdelalande38.github.io/PimpMyBichon/). Le script `index-DEJE45qD.js` annonce `b7b7d69` et le service worker référence ce même fichier. Les [passes 21 à 23](#relief-ponts) sont en ligne. Les départs de drift figurent dans les deux tracés publics à 1 800 m et 6 050 m.

- Le [premier déploiement du 17 décembre](https://github.com/cdelalande38/PimpMyBichon/actions/runs/50127746202) a publié `5ca86c3` sur GitHub Pages. Le script et le cache hors ligne ont été vérifiés à la publication. Cette version regroupe les passes 12 à 18, de la conduite en virage aux ombres sur les véhicules. Le workflow [Pages](https://github.com/cdelalande38/PimpMyBichon/actions/workflows/pages.yml) publie depuis `main`. Dans [le jeu](https://cdelalande38.github.io/PimpMyBichon/), « Sous le capot » affiche le commit installé.
- Prépublication du 16 décembre, version du jeu `256c88f`. Sur les 29 parcours essentiels, 27 ont réussi au premier passage. Les deux tests de défilement ciblaient encore l’ancien catalogue. Ils passent sur la rangée des pièces du moteur, à la souris et au toucher. Le test clavier vérifie aussi que la grille des véhicules tient dans la largeur du panneau sur ordinateur.
- La [douzième passe](#jouabilite-virage) modifie la conduite en virage. Prochain essai sur téléphone, les petites corrections au pouce à 90 km/h, puis les contacts en sortie de virage.
- La [treizième passe](#facades) améliore les façades de Miami et Monaco et les raccords d’éclairage des quatre cartes.
- La [quatorzième passe](#promenade-port) reprend la promenade de Monaco, les pins et les massifs de bord de route.
- La [quinzième passe](#direction-pouce) corrige la réponse du manche, le contre-braquage assisté et le ralentissement au bord. Prochaine vérification sur téléphone physique en portrait puis en paysage.
- La [seizième passe](#direction-souris) corrige les écarts à la souris, la perte de vitesse au contact et le tangage. La sortie attend la lecture des réglages sauvegardés.
- Le commit `6c67ee3` conserve la conduite validée le 17 décembre. La [dix-septième passe](#immersion-vitesse) reprend la caméra et le son à partir de cette version.
- La [dix-huitième passe](#ombres-caisse) ajoute les ombres et les reflets des enseignes sur les véhicules en circulation. [Voir le film de huit secondes](../captures/decembre/monaco-ombres.mp4).
- La version préparée le 17 décembre et publiée le 19 regroupe les passes [19 sur le revêtement](#asphalte) et [20 sur la trajectoire assistée](#corde). Elle inclut les chronos de référence recalculés sur les quatre cartes.
- Le [comparatif autonome](../captures/decembre/Comparatif.html#contact-concept) contient 124 chapitres, 164 vues et six films. La touche **T** ouvre la trajectoire, **R** le revêtement, **O** ouvre les ombres et les reflets, **P** la promenade, **L** les façades, **I** lance le film avec le son de la route, **S** le film à la souris, **V** celui des contacts, **0** ouvre le garage et **9** le van. Les captures restent sur le poste, hors du site et de Git. La procédure pour enrichir le même fichier figure au § 6.

## 2. Journal des demandes

### 1er janvier 2027

- **Taches blanches sur route sèche** (défaut de la version du 31 décembre, trouvé en photographiant les cartes). Les plaques humides réfléchissaient le disque de la lune ou du soleil (`pmbSky`, renforcé 40 fois), même à l'ombre : une grosse tache ronde, à Paris au km 3 de nuit, à Monaco au km 0,6 de jour. Elles ne prennent plus que la voûte du ciel. Contrôles : 3 394 tests unitaires et 36 parcours réussis. **En ligne depuis le 1er janvier, 18 h (`ddc2921`).**
- **Phares : une zone éclairée, plus un trait** (demande du commanditaire, mot pour mot : « Un élément à ajuster c'est la sueface éclairé par les phares. Surtout en Moto où on penche ça éclair en forme de trait au lieu d'une zone »). **En ligne le 1er janvier à 12 h 40 (`cb8ab88`), validé par lui le jour même : « Les phares sont ok ».**
  - Le faisceau suivait l'inclinaison de la caisse : haut de 2° environ, il se couchait avec la moto et traçait une ligne en travers de la route. Il suit maintenant la route et la plongée, pas le roulis (`orienterPhares`, `materiaux.ts`).
  - Une nappe large éclaire le sol devant tous les véhicules (`PMB_NAPPE`), la même pour un phare bas ou haut ; panneaux et glissières ne la reçoivent pas ; elle est réduite sur la neige.
  - Vu en image : motos droites, à 20° et à 40°, des deux côtés ; Cox, camion ; sec, pluie, neige ; ville et campagne ; portrait, vue conducteur, niveau éco. Coût sur la puce : 2 % au pire, dans la marge de mesure. Pas d'essai sur téléphone.
- « Je viens de faire un test continue les améliorations graphique. Notamment les effets de flamme pour le nos » (31 décembre, 23 h 54). **En ligne à 1 h 26.**
  - **Flammes du NOS** : un vrai volume de feu, plus une image plate. Boule de feu orange et braises à l'envoi, puis jet de gaz bleu à cœur blanc et pointes violettes, retour à l'orange en s'éteignant. Sa lumière éclaire le bitume. La même flamme sert au retour de flammes au lever de pied, au garage et aux adversaires.
  - **Effet de vitesse du NOS** : les barres dessinées par-dessus l'écran sont retirées. Le flou, les couleurs qui se séparent vers les bords et les traits de lumière sont dans l'image, et le véhicule reste net. Rien de tout cela en « moins de mouvement », en vue embarquée ni au niveau économie.
  - **Herbe** : brins et touffes de près, sur les pelouses, les bas-côtés et les abords de circuit (c'était un aplat vert de jour, à Miami et à Spa surtout).
  - **Feu arrière** : le halo rouge sur la route n'a plus de bord net.
  - **Mesuré sur le poste seulement** (puce Intel, 390 × 844, densité 2) : pas d'écart avec et sans NOS ; herbe, 3 % de plus au pire, dans le bruit de mesure, sans scintillement ajouté. À vérifier sur téléphone.
  - **Contrôles** : 3 392 tests unitaires et 41 parcours du navigateur réussis (essentiels, NOS, échappement, duels, deux courses de carrière) ; la passe complète des parcours n'a pas été rejouée.
  - **Chez GitHub, version des phares** (`cb8ab88`) : neuf tranches sur onze réussies, pas plus lentes qu'avant (257 min au total contre 287). Trois parcours en échec, tous réussis deux fois sur le poste : deux rodéos joués jusqu'à l'arrivée, passés en `HORS_CI` ; la grille de départ de la carrière, cherchée 15 s seulement alors que la scène y met plus longtemps, attend maintenant `DELAI_ROUTE` (échec et correction reproduits en rendu logiciel).
  - **Chez GitHub, version du 1er janvier** : neuf tranches sur onze réussies. Deux courses jouées jusqu'à l'arrivée y ont échoué, faute de vitesse (le rodéo sans passer ses rapports, déjà en échec avant ; un drift de la carrière) : réussies sur le poste, passées en `HORS_CI`. En rendu logiciel, la version n'est pas plus lente que la précédente (Paris 267 ms par image contre 267 à 283, Miami 383 contre 400).
  - **Chez GitHub, version du 31 décembre** : dix tranches de parcours sur onze réussies, la première coupée à sa limite de 60 min par deux courses de la carrière jouées jusqu'à l'arrivée. Elles réussissent sur le poste ; comme les autres courses longues, elles ne se jouent plus chez GitHub (`HORS_CI`).

### 31 décembre

- « Modifie mon code pour atteindre un rendu visuel de qualité AAA tout en garantissant 60 FPS sur smartphone », en sept points. **En ligne à 23 h 52.**
  - **Déjà en place, gardé tel quel** : tons ACES et densité plafonnée à 2 ; peinture à vernis (`clearcoat` 1, rugosité 0,02 à 0,04) en dix finitions changées à chaud ; bloom des seules lumières et SMAA par `postprocessing`, sans profondeur de champ ; champ de vision qui s'ouvre avec la vitesse et le NOS ; fumée et étincelles en un appel chacune ; décor instancié ou fondu par tronçon.
  - **Ajouté, cadence** : en qualité automatique, la netteté de la sortie baisse par crans (2, 1,7, 1,45, 1,2, 1) après deux relevés de suite sous 54 i/s ; un cran sans effet est rendu. L'ancien allègement (sous 24 i/s) reste, et ne s'efface plus à la première pause ou au premier changement de météo.
  - **Ajouté, ombre de la voiture** : deux fois plus fine (256 texels sur la longueur, calculée une fois par modèle). Corrigé : à l'ombre d'un immeuble, la voiture projetait quand même une ombre au soleil.
  - **Ajouté, route sèche** : plaques à peine humides ou lustrées, qui renvoient lampadaires, enseignes, feux et ciel. La nuit surtout.
  - **Retiré** : l'occlusion en espace écran sur la route, au niveau max (elle reste au garage).
  - **Pas suivi à la lettre, exprès** : pas de HDRI fixe (la sonde mobile reflète les vrais néons de la rue, une image fixe les perdrait) ; pas de carte d'ombres de la voiture refaite à chaque image (la silhouette précalculée donne une ombre nette pour un seul appel de dessin). `PCFSoftShadowMap` n'existe plus dans la version de three du projet.
  - **Contrôles** : 3 392 tests unitaires et les 30 parcours essentiels réussis ; niveaux économie, standard et max ouverts sans erreur de nuanceur.
  - **Mesuré sur le poste seulement** (puce Intel, 844 × 390, Paris de nuit au sec) : environ 5,1 ms par image avant comme après. 60 i/s sur le téléphone : à vérifier par un essai.

### 25 décembre

- « Un élément qu'il faut vraiment améliorer c'est le son des moteurs et des échappements. On dirait des véhicules électriques. On veut du bon gros son lourd de moteurs et d'échappements. Selon la préparation des véhicules les sons doivent changer. Prend exemple sur les sons que fond les véhicules préparés » : **refait**. Cause mesurée : en roulant, l'app jouait des boucles sorties d'un générateur, trop régulières, presque muettes au-dessus de 300 Hz (ce qu'un téléphone peut rendre). Elles sont toutes retirées. Le moteur dans les tours rejoue maintenant de vraies prises, explosion par explosion, au régime exact (`src/audio/engine/cycles.ts`), en charge et au lever de pied, avec coupures au rupteur. La préparation change le son (`src/data/voixMoteur.ts`) : ouverture, grain, grosseur, ralenti qui galope, admission, pétarades, turbo. Prises et limites : `docs/SOURCING_AUDIO.md`, « Prises retenues ». Jamais écouté sur un téléphone.
- « On est pas mal sur le son, encore un peu metalique mais c'est beaucoup mieux » : une fois le moteur préparé, la bande de 640 à 1 300 Hz dominait (−3 à −5 dB du total, contre −10 à −12 sur les prises). Trois réglages en cause : une bosse à 1 400 Hz sur la ligne libre, le grondement d'admission placé trop haut, rien pour adoucir la saturation. Creux à 1 kHz, admission vers 200-360 Hz, passe-bas après la saturation, banques du V8, du quatre à plat et du diesel adoucies. Le rapport entre 640-2 600 Hz et 160-640 Hz passe de −0,4 à −12,8 dB sur le V8 préparé en montée (vraies prises : −7 à −12). Nouveaux extraits envoyés. Son avis, à 13 h 36 : « C'est mieux ».
- « Je suis pas sur le pc. Tu peux les télécharger et aussi avec elevenlabs on peut peut-être générer des sons ? » : 24 des 26 prises Freesound récupérées en version d'écoute publique ; les originaux attendent sa connexion. Générateur de sons : possible pour des bruits courts (décharge de turbo, claquements), jamais pour un moteur qui tourne ; le connecteur est à réautoriser par lui, et son forfait doit permettre la publication.
- « des véhicules de type hot rod » (liste de véhicules de novembre) : **le hot rod est au garage**, huit véhicules en tout. Coupé à toit rabaissé des années trente, sans ailes, châssis en vue, V8 à l'air libre, petites roues devant et grosses derrière. 1 000 kg, 300 ch, 215 km/h, propulsion. Dix zones à peindre. Dessiné par le code, donc affiché « maquette » (`placeholder_hot_rod`). Le moteur se voit au garage, au volant et de face ; en poursuite droite, la caisse le cache. Un adversaire de plus : Nono Gomina.
- « améliorer le mode drift » (23 décembre), la suite : **chaque virage est numéroté, peint au sol et noté**. Bande bleue à l'entrée, orange à la sortie, virages colorés sur la mini-carte. À la sortie d'un virage, sa note s'affiche sous les points : Raté, Correct, Propre ou Énorme, selon la part du virage passée en glisse et l'angle tenu. À l'arrivée, une pastille par virage et une phrase : le meilleur, et celui à travailler, avec ce qui a manqué. Points, médailles, records et conduite ne changent pas. Les seuils (`NOTES_DRIFT`, `src/data/drift.ts`) sont réglés sur des conducteurs simulés : à ajuster après de vraies parties.
- « continuer d'améliorer les textures des maps », la suite, chaque carte relue par un second agent, tracés et départs identiques au bit près :
  - **Miami** : hôtels Art déco pastel à enseignes de néon, barres blanches à balcons, palmiers des deux côtés, plage et océan au front de mer, nuit magenta, eau turquoise le jour. Le premier départ est posé sur la chaussée, plus sur un demi-disque de trottoir (`bouts: "raquette"`, carte.json). La carte pèse 9 Mo au lieu de 4,8.
  - **Le plateau** : maisons de pierre à toit raide, granges, clochers, lavoirs, murs de soutènement, hêtres et bouleaux, poteaux de bois, clôtures, roselières, pontons et barques. L'enrobé en éclats sur les versants a disparu (16 230 m² en forte pente, puis 64).
  - **Monaco, ville et circuit** : façades Belle Époque crème, ocre et rose à persiennes, balcons, stores et vitrines ; tours à loggias sur un socle de deux niveaux ; terrain en paliers tenus par des murs de pierre à arcades, balustrades, jardins et bougainvilliers ; quais, bateaux et eau miroir. Établissement de jeux, palais, cathédrale et musée de la mer en volumes génériques. Le circuit a ses vibreurs, pneus, grillages, tribunes et passerelles sans marque, tous derrière la glissière. Un trou dans le lacet de la ville, d'où l'on voyait le ciel, est fermé. Premier départ de la ville posé sur la chaussée. Le ciel se dessine maintenant après les surfaces opaques, sur toutes les cartes : image identique, dessin plus léger. La nuit, une façade de pierre claire collée à un réverbère garde sa couleur au lieu de virer au blanc (`PIERRE_LUMIERE`, `src/drive/scene/deco.ts`), sur toutes les cartes.
  - **Premier départ du mont Haruna, du plateau et de la route 66** : la voiture partait d'une dalle de trottoir derrière la ligne ; elle part maintenant de la chaussée, comme à Miami.
- **Garage** (« une qualité vitrine ») : les véhicules sont posés au sol par une ombre d'appui sous les pneus, la laque reflète la pièce à sa place, les chromes ne brûlent plus, le sol a des carreaux posés un à un. Coût mesuré sur la puce du poste : +3 % environ. Les reflets des néons dans le vernis ont été remontés à la fusion, après comparaison en images : la première version les éteignait trop.
- « La course chine l'écran de démarrage on a un voile rouge qui prend tout l'écran » : au départ « Toute la muraille », la caméra recule de 8 m derrière la voiture et se retrouvait dans la porte rouge qui ferme la muraille. La ligne est avancée de 20 m (`decalage`, carte.json). `maps:check` refuse maintenant tout départ, sur toute carte, où un mur ou une porte passe entre la voiture et la caméra (`departsBouches`, `tools/maps/check.mjs`) : aucun autre cas sur les douze cartes.
- « Parfois j'ai une perte de focus sur le joystick virtuel c'est gênant en conduite » : cinq causes reproduites avec de vrais événements tactiles, en paysage, puis corrigées (`src/ui/drive/DriveScreen.tsx`, `Manche.tsx`, `manche.ts`). Les 76 pixels du bord gauche n'appartenaient pas à la zone du pouce (une règle du garage s'appliquait à la route, `src/app/paysage.css`). Un pouce qui décollait un instant perdait la direction : il retrouve sa base s'il se repose au même endroit. Parti loin sur le côté, il devait refaire tout le chemin avant de rebraquer : la base le suit. Un doigt de la main droite tombé à côté des pédales prenait le manche. Un doigt posé pendant le chargement restait sans effet. Côté pédales, un pouce sorti du pavé reprend les gaz en y revenant.
- « Par défaut au niveau des sons la musique doit être 20% les sons animation 30% et les sons moteurs et véhicules 90% en mode course. Au garage on passe la musique a 30% mais pas a fond pour pas choquer. On doit pouvoir régler les volumes depuis le garage » : cinq volumes indépendants (`src/state/mixage.ts`, `src/state/radio.ts`), « Musique en course » 20 %, « Musique au garage » 30 % (le volume de l'autoradio), « Moteur » et « Route » 90 %, « Animations » 30 %. Entre le garage et la route, la musique glisse d'un volume à l'autre en une seconde, sans pointe. Ils se règlent au garage (Réglages, onglet « Son ») comme pendant la sortie. Une valeur déjà choisie par le joueur est gardée ; les autres passent une fois aux nouvelles.
- « Ok aussi réduit encore le son de la musique dans le garage met le Idem que la course en fin de compte » (16 h 57) : « Musique au garage » passe de 30 à 20 %, comme « Musique en course ». Un téléphone resté aux 30 % passe tout seul à 20 % à la prochaine ouverture ; un autre volume choisi à la main est gardé (`sanitizePrefs`, `src/state/radio.ts`).
- « des camions transport […] dans les camion on custom souvent les cabine à fond » (19 novembre) et « Ok termine de régler le camion et sa canine » [cabine] (17 h 32) : **le camion est au garage**, neuvième véhicule. Tracteur à long nez de 6 m, trois essieux à roues arrière jumelées, nez qui bascule sur un six-cylindres diesel, 4 800 kg, 480 ch, 150 km/h, propulsion. Dessiné par le code, donc affiché « maquette » (`placeholder_camion`). Un adversaire de plus : Tonio Dix-Pneus.
  - **Sa cabine** : console de pavillon capitonnée avec poste CB, bascules et haut-parleurs, vingt cadrans cerclés de chrome, liserés ambrés, tapis à losanges, rideaux et couchette capitonnée. Le poste « Couchette » regarde vers le lit. Les vingt cadrans et le poste CB sont fixes ; le compteur à chiffres et les deux grands cadrans suivent la conduite.
  - **Ciel étoilé en roulant** : il ne se voyait qu'au garage. À la caméra embarquée, il se voit maintenant écran debout dans le camion, la Cox et le 4x4 (`src/scene/vehicle/cielEtoile.ts`). Écran couché, il reste au-dessus de l'image. Dans le van et le concept, le cadre montre la glace et le vrai ciel.
  - **Mode photo couché** : un véhicule de plus de 5,4 m tient en entier au-dessus de la barre (`degagerDeLaBarre`, `src/render/photo/framing.ts`) ; les autres cadrages n'ont pas bougé.
  - **Contrôles** : temps de référence et paliers de drift refaits sur les seize cartes ; les 60 rendez-vous de la carrière gagnables en camion, marge la plus serrée 3,7 %. Budget d'un six-roues porté à 92 appels de dessin (`appelsMax`, `tools/vehicles/build.mjs`).
- **Autocollants sur la laque candy** : la teinte de la laque passait par-dessus l'autocollant et l'effaçait, sur le hot rod d'origine comme sur toute caisse peinte en candy. L'autocollant garde maintenant sa couleur (`src/render/paint.ts`, `pmbLivA`) ; vues avant et après sur le hot rod, le concept et la Cox (nacrée, inchangée).
- « J'ai des pack de sons je sais pas si ça écrase les sons que ta préparé mais j'ai tjs les même sons » : un pack ne contient que de la musique et ne remplace aucun son de l'app. L'app rouvrait toujours sur le dernier morceau, depuis le début, aléatoire coupé : la lecture aléatoire est maintenant allumée d'origine, et l'app ne rouvre jamais sur le morceau qu'on vient d'entendre. Deux packs aux mêmes noms de dossiers s'écrasaient : ils s'ajoutent, sous le nom de leur pack (`withPack`, `src/audio/radio/catalog.ts`). Niveaux et passage d'un volume à l'autre mesurés, pas écoutés sur un téléphone.
- « Publié les carte et nouveaux véhicules » (24 décembre, 23 h 58) : **le buggy et le 4x4 sont au garage**, sept véhicules en tout, chacun dans tous les écrans (peinture par zone, jantes, livrées, néons, vue intérieure, conducteur, duel).
  - **Le buggy** : deux places à ciel ouvert, 720 kg, 85 ch, 142 km/h, moteur à l'air libre. Celui de l'établi se voit donc toujours, chromes compris (`engine.pose.apparent`). Le modèle libre de droits était trop grossier de près : la voiture est redessinée par le code à ses cotes, donc affichée « maquette » (`placeholder_buggy`). Ni lame, ni jupes, ni diffuseur.
  - **Le 4x4** : le modèle libre de droits, repris et complété (pare-buffle, treuil, prise d'air, galerie, jerricans, roue de secours, projecteurs de toit réglables sans faisceau, `lights.accessory`). 1 950 kg, 160 ch, 165 km/h, quatre roues motrices. Avec 190 ch, le NOS du Rodéo devenait trop facile.
  - **Deux adversaires de plus** : Zaza des Dunes (buggy) et Gégé Caillasse (4x4). Temps de référence, médailles de drift et du Rodéo recalculés avec sept véhicules.
- « pouvoir ouvrir le capot au garage et même en conduite pour voir notre moteur custom » (18 novembre), la suite : **le van et le 4x4 ont leur moteur**, un quatre-cylindres turbo diesel de treize pièces (vue éclatée, traitements, « Booster »), sous un capot qui s'ouvre, devient vitré ou se dépose. En sortie, il se regarde à la caméra Orbite, qui part alors de face ; à la Poursuite, la caisse le cache.
- **Trois cartes de plus**, quinze en tout (fin de la liste du 24 décembre), chacune relue par un second agent, tracés et bâtiments d'OpenStreetMap, monuments dessinés par volumes :
  - **Pise, la nuit** (6,2 km, quatre départs) : la tour, les murailles, les deux rives du fleuve et leurs façades qui s'y reflètent. La tour penche vers la rue, pas vers le sud comme la vraie, pour que cela se voie en roulant (`penche`, carte.json) : à valider.
  - **Milan, la nuit** (8,8 km, cinq départs) : la cathédrale au bout de la place, le château, les rails de tramway, un quartier de verre aux tours inventées (celles qui existent sont protégées).
  - **La côte australe** (17,6 km, cinq départs) : route de corniche, houle et rouleaux, eucalyptus, arche de bois, panneaux à kangourou.
- **Une seizième carte : les docks de Yokohama** (4,5 km, en boucle, zone Japon, relue par un second agent). Piste de béton entre les conteneurs, les grues et l'eau, faite pour la glisse : trois départs de drift (« Le rivage en S », « Entre les conteneurs », « La digue à ras des murs »), le tour complet, une course de nuit et une ligne de Rodéo. Le tracé suit de vraies voies du port (OpenStreetMap), avec deux petits raccords inventés, de 70 et 25 m, à la pointe ; les conteneurs, le navire et le pont sont dessinés, sans mot ni logo. Rien ne bouge encore dans le port. Une borne de test passe de 12 à 13 % : la Cox y freine davantage qu'ailleurs, à cause des virages serrés (`tests/unit/adversaire.test.ts`).
- **Choix du circuit en paysage** : les trois circuits du Japon et de l'Italie tiennent à l'écran sans défiler, dès 740 × 330.
- **Carrière, saison 5, « Dolce vita et grand large »** : douze rendez-vous sur ces trois cartes, de 250 à 450 $, finale en duel de nuit au bord de l'océan.
- **Fabrication des cartes** : deux fois plus rapide à Paris (80 s, puis 41 s), fichiers identiques à l'octet (`tools/maps/geom2d.mjs`, `bords.mjs`, `immeubles.mjs`).
- **Rodéo** : passé la ligne, chacun garde sa voie. Sur la neige à Pise, le van coupait celle de l'adversaire en rejoignant sa trajectoire de virage ; mesuré sur les 18 lignes droites, sept véhicules et trois météos, plus aucun contact.
- **Écran « Jouer » en paysage** : avec onze lieux, « matheysin » se coupait au milieu du mot et la tuile « Balade » sortait de l'écran. Tout tient, vu en 740 × 360, 844 × 390, 915 × 412, 390 × 844 et 1 440 × 810.
- **Pavés de Rome** : à dix mètres devant la voiture, la rue virait à l'enrobé uni. Au loin, les pavés se groupent maintenant par deux, quatre, huit, et la pierre se lit jusqu'au bout de la rue (`sol.ts`). Écart mesuré d'une image à la suivante à 60 km/h, pour ne pas scintiller : 8 → 13 sur 255 la nuit dans les phares, 5 → 6 le jour.
- **Places des villes** (Rome, Moscou, Paris, Pise, Milan) : leur sol se perdait en un aplat beige à quelques mètres. Des panneaux de sept mètres, plus ou moins usés et cernés d'un rang de pierre claire, se lisent maintenant depuis la route ; rien sur les talus (`sol.ts`).
- **Pins et cyprès** : leur tronc portait l'écorce claire à plaques des platanes de Paris (deux lots avaient pris la même valeur pour deux sens). Écorce rousse en hauteur, de jour comme de nuit (`materiaux.ts`, `pinsTerrasses.ts`).
- « j'aimerais ajouter un mode course avec plusieurs véhicules participants. Genre 3 ou 6 un vrai mode course. Le mode course actuel où on est solo devient un contre la montre » : **la course à trois ou à six est faite**. L'écran « Jouer » propose « Course » (3 ou 6 au départ, Facile, Normal ou Difficile) à côté de « Contre la montre », l'ancien mode seul en piste. Grille au départ, place affichée en roulant, classement à l'arrivée, « Revanche » avec les mêmes. Les rivaux courent avec la puissance du véhicule choisi, chacun dans sa caisse ; ils se suivent, se doublent et ne se traversent pas. Les modèles allégés des neuf véhicules (20 000 à 22 000 triangles) tiennent l'image. Gains : une base et une prime de place. Relue par un second agent : huit défauts trouvés et corrigés, dont un rival qui restait coincé derrière un véhicule arrêté, une place fausse au feu vert et un trafic figé quand la route se resserre. La difficulté se règle par nombre au départ et par niveau (`course.niveaux`, `public/assets/adversaires/adversaires.json`).
- « Tenir compte de tout ces nouveaux véhicules, modes et cartes pour le mode carrière. Il faudrait ajouter du Storyteling au mode carrière et peut être une animation d'intro. » : **histoire, intro et saison 6 faites**.
  - **L'histoire** : la bande de l'atelier (neuf personnages, un par véhicule) parle avant et après chaque rendez-vous ; l'enseigne du garage s'est éteinte, une lettre se rallume à chaque étape gagnée. Une intro en six tableaux ouvre la carrière, une fois, et se revoit. Textes et personnages : à valider.
  - **La saison 6, « La nuit des docks »** : douze rendez-vous de 300 à 600 $, dont huit courses à plusieurs. Le buggy, le 4x4, le hot rod et le camion ont chacun leur épreuve. Neuf rendez-vous des saisons 2 à 5 deviennent des courses à plusieurs ou des duels contre un rival nommé. Détail au cahier des charges, § 5.5.
  - Défaut trouvé en éprouvant ces courses : sous la pluie et la neige, un adversaire « Facile » accélérait autant que le joueur à fond, car ses roues patinaient de toute façon. Il pousse maintenant moins fort, à la mesure de son niveau (`moinsDeMordant`, `src/drive/adversaire/course.ts`). Vaut aussi pour les duels.
- « Genrere les sons du rideau alors en parallèle » : rideau de fer, néon qui meurt, néon qui se rallume. Écoutés par lui : « Ok pour les sons ».
- « Peut-être l'utiliser pour ajouter des musiques à la playlist genrerique. Sur des thèmes liés aux courses » : puis « Vas-y pour 'es musique » : six morceaux instrumentaux générés avec son forfait ElevenLabs (6 300 crédits), écoutés par lui (« Ok pour les musiques génère en encore on a pleins de styles de courses, asie, us , Italie, Australie, France, Moscou,... »), puis dix de plus (10 500 crédits), un par ambiance de course. L'Atelier FM compte vingt morceaux, lus au hasard. Où les ranger : « Les musiques générées passe les dans le dépôt publique. » Les conditions d'ElevenLabs interdisent d'en faire une banque de musique : ils ne servent que dans l'app (`CREDITS.md`). Le dépôt privé `PimpMyBichon-assets` n'existe pas encore.

### 24 décembre

- « Pour Tokyo je voudrais aussi une course en mode Shibuya a planifier. On avait une course Moscou avec Passage devant le Kremlin. Une course en mode muraille de Chine,... » **Cinq cartes neuves**, douze en tout, chacune relue par un second agent, avec cinq départs dont un de drift, ses temps de référence, ses médailles de drift et, sauf la Muraille, une ou deux lignes droites pour le Rodéo. Les tracés et les bâtiments sont ceux d'OpenStreetMap ; les monuments sont dessinés par volumes, sans nom ni marque.
  - **Tokyo, les néons** (10,2 km) : enseignes debout, écrans animés, viaducs, et la course « grand carrefour » qui traverse Shibuya.
  - **Moscou, le tour du Kremlin** (4,1 km) : remparts rouges, tours, cathédrale à coupoles, grand pont, quais ; pavés en rangs, neige sur les toits et les arbres.
  - **Rome, la nuit** (7,8 km) : de l'amphithéâtre à la coupole et retour par les quais ; façades ocre, pavés de basalte, pins parasols, terrasses.
  - **Spa, la piste des Ardennes** (7 km, boucle fermée) : vibreurs, dégagements où l'on roule, tribunes, forêt et brume.
  - **La Grande Muraille** (8,5 km) : on roule sur le chemin de ronde, entre les créneaux, d'une tour à l'autre. Chaussée portée à 11 m : à 9 m, la voiture butait sur une paroi invisible avant le parapet.
- **Carrière, saison 4, « Le grand voyage »** : douze rendez-vous sur ces cinq cartes, de 200 à 400 $, finale en duel sous la pluie à Shibuya. Faisable avec chaque véhicule, de série comme préparé (120 cas simulés).
- Vu en préparant ces cartes et corrigé aussi sur les anciennes : au mont Haruna et sur la route 66, des arbres et des cactus flottaient à plusieurs mètres du sol loin de la route ; à Paris, des cheminées dépassaient dans le vide ; les vitrines des immeubles de pierre étaient des rectangles clairs et vides, elles ont maintenant des rayons et des silhouettes.
- **Duel** : flanc contre flanc, quand l'adversaire se dégageait par l'avant, le joueur s'arrêtait net le temps d'une image. Il est maintenant poussé de côté jusqu'à ce que les voitures se séparent (`src/drive/adversaire/contact.ts`). Trouvé par le contrôle des nouvelles cartes, au départ de Rome.
- Après essai de `bbf0962` : « C'est plus simple à gérer. Aussi il faudrait améliorer la stabilité du véhicule en drift et en virage afin que ça facilite les manœuvres sans que ça fasse tout seul. Il faut que la direction soit franche mais souple ». Manche lâché, la voiture gardait son cap et filait au bord : il revient maintenant dans l'axe de la route en 0,7 s, et cette aide s'efface quand on braque, jusqu'à rien en butée (`PILOT.free.stable`, `courbureStable`). Rien ne suit la courbe ni ne ramène au milieu : sans braquer, on touche toujours le bord en virage. Pied levé ou plein gaz en virage, l'arrière partait jusqu'à 24° et se balançait : il sort de 6 à 10° et s'y tient (`SURVIRAGE.retenue`, `amortiGlisse`). En drift, la caisse ne balance plus (`DRIFT.ressort` sans dépassement), avec la même vitesse d'ouverture et de bascule. À fond, la voiture tourne autant qu'avant. Pouces simulés, contacts avec le bord par kilomètre, moyenne de Monaco (ville et circuit) et du mont Haruna, au sec : soigneux 2,1 → 0,7 ; nerveux 29,7 → 2,1 ; manche à fond ou lâché 13 → 2,3 ; sous la pluie : 1,1 → 0,4 ; 28,8 → 0,6 ; 11,7 → 0,9. Une première version (`62cb93d`), jamais publiée, freinait le volant à fond et supprimait la sortie de l'arrière : le contrôle complet l'a montré. Bancs d'essai dans `~/.claude/notes/pimpmybichon-outils/stabilite/` sur le poste.
- **Neige** : aucun flocon ne se voyait tomber, sur aucune carte ; ils étaient dessinés de dos, donc jamais affichés (`src/drive/scene/ciel.ts`). Il neige enfin pour de vrai, de nuit comme de jour.
- **Écran « Jouer »** : pendant que la route se lit, on voit « Le circuit arrive… », puis tous les choix s'affichent ensemble. Avant, le plan et les départs arrivaient après les autres boutons et les déplaçaient au moment d'appuyer : l'appui sur le moment ou la météo se perdait.
- **Passe complète de la CI** : la publication ne l'attend pas, mais deux parts sur onze n'aboutissaient plus. La machine de contrôle ne rend que 11 s de route en 5 minutes : les longs parcours (drift tenu, duels et leur arrivée, course finie depuis le départ, duel de la saison 3, course qui devient balade, manche et pilotage au doigt) ne tournent plus que sur le poste (`HORS_CI`, `tests/e2e/helpers.ts`), avant chaque publication.
- Après essai de `2c3665f` sur son téléphone : « On a encore du mal avec les virages en course. Il faut peut-être reduire la vitesse a laquelle le véhicule avance pour mieux gérer les virages tout en gardant une impression de vitesse. Idem pour les drift. Le rodéo super, un peu compliqué à gérer le départ. » **Allure réduite** (`PILOT.allure`, `src/drive/pilote.ts`), partout sauf en Rodéo : le compteur, le moteur, les rapports, le son et la caméra vivent comme avant, mais la voiture avance moins vite, et d'autant moins qu'elle va vite (100 au compteur : 72 km/h en vrai ; 200 : 111 ; 295 : 136). Lâcher les gaz ralentit enfin (de 100 à 60 en moins de 4 s, avant : presque rien) ; toujours aucun frein posé par l'app. Avec un pouce simulé, en retard et imprécis, les chocs par kilomètre d'un joueur qui lève le pied passent de 3 à 1,1 à Monaco ; en drift, sans jamais freiner, de 2,5 à 0,2 au mont Haruna. Les courses durent 15 à 50 % de plus : temps de référence et paliers de drift recalculés, records d'avant gardés dans la sauvegarde mais plus comparés (ils seraient imbattables).
- **Garder l'impression de vitesse** (même demande) : en ligne droite, la caméra de poursuite descend et s'approche avec la vitesse, le flou de côté s'allonge et de fins filets clairs filent sur les bas-côtés, jamais sur la chaussée ni au centre. Avant un virage serré, la caméra reprend tout son recul : la corde n'est pas plus cachée qu'avant. Rien ne change en Rodéo ni avec « moins de mouvement ». Limite mesurée : à 200 au compteur, le décor défile encore à 60 à 85 % de la vitesse d'avant, selon l'endroit de l'image. Pour plus, remonter `PILOT.allure` ou renforcer les filets (`CAMERA_ALLURE`, `src/drive/cameras.ts` ; `FILETS`, `src/drive/scene/filets.ts`). Au passage, un sursaut du décor sous un pont de Monaco, déjà en ligne, est supprimé (`Relief.ground`).
- **Départ du Rodéo** (même demande) : un seul geste. On appuie sur Gaz au deuxième feu rouge et on ne lâche plus ; le moteur monte vite et se cale tout seul au bon régime. Tenir Gaz depuis le début donne un départ correct, jamais une faute. La première laisse au moins 0,45 s pour appuyer sur RAPPORT. Un pouce qui déborde du bouton Gaz ne coupe plus les gaz. Les temps de l'adversaire et les médailles n'ont pas bougé.
- **Carrière, saison 3, « Le tour du monde »** : douze rendez-vous sur les sept cartes, avec du neuf : une médaille au score de drift, finir devant l'adversaire en duel, gagner un rodéo. Primes de 120 à 350 $. La finale est la grande boucle de Paris, de nuit, en duel Normal. Faisabilité mesurée par des conducteurs simulés, avec chaque véhicule de série puis préparé.
- Après essai de `5237f3c` : « le drift part un peu trop le vehicule fiare un demi tour complet » et « jai encore pour moi le vahicule qui tourne pas assez en classique » ; « paris est fluide et la map est maléioré cesst top ». Un appui bref sur DRIFT, manche à fond, visait un angle bien plus grand que l'appui tenu : 76 toupies sur 810 gestes essayés, plus aucune (43° au plus). Gaz ou frein enfoncé, la voiture perdait un quart de sa tenue en virage ; elle tourne maintenant 60 % plus fort plein gaz (rayon de 46 m au lieu de 75 à 100 km/h pour le concept). Avec un pouce simulé et des pédales tout ou rien, la vitesse d'entrée des dix virages serrés du circuit de Monaco passe de 63 à 92 km/h, sans contact. Paliers de drift et temps de référence recalculés : la conduite de référence vise 80 % de ce que tiennent les pneus (92 % avant), un joueur au pouce garde le même écart au temps d'or. À juger au pouce : trop vive ou pas.
- « elle tourne pas assez meme en braquant a fond » : deux courbes de réponse s'empilaient (la moitié de la course du pouce ne donnait que 12 % du braquage). Il n'en reste qu'une (35 %), et le rayon à fond est plus court de 27 à 29 % au sec ; à 180 km/h, une petite correction déporte moins qu'avant. Un pouce simulé, en retard et imprécis, touchait le bord 7,8 fois par kilomètre au circuit de Monaco : 0,3 maintenant, en allant plus vite. Temps de référence et paliers recalculés : l'or est jusqu'à 10 % plus exigeant à Monaco.
- « passer un peu sur les trotoires sans rebondir dessus comme un mur imaginaire » : chaque carte dit la place libre jusqu'au premier obstacle réel (`MapRoute.bords`, 1,5 m au plus, contrôlé par `maps:check`). La voiture monte la bordure, roue par roue, avec une secousse, une courte vibration et un léger ralentissement. La largeur du véhicule grossissait avec le cap de la route, jusqu'à 20 cm de trop de chaque côté : corrigé.
- « des qu'on frole les bords ca casse le drift » : un frôlement ou deux roues sur le trottoir ne coûtent plus rien ; seul un vrai choc coupe la glisse, et le doigt resté sur DRIFT la relance.
- Relecture de la conduite : gaz à fond et volant trop braqué, le concept partait deux à trois fois plus souvent en tête-à-queue. La poussée prend au plus 75 % de l'adhérence arrière (`SURVIRAGE.gazMax`) : 19 toupies au lieu de 97 sur le même essai. Les barres posées entre deux panneaux de virage coupaient la place libre à 77 endroits : elles suivent maintenant le bord.
- « certains ecran etaient superposé (test en vue paysage) » : tour de tous les écrans en 844 × 390, 780 × 360 et 740 × 330, texte normal à très grand. Volets de l'intérieur, bouton « ? » des panneaux, mode photo, nuancier, cartes de mode, départ choisi, compteur de drift, écrans d'arrivée. Deux parcours permanents (`paysage-superpositions`, `sortie-superpositions`).
- Le concept se personnalise : les jantes, pneus, volants, pommeaux et sièges du catalogue se montent, les siens restent « D'origine » et le choix par défaut. Ses pneus comptent dans la tenue de route comme sur les autres véhicules. Relu par un relecteur indépendant : le bouton qui remet tout s'appelle « Tout d'origine » (deux boutons portaient le même nom), l'adversaire d'un duel garde ses propres roues, et les volets passent à la ligne debout aussi. Restent, mineurs : changer de jante démonte un instant le pneu si le fichier n'est pas encore en cache ; un fichier de volant illisible laisse la voiture sans conducteur ; un siège choisi peut être sous le bas de la liste à l'ouverture.
- Relecture du score du drift par un relecteur indépendant, puis correction. La météo est figée au départ et les records sont tenus par météo (ceux d'avant s'affichent « Ancien record »). Glisser hors des virages cuit les pneus : au-delà de 1,5 s, le virage ne paie presque plus tant qu'on n'a pas roulé droit. Une portion refaite en marche arrière ne paie plus. D'un virage à l'autre d'un S, relever puis reposer le doigt ne coûte rien. Un départ de moins de quatre virages n'est plus proposé en drift (Front de mer, Le Louvre). Paliers refaits : l'or monte d'environ 17 %, l'argent passe de 60 % à 50 % de l'or pour rester aussi accessible. Paliers refaits une seconde fois le même jour, voir « Médailles du drift » ci-dessous.
- « mode accélération pure avec Nos, on place le Nos et des passages de rapport au bon moment » (demande du 18 novembre) : la mécanique est écrite (`src/data/rodeo.ts`, `src/drive/adversaire/droite.ts`). Départ, passages et NOS notés parfait, correct ou raté selon le régime ; sur 400 m, tout rater coûte 1 à 2 s. Le mode se joue maintenant : ligne droite de 400 m ou 1 000 m contre un adversaire, chacun sa voie, trois boutons (Gaz, Rapport, NOS), faux départ retenu une demi-seconde, revanche en trois secondes, records et médailles par ligne, véhicule et météo. Lignes à Miami, Paris, au plateau matheysin et au mont Haruna, déclarées par `droites` dans map.json ; la route 66 n'a pas de ligne assez droite.
- Relecture de Paris : la tour était prise dans un faux immeuble de la base de données, visible aussi sur la vignette ; corrigé, fonds refaits. Les cinq courses se finissent. Repris le même jour, voir « Paris de près » ci-dessous.
- Cartes hors de France : le relief vient d'une source choisie par la fiche de la carte (Japon, États-Unis, monde). Données réelles du mont Haruna (9,9 km, 17 épingles, pour le drift) et de la route 66 (13,7 km) téléchargées, puis habillées : brume, cèdres, miroirs et lanternes au Japon ; désert, cactus et village de bois en Arizona. Quatre départs chacune. Tout est décrit dans carte.json (`tools/maps/habillage.mjs`), réutilisable pour les prochaines cartes.
- Paris de près : quais et places pavés, abords et rives des ponts, immeubles sans pan aveugle le long de la route, traînées des lampadaires sur la Seine, trou au pont de la tour bouché, enseignes qui ne se chevauchent plus.
- Médailles du drift : l'or est au-dessus de tout conducteur simulé qui ne freine jamais, le bronze à la portée d'un maladroit neuf fois sur dix, et deux virages ne suffisent plus à l'or (« L'avenue à fond » n'est plus proposée en drift). Plus de zone rouge ni de « Redresse ! » : la voiture ne part plus en toupie, et la branche du tête-à-queue est retirée de la conduite.
- Tutoriels de la carrière, du duel, du drift et du rodéo ; à la manette, le bouton de droite fait DRIFT et Start met en pause ; un appel ou un écran éteint laisse la course en pause ; en drift, la conduite assistée a son propre réglage, coupé d'origine.
- Le menu des lieux montre les sept cartes sans rangée coupée en paysage.
- Passe complète de la CI : trois parcours périmés, trois trop lents pour la machine de contrôle ; onze parts au lieu de huit.

### 23 décembre

- « par defaut il faudrait retirer la direction automatique ca enleve le plaisir de conduire » : direction libre par défaut dans tous les modes, à la place du choix du 19 novembre. Le réglage s'enregistrait même sans avoir été touché : une sauvegarde d'avant repart une fois sur la direction libre, puis le choix du joueur est gardé. « Conduite assistée » reste dans les réglages de la sortie, et le tutoriel « Sur la route » dit où la trouver.
- « Améliorer le mode drift » : le score. Marteler DRIFT en ligne droite rapportait 37 000 à 70 000 points à Miami, pour un or de 900 à 9 760 ; il reste maintenant sous le bronze pour chaque véhicule (test unitaire). Le virage paie, tenir monte le multiplicateur, DRIFT se tient au doigt avec le plein gaz (en portrait, le manche poussé plus haut que Gaz), le bouton n'est prêt que si l'appui agit. Paliers refaits par véhicule et par météo sur les quatre cartes, records par véhicule. Les scores d'avant restent dans la sauvegarde, sans être proposés : ils ne sont plus comparables. Règles au § 5.5 du cahier des charges. Rien d'essayé sur téléphone.
- « Améliorer le mode drift », le spectacle : fumée de pneus qui prend la couleur des néons et traces de gomme au sec, gerbes sous la pluie, poudre et sillon sur la neige ; le compteur montre l'angle, ce qui paie (« Plein tarif », « Enchaîne ! », « Redresse ! ») et la prochaine médaille ; trois sons repris des nôtres et une vibration à chaque cran, avec un réglage.
- « Plein de nouvelles courses » : un départ peut avoir sa propre arrivée (`MapStart.arrivee`). Huit courses de 1 à 2,1 km : Front de mer, L'avenue à fond, L'épingle et le tunnel, Des quais aux hauteurs, Du Rocher au Casino, La dégringolade, La grimpe, Au bord du Grand Lac. « Lacets des lacs » s'arrête à 1 100 m au lieu de 14 520 m. En balade, la ligne d'une course ne compte pas : on garde toute la route et le volant.
- « Paris sur le long de la Seine avec les monuments » : boucle de 11 km par les deux rives, 25 ponts, 18 monuments, immeubles à toits de zinc, platanes, bouquinistes, cinq départs. Les monuments et les quais viennent de listes par carte (`reperes.json`, `carte.json`) et d'outils réutilisables pour les prochaines villes (`tools/maps/permanent.mjs`).
- Le choix du lieu passe à deux colonnes d'affiches dès quatre lieux : avec Paris, la dernière carte était coupée en portrait.
- Parcours périmés remis d'équerre, passe complète de la CI en huit parts. La galerie des véhicules cachait « Retour » en portrait : elle est plafonnée et défile.
- « certains ecran etaient superposé (test en vue paysage) […] c'est le notif au centre » et « le message du driften exeplication […] reste que 3s secondes après le départ puis disparaisse » : l'avis de nouvelle version devient un bouton du menu de pause (il flottait par-dessus ses boutons et l'écran de fin) ; l'indication jaune (« Freine », « Relâche les gaz ») passe en bas au milieu en paysage (elle couvrait le score de drift et la position du duel) ; sur 780 px de large ou moins, le chrono et la position du duel remontent en haut (ils tombaient sur la voiture depuis que la mini-carte est dans le bandeau) ; l'aide du drift s'efface trois secondes après le vert. Contrôle permanent : `sortie-superpositions.spec.ts`.

### 20 décembre

- Reprise du travail et du suivi horaire après une nuit sans déclenchement. La tâche de la session Linux doit produire un bilan et reprendre le prochain lot vérifiable. Elle conserve les changements locaux et laisse la publication à une demande explicite.
- Correction locale des trois parcours complémentaires en échec lors de la dernière publication. Voir la [passe 26](#reprise-garage).
- En attendant la reprise horaire, optimisation des [reflets sur route mouillée](#miroir-route) et mesure à Monaco sur le coupé.
- [Campagne et virages](#tunnel-drift). Recentrer la grille, indiquer aussitôt la cause d’un objectif perdu, permettre le drift sous les gaz et distinguer à l’oreille la courbe normale, le virage serré et la glisse.
- Suivi de midi lancé à 12 h 14 après la passe 28. L’accès local fonctionne de nouveau. La [passe 29](#sonde-route) réduit les pointes de calcul des reflets sous la pluie à Monaco.

### 19 décembre

- « lance toutes les améliorations que tu avais planifiées ». Poursuivre les chantiers de la feuille de route avec le comparatif consultable en direct.
- Publication de la marge en virage et des revêtements. Le test de taille des commandes mesure désormais tous les boutons visibles au même instant pour éviter qu’un bouton disparu au départ bloque le contrôle suivant. Le minimum de 48 px est conservé.
- Travail local sur la continuité des abords, le relief, les quais, les ombres des véhicules, les départs et scores de drift et les épreuves sans NOS. [Repérage des modèles](VEHICULES_CANDIDATS.md) sans import.

### 17 décembre

- Deuxième publication demandée après les essais du plateau. Les films et l’album restent sur le poste.
- Publication des passes 12 à 18. Les 29 parcours essentiels passent sur le poste et sur GitHub Actions. En local, 2 286 tests unitaires réussis et deux ignorés après relance des tests des outils hors du bac à sable. Le revêtement et la marge en virage font partie de la livraison suivante.
- Comparaison de l’éclairage sur le coupé, la Cox et le van à Monaco. Les réglages de conduite restent inchangés.
- Conduite validée par le joueur. Suite du plan sur le bord de mer de Monaco, avec comparaison des vues de poursuite et d’habitacle.
- Reprise après la vidéo de Monaco du 16 décembre à 20 h 01. Le joueur décrit un écart brutal au moindre mouvement de souris, suivi d’un quasi-arrêt et de tangage. [Essai reproduit et corrections](#direction-souris).

### 16 décembre

- Le joueur signale un manche trop sensible et l’impression que le véhicule change de direction en virage. L’arrêt est devenu plus rare, mais le ralentissement reste excessif. Priorité donnée à la conduite avant de reprendre les décors.

- La suite du rendu du littoral porte sur le relief des quais de Monaco, les pins et les plantations aux abords des circuits. Les cinq nouveaux chapitres incluent une vue en poursuite sur ordinateur et en portrait.

- Suite du plan de rendu 3D. Les cinq nouveaux chapitres du comparatif montrent les entrées d’hôtel, les vitrines et les reflets des néons sur le sol, dont une vue en conduite au format téléphone.

- En virage, un simple contact avec le bord arrête parfois le véhicule. Le joueur demande un léger ralentissement, une caisse stable dès les petites corrections au joystick et des étincelles au contact. Ces trois points sont réalisés en local et détaillés au § 4.
- La version `eb8a566` est [en ligne](https://cdelalande38.github.io/PimpMyBichon/). Le contrôle des 29 parcours essentiels et la publication ont réussi. La suite du plan de rendu commence en local par les murs du garage et la réflexion du sol. Voir la onzième passe ci-dessous.

### 15 décembre

Rapprocher le rendu des scènes de conduite d’une ambiance cinématographique en gardant les véhicules et circuits du jeu. La sixième passe ajoute l’aurore, des installations de plage, des façades en relief et des projections d’eau. Les captures originales restent disponibles pour le direct.

### 14 décembre

Améliorer la prise en main et le rendu 3D du jeu existant. Travail local, avec les modèles et les sons du dépôt.

- En paysage, déplacer le pouce gauche verticalement ne change plus les gaz ou le frein. Le bouton de frein, la gâchette et les touches ↓ ou S permettent de reculer après 0,42 s à l’arrêt. La vitesse est limitée à 12 km/h. Le cadran indique R. Lâcher pour s’arrêter ou accélérer pour repartir. Le manche en portrait garde ses trois fonctions.
- Le menu de pause propose de reprendre, recommencer, régler la sortie et rentrer. Échap ou P coupe et reprend la course. La progression part de la grille choisie et compte les tours du format.
- Les quatre cartes se refabriquent avec un gabarit dans `fabrication.largeurMin`. Minimum de 7,5 à 9 m selon le parcours et le nombre de voies. Dans les courbes de rayon inférieur à 65 m, minimum de 9 à 10 m avec 24 m de marge de chaque côté. Le lissage par paliers conserve la géographie et limite le déplacement à 12 m. Les épingles les plus serrées de Monaco restent autour de 9 m de rayon.
- Le frein répond plus vite et un choc franc coûte de la vitesse à la relance. La direction reste disponible. L’indication « Freine » estime la vitesse à viser dans la courbe selon le véhicule, les pneus et la météo. Cette aide visuelle est coupée en automatique et en drift. L’adversaire en Difficile freine sur sa trajectoire. Temps de référence, médailles et paliers de drift recalculés.
- En duel, la grille et les dépassements tiennent compte de la largeur à venir. En balade, le pilote anticipe les épingles sur sol glissant. À Monaco, les postes de travelling vérifient la ligne de visée après avoir contourné un premier obstacle.
- Garage recadré, rampes au plafond et reflets du carrelage adoucis. En sortie, meilleure séparation de la silhouette, de la chaussée et du relief. Feux rouges et halos placés sur les optiques du modèle, ombre de proximité et sapins ajourés. Aucun téléchargement supplémentaire pour ces effets.

**Deuxième passe, du garage à la grille**

- Les cinq véhicules apparaissent avec leurs vignettes de série issues du garage 3D. La pastille suit la peinture sauvegardée. La vitesse indiquée correspond au modèle de série. La fiche précise la masse et la transmission.
- L’ouverture automatique du panneau recadre le véhicule comme un agrandissement manuel. Le menu Jouer présente le prochain rendez-vous de carrière, les quatre modes libres, les trois destinations et les deux parcours de Monaco. Les miniatures sont précachées. Pour les refaire après un changement de modèles ou de décors, utiliser `node tools/captures/catalogue.mjs` avec la prévisualisation locale active.
- Avant de partir, le plan est calculé à partir du rail de la route déjà chargée. Il marque le départ en vert et le trajet restant en ambre. La distance et l’objectif or suivent le départ, les tours et les règles du bilan. À Miami, avec le concept sous la pluie, le trajet passe de 4,7 km depuis Ocean Drive à 1,2 km depuis la 41ᵉ rue. Le temps pour l’or passe de 2 min 11,4 s à 39,5 s.
- Le comparatif conserve les vues de la première passe et ajoute sept étapes déclinées en portrait, en paysage et sur ordinateur. Les références des menus ont été prises après la première passe de rendu, juste avant le travail sur les menus. La marche arrière a seulement une vue après. Deux prises en mouvement ou en pause peuvent montrer des endroits différents.

**Troisième passe, carrière, reprise à 17 h 35**

- Le départ d’une épreuve à moto ou en voiture utilise la même condition que le bilan. Si le véhicule actuel est incompatible, les vignettes des modèles disponibles remplacent le bouton de départ. Le joueur choisit lui-même son modèle et conserve ses réglages de garage. Le chrono de médaille apparaît après le choix du bon véhicule. Le départ reste une action distincte.
- En fin de course, passer à une épreuve qui impose un changement de famille ramène à la fiche de carrière. Un véhicule déjà compatible permet toujours d’enchaîner directement. La progression, les primes et les conditions imposées restent inchangées.
- Les cartes de carrière utilisent les décors précachés. La première course et « La Mure à moto, de nuit » disposent de références dans les trois formats. Pour les rejouer sur une sauvegarde de test éphémère, ajouter `carriere` à la commande de prise de vues du § 6, par exemple `node tools/captures/comparatif/menus.mjs apres carriere`.
- Les 49 tests unitaires ciblés passent. Trois parcours Chromium sur téléphone émulé confirment le choix de la moto et son chrono jusqu’à la grille, le passage de la saison 1 à la saison 2 et le départ avec Entrée depuis les réglages. Le test de changement de saison a été relancé avec succès après une recompilation en cours de parcours. Pour le reproduire, laisser le contenu de `dist/` stable pendant les essais.
- À la fin de cette passe, le comparatif autonome comptait 15 chapitres et 33 vues, dont 32 paires et une vue de la marche arrière. Navigation, cadrages, plein écran et curseur vérifiés hors ligne. En paysage, les deux choix de moto sont visibles avec l’objectif et la prime.

**Quatrième passe, 3D des cartes et des véhicules**

- Les quatre cartes utilisent le nouveau ciel et le nouveau bitume. Au sec, le soleil plus bas allonge les ombres et la brume sépare les crêtes selon leur distance. De nuit, le ciel éclaire les silhouettes des arbres et les reflets des lampes se fragmentent dans les irrégularités du sol mouillé.
- À Miami et Monaco, les palmiers ont des feuilles courbes et ajourées. Les façades ont des baies en retrait, des montants et des vitrines. Les corniches et les avancées sont fusionnées avec les murs après le calcul des collisions. Le profil Économie omet ces saillies. Les cartes conservent leurs tracés.
- Les cinq modèles du dépôt restent personnalisables. Le grain des peintures suit la tôle en mouvement, la finition règle les reflets et les vitres les restituent sans rendre le poste de conduite opaque. Les phares utilisent les positions des optiques. Le cache des véhicules survit au remontage immédiat de la scène en développement.
- Pour le direct, ouvrir [Miami dans l’album](../captures/decembre/Comparatif.html#palmiers) ou appuyer sur **3**. Les six paires 3D se suivent. Miami de nuit, Monaco en ville et les lacets montrent la pluie. Le circuit du port, le Bobber et la sportive montrent le jour au sec.
- Prises de vue réelles du jeu dans Chromium avec SwiftShader, qualité maximale, définition 1 200 × 675. Caméra, point kilométrique, peinture et météo identiques dans chaque paire. Les gouttes en suspension et la réduction automatique de qualité sont désactivées pour la prise. Les références proviennent du code local précédant cette passe. Sur la copie de référence, le double montage de React en développement a été désactivé pour garantir la présence du conducteur et des roues.
- Avec le soleil à 26°, l’ombre d’un van de 2,60 m peut atteindre 5,28 m. Le plan de projection s’étend désormais du côté de l’ombre, selon la hauteur et la direction du soleil. Sa limite est de 6 m.
- Sur les six vues, le nombre total d’appels de dessin reste identique avant et après. Le nombre de triangles à l’écran augmente de 0,12 % à 4,03 %. Ces mesures sur images fixes ne donnent pas la cadence sur téléphone.

| Vue | Appels de dessin du décor | Appels de dessin au total | Triangles supplémentaires |
| --- | ---: | ---: | ---: |
| Miami, coupé | 41 | 97 | 6 684 |
| Monaco, Cox | 49 | 109 | 4 803 |
| Plateau, coupé | 69 | 125 | 382 |
| Port, van | 60 | 117 | 3 126 |
| Miami, Bobber | 32 | 71 | 5 204 |
| Plateau, sportive | 52 | 92 | 2 062 |

**Contrôles de la quatrième passe**

- Compilation de production, typage, analyse statique et contrôle du dépôt réussis. Le contrôle du dépôt signale six avertissements sur les noms d’hôtes externes présents dans les fichiers compilés. Suite unitaire complète avec 2 229 tests réussis et 2 ignorés.
- Les deux vues du garage proviennent de la version compilée, menu ouvert dans les deux orientations. L’album autonome contient 21 chapitres et 39 vues, soit 38 paires et la marche arrière. Navigation, accès direct aux chapitres, plein écran, curseur et cadrages vérifiés hors ligne dans Chromium. Le fichier pèse 60,7 Mo.
- À contrôler en roulant sur téléphone, les reflets sous la pluie, le profil Économie et le passage au poste de conduite. Sur les vues de jour, quelques raccords anguleux du terrain restent visibles à distance au port et sur le plateau. Aucun nouveau modèle de véhicule ni nouvelle texture externe. Aucune publication.

**Cinquième passe, stabilité de conduite et raccords des 14 et 15 décembre**

- Dans le circuit de Monaco à 1 470 m, la caméra de poursuite pouvait rencontrer une façade en balayant le virage puis se hisser au-dessus du toit. Son recul reste maintenant dans la rue grâce à un recentrage progressif. Les sondes de terrain et d’obstacles restent actives. Elles ne lisent le niveau inférieur que sous une surface haute.
- Le store écarte déjà les commandes manuelles en pilote automatique. En direction assistée, le manche déplace la cible du pilote. Le cap de déplacement et l’angle de carrosserie sont maintenant distincts en poursuite et lors du retour en automatique après une glisse. Le recul à l’accélération varie sur 160 ms. La vibration de vitesse culmine à 5 mm et celle du NOS à 9 mm.
- La position suit toujours la courbe de Catmull-Rom du tracé. Une tangente de B-spline cubique stabilise le cap et la pente entre deux points du rail arrondis au centimètre. Le pilote calcule sa trajectoire avec la dérivée exacte de la courbe. Les chronos de référence restent identiques sur les quatre cartes, contrôle effectué avec `npm run courses:temps -- --verifier`.
- Dans les rues parallèles, les profils du terrain se rejoignent près de la ligne équidistante des deux rues. Un léger recouvrement en pente comble l’intervalle entre deux rangées. Sur le Plateau, chaque grande maille reprend les sommets de la grille fine sur leur frontière commune. Un test du maillage synthétique vérifie que seul le pourtour extérieur reste ouvert.
- Les glissières ont un profil à double onde. Le béton des trottoirs comporte des joints et des grilles d’évacuation. Les massifs suivent la hauteur des triangles de terrain, avec des sondes pour éviter les voies, les trottoirs et les bâtiments. La géométrie est instanciée sur les profils Standard et Max, absente en Économie.
- Le contrôle des quatre cartes avec `npm run maps:check` couvre 818 710 points de chaussée et d’accotement. Aucune intrusion du terrain ou de l’eau. La carte la plus lourde est celle du Plateau, à 11,97 Mo sur les 12 Mo prévus.
- Au contact d’une glissière, un amortisseur à régime critique ramène le cap de la carrosserie vers celui du mouvement. Le pilote de référence en drift suit la direction de déplacement, y compris au contact du bord. Les scores de référence ont été recalculés pour les quatre cartes et vérifiés avec `npm run courses:drift -- --verifier`. Les pourcentages de médaille et le calcul des points restent identiques. Les cibles en points ont changé selon le départ et le véhicule.
- Le test de glisse de 60 s à Monaco-ville sous la pluie relève désormais zéro inversion de cap supérieure à 0,3° entre deux images consécutives au contact. Il en signalait trois pendant la mise au point.
- Le [comparatif hors ligne](../captures/decembre/Comparatif.html#poursuite) ajoute cinq prises appariées. La touche **4** affiche le virage sur le circuit, puis la flèche droite passe aux quais, aux versants, à la promenade et aux trottoirs. Le test Chromium valide les 26 chapitres et les 44 vues, dont 43 paires.

**Rejouer les secousses**

Avec les cartes fabriquées, lancer `npm run test -- tests/unit/drive-tremblote.test.ts`. Le test reproduit la conduite du concept de série sous la pluie, caméra de poursuite, projection portrait 390 × 844. Après une prise de vitesse jusqu’à 120 m, la durée de chaque image varie entre 16 et 50 ms avec la graine 7. Le manche alterne 1,6 s à +0,46, 2,2 s à −0,37 et 2,2 s au neutre. Le pic est le plus grand écart absolu de la position verticale du centre du véhicule entre deux images successives. Ces écarts mesurent le cadrage. La fréquence de rendu sur GPU mobile reste à contrôler.

Les mesures suivantes couvrent 160 s par scénario, après la première seconde de stabilisation. La scène de poursuite de l’album illustre le même virage en paysage à 30 Hz, avec le coupé à 1 470,024 m dans les deux versions. Elle ne sert pas au calcul des pixels.

| Parcours sous la pluie | Commande | Pic vertical avant | Pic vertical après |
| --- | --- | ---: | ---: |
| Monaco, circuit | Pilote automatique | 121,0 px | 1,5 px |
| Monaco, circuit | Assistance, gaz à fond et manche alterné | 52,7 px | 5,1 px |
| Monaco, ville | Direction libre, même manche | 136,0 px | 5,2 px |
| Plateau | Assistance, gaz à fond et manche alterné | 8,5 px | 3,5 px |
| Miami | Assistance, gaz à fond et manche alterné | 9,4 px | 5,1 px |

Un second essai de 40 s part de 1 350 m sur le circuit de Monaco. Il croise cinq véhicules et quatre commandes (automatique, assistance au neutre, assistance au manche et direction libre). Sur ces vingt passages sous la pluie, le pic vertical maximal atteint 7,8 pixels. Les mesures utilisent la projection du banc de test et la taille de référence de chaque véhicule.

**Contrôles du 15 décembre**

- Compilation, typage, analyse statique et contrôle des cartes réussis. La suite unitaire compte 2 237 tests réussis et 2 ignorés. La garde du dépôt ne signale aucune erreur et conserve ses six avertissements de noms d’hôtes externes.
- Le parcours Playwright `sortie-clavier.spec.ts` passe sur la version compilée en mode Économie avec un téléphone émulé. Entrée passe de l’aperçu au volant, puis le conducteur désactive l’aide, accélère, déclenche le NOS, braque des deux côtés et freine jusqu’à l’arrêt. L’essai passe du portrait au paysage.
- Le contrôle des assets aboutit avec un avertissement existant. Le fichier brut du concept de remplacement déclare 109 primitives pour une cible de 80. En jeu, la préparation regroupe les géométries compatibles par matériau.
- L’album a été vérifié en mode hors ligne. La [vue côte à côte du virage](../captures/decembre/presentation-poursuite.png) est disponible séparément. Les tests WebGL utilisent le rendu logiciel de Chromium. La cadence sur téléphone physique reste à mesurer.

**Sixième passe, lumière et décors du 15 décembre**

- **Aurore** est disponible au départ et pendant une sortie libre, sur les quatre cartes. Le soleil est à environ 10,7° au-dessus de l’horizon, côté mer à Miami. Sa direction commande la voûte, le contre-jour des nuages, les ombres et la lumière réfléchie. La pluie et la neige ont un ciel couvert distinct. La nuit reste le choix par défaut.
- Le passage entre les trois moments conserve la météo. Les défis et statistiques comptent l’aurore comme une sortie de jour. Les rendez-vous de carrière gardent leurs conditions imposées. Les réglages libres retrouvent leur valeur en quittant la carrière.
- Sur la portion rectiligne d’Ocean Drive, le sol passe du parc au sable par un chemin. Sept postes sur pilotis, des parasols, des chaises longues et des barrières suivent le chargement des tronçons. Chaque tronçon du parc ajoute un seul maillage. Le contact avec le sol de la route et les trajectoires restent inchangés.
- Les façades de Monaco et de Miami reçoivent des stores inclinés et des balcons à garde-corps vitrés. Les baies sont réparties dans la hauteur disponible. Les dos des chevrons montrent leurs traverses. Les glissières de virage ont deux nervures qui accrochent la lumière.
- Sous la pluie, deux jets partent des centres des roues arrière, ou d’une seule roue sur une moto. L’eau suit le mouvement du véhicule et les feux la colorent à proximité du pare-chocs. Le sillage disparaît à l’arrêt, en marche arrière et à couvert. Il est désactivé avec la réduction des animations. Le mode Économie évite aussi les volumes du parc et les balcons supplémentaires.
- La touche **5** ouvre [la nouvelle série](../captures/decembre/Comparatif.html#lagune). Les deux premières comparaisons passent de **Jour** à **Aurore**, au sec. Les quatre suivantes conservent le même moment et la même météo. La dernière montre le choix du ciel dans le menu. Le banc de capture utilise le vrai moteur, une caméra fixée et la qualité maximale. Les images de conduite sous la pluie masquent les gouttes devant la caméra pour faciliter la comparaison.

**Contrôles de la sixième passe**

- 2 246 tests unitaires réussis, deux ignorés. Les 23 tests de ligne de commande ont été exécutés à part. Les 2 223 autres réussites incluent les simulations de conduite, les règles de la scène et la validation des aménagements. Les quatre cartes passent `maps:check`. Le contrôle des 161 modèles conserve l’avertissement du fichier brut du concept, avec 109 primitives pour une cible de 80.
- Compilation et analyse statique réussies. Le contrôle du dépôt relève six avertissements de noms de domaines externes dans les dépendances compilées et la licence du concept. Les modèles, textures et tracés restent identiques. Les données facultatives `terrasses` et `promenade` viennent des fichiers `carte.json`. Le générateur rattache la promenade au rail et le chargeur contrôle sa direction, ses limites et les coordonnées des éléments. Les fichiers de trajet gagnent 352 octets pour Miami et 17 octets pour chacune des cartes de Monaco.
- Le sélecteur Aurore est vérifié sur le site compilé en 390 × 844, 844 × 390 et 1 366 × 768. Les boutons conservent une zone de 48 pixels minimum. Les 33 chapitres et 53 vues du [comparatif](../captures/decembre/Comparatif.html#lagune) fonctionnent hors ligne dans Chromium. Une [image côte à côte](../captures/decembre/presentation-lumiere.png) sert de secours.
- Mesure sur la vue arrière de Miami sous la pluie à 567 m, qualité Max. Le moteur passe de 158 à 161 appels de dessin et de 302 565 à 323 329 triangles. Le passage au même endroit sur téléphone physique reste à mesurer. Les captures WebGL ont été faites avec le rendu logiciel de Chromium.

**Septième passe, matières du véhicule et port du 15 décembre**

- Sur le boulevard de Monaco-Ville, la promenade suit le terrain. Des bancs, des jardinières et des lanternes bordent le garde-corps. Les neuf voiliers au mouillage restent au niveau de l’eau. Les aménagements viennent de `carte.json` et se chargent avec les tronçons. Ils laissent le tracé et les collisions inchangés.
- Sous la pluie, une pellicule d’eau modifie les reflets de la peinture et des vitres sur les deux véhicules d’un duel. Les gouttes restent attachées aux pièces quand on tourne la caméra. Leur relief s’estompe à distance pour éviter le scintillement. Le garage garde ses matériaux secs.
- Sur la moto, la visière fumée, les liserés du casque, l’encre sur les bras et les coutures du jean suivent le squelette du pilote. Le modèle garde ses quatre passes de rendu.
- À Miami, les palmiers portent de jeunes pousses. Les feuilles laissent filtrer le soleil et leurs extrémités bougent avec le vent. La réduction des animations coupe ce mouvement. Le mode Économie évite aussi les pousses supplémentaires, le port détaillé et les gouttes sur les véhicules.
- La touche **6** ouvre [la vue du port](../captures/decembre/Comparatif.html#belvedere). Les six comparaisons conservent chacune les mêmes conditions de lumière et de météo, le même cadrage et le même véhicule. **D** place les vues côte à côte.

**Contrôles de la septième passe**

- 2 249 tests réussis, dont 23 tests de ligne de commande exécutés séparément. Deux tests ignorés. Compilation, analyse statique et validation des quatre cartes réussies. Les six avertissements du contrôle du dépôt concernent toujours les domaines externes. Le contrôle des 161 modèles signale les 109 primitives du concept brut pour une cible de 80.
- [L’album hors ligne](../captures/decembre/Comparatif.html#belvedere) contient 39 chapitres et 59 vues. Navigation, cadrages, curseur et plein écran vérifiés dans Chromium. Les captures [du port](../captures/decembre/presentation-port.png) et [du motard](../captures/decembre/presentation-pilote.png) sont aussi disponibles séparément.
- À 1 220 m sur Monaco-Ville, la vue de profil de la Cox à l’aurore passe de 147 à 149 appels de dessin et de 291 173 à 299 275 triangles en qualité Max. La vue de nuit sous la pluie passe de 108 à 110 appels et de 255 727 à 262 674 triangles. Chromium utilise ici un rendu logiciel. La vue du coupé sous la pluie à Miami reste à 103 appels de dessin. La cadence sur téléphone physique reste à mesurer.

**Huitième passe, les 500 mètres d’Ocean Drive du 15 décembre**

- Entre les mètres 244 et 744, les entrées de 19 hôtels suivent la position des façades. Les marquises, éventails en céramique, éclairages des portes et corniches rejoignent les lots de la plage. La végétation basse est écartée des portes. Les objets fixes prennent part à la carte d’ombre existante. Les tubes lumineux reprennent la couleur du verre dans les reflets.
- Le constructeur des cartes combine les relevés CC0 de normale, de luminance et de rugosité en deux textures. La chaussée utilise 512 × 512 pixels pour 3 m, les dalles 256 × 256 pour 3,2 m. Les quatre cartes se partagent ces matières. Les quatre textures du sol et du bâti occupent ensemble 1,24 Mo téléchargés et environ 2,4 Mo en mémoire graphique. Les sources sont locales, voir [les crédits](../CREDITS.md).
- Les deux files de cyclistes se croisent sur le chemin du parc. Les jambes sont articulées autour du pédalier. Le trajet des vélos reste hors de la chaussée et les arbres sont écartés de la piste. La réduction des animations les masque. Le mode Économie évite vélos, hôtels détaillés et agaves. Les trajectoires, la direction et les règles des courses restent inchangées.
- La touche **7** du [comparatif](../captures/decembre/Comparatif.html#deco) présente quatre paires à lumière et météo identiques. La comparaison en poursuite suit le pilote au pas de 1/30 s jusqu’à 555,17 m. Le décor passe de 105 715 à 118 335 triangles, la passe principale de 158 à 159 appels de dessin. Les images du comparatif sont prises avec Chromium en rendu logiciel.

**Contrôles de la huitième passe**

- Compilation et analyse statique réussies. Les quatre cartes passent `maps:check`. Les contrôles des ressources et du dépôt conservent les six avertissements de domaines externes et celui du modèle brut du concept (109 primitives). 2 250 tests réussis, dont 23 tests de ligne de commande exécutés séparément. Deux tableaux de mesures facultatifs ignorés.
- Les 43 chapitres et 63 vues ont été vérifiés hors ligne dans Chromium. Les captures [des hôtels](../captures/decembre/presentation-ocean-drive.png) et [du parcours](../captures/decembre/presentation-bitume.png) sont également disponibles séparément.

**Mesures sur ordinateur**

- Ouvrir `/PimpMyBichon/src/dev/rendu/?api=gl` puis `?api=gpu` sur le serveur de développement. Le banc isole la géométrie des tronçons et le mobilier avec des matériaux standard, à 640 × 360. Il écarte explicitement le repli WebGL. Sur ce poste, Chromium sans réglage particulier n’a proposé aucun adaptateur WebGPU. En session de test avec Vulkan et WebGPU activés, l’adaptateur Intel Gen 12 LP a rendu le même parcours de 500 m. Après 16 images de préchauffage, les 120 intervalles entre images ont une médiane de 16,7 ms des deux côtés et un 95ᵉ percentile de 17,1 ms en WebGL 2 contre 17,3 ms en WebGPU. La cadence est plafonnée par le rafraîchissement. Les effets et matériaux personnalisés du jeu restent sur WebGL 2.
- Jeu complet, Chromium avec ANGLE Vulkan sur Intel Iris Xe, fenêtre de 844 × 390 et densité 1. Dans `src/dev/sortie/`, choisir Miami Beach, le concept et la poursuite, puis appeler `pmbSortie.aller({s:480})` et, une fois la promesse résolue, `pmbSortie.cadence(5000)`. Les trois essais entre 504 et 547 m donnent environ 60 i/s. Le 95ᵉ percentile atteint 16,7 ms en Standard de jour au sec, 16,8 ms en Max de nuit sous la pluie et 16,8 ms en Économie de jour au sec avec réduction des animations. Ces courts essais mesurent les intervalles entre rappels du navigateur. Aucun téléphone détecté par ADB. Il reste à mesurer dix minutes de conduite sur appareil physique et à surveiller les baisses de cadence à chaud.

**Neuvième passe, finitions de la Cox du 15 décembre**

- Les deux projecteurs séparent la lentille centrale et un anneau lumineux par une parabole chromée. Le réglage des phares agit sur les deux surfaces. Le contour et les cinq barrettes rouges des blocs arrière utilisent la matière des feux, y compris au freinage. Une baguette suit le profil de la porte sur un support noir et un filet de chrome souligne le capot avant.
- Les douze lèvres des ouïes suivent le capot moteur plein à l’ouverture. La plaque fantaisie fixe « PMB 76 » apparaît aussi sur le capot vitré. Les lettres sont des volumes fermés. Le contrôle des 20 008 sommets du moteur retrouve 2,8 cm sous la tôle et 13,7 cm au sol. Aucune traversée de carrosserie détectée.
- Le GLB de base passe de 143 573 à 148 361 triangles et de 3 002 à 3 127 Kio, toujours 32 appels de dessin. La configuration complète la plus lourde atteint 287 217 triangles et 80 appels. En conduite, les trois captures comptent respectivement 101, 163 et 109 appels avant comme après, pour 4 824 triangles visibles supplémentaires. Cadence sur téléphone à vérifier.
- La touche **8** ouvre [les quatre comparaisons de la Cox](../captures/decembre/Comparatif.html#phares). Les vues avant et après emploient Chromium avec ANGLE Vulkan sur le même poste. Sur le serveur de développement, lancer `PMB_ANGLE=vulkan node tools/captures/comparatif/scenes.mjs apres phares poupe joncs` et `PMB_ANGLE=vulkan PMB_PORT=4916 node tools/captures/catalogue.mjs apres cox`. La seconde commande actualise aussi la vignette du catalogue. Remplacer `apres` par `avant` pour figer la première référence avant toute modification. Le contrôle hors ligne a validé 47 chapitres et 67 vues. [Vue côte à côte des phares](../captures/decembre/presentation-cox.png).

**Contrôles de la neuvième passe**

- Le premier essai du becquet descendait à 17,1 mm sous le dessus des ouïes, au-delà des 15 mm permis. Le relief réduit ramène cette mesure à 14,2 mm. Les cinq ailerons passent le contrôle avec les tolérances existantes.
- 2 252 tests réussis, dont 23 en ligne de commande. Deux tableaux de mesures facultatifs ignorés. Compilation, analyse statique et contrôle des quatre cartes réussis. Les avertissements connus concernent le modèle brut du concept et six noms de domaines externes. Le GLB de la Cox servi par l’aperçu local a été comparé au fichier final généré.

**Dixième passe, finitions du van du 15 décembre**

- À l’avant, les deux projecteurs par phare reprennent la parabole de la Cox sous une glace commune. Les clignotants se prolongent sur les ailes. La calandre a des montants en retrait et des lames satinées. Le raccord de la tablette du bouclier suit le maillage de la caisse.
- Les côtés tôlés ont un embouti de 18 mm dans le maillage existant. Les protections s’arrêtent aux joints des portes. La vitre et le rail coulissant restent à droite. Sur le hayon, les feux nervurés suivent les angles. Poignée, essuie-glace au repos, marche et catadioptres sont fixes. Les deux plaques vierges ont un cadre et quatre vis. Le texte libre du § 5.3 reste à faire.
- Le premier essai atteignait la limite de 6 cm sur le contour du phare. La glace a reculé de 6 mm et les lentilles ont été aplaties pour tenir dessous. Le jeu centre la caisse avec ses accessoires. Le premier hayon décalait la pose du diffuseur de 15,8 mm et exposait les néons de roue. La marche arrière dépasse de 31 mm et la platine avant de 35 mm pour conserver le centre à −43 mm sur l’axe X. Un test borne le décalage à 1 mm. Les tolérances du gabarit sont inchangées. Le modèle généré de la Cox reste identique octet par octet après mise en commun des projecteurs.
- La suppression de sections redondantes sur les parties planes des flancs ramène le GLB de 102 174 à 101 142 triangles. Il passe de 2 359 à 2 445 Kio et de 20 à 21 appels de dessin. Dans la configuration la plus lourde, 196 790 triangles et 72 appels sur les 400 000 et 80 permis.
- La touche **9** ouvre [les quatre comparaisons du van](../captures/decembre/Comparatif.html#calandre). Pour les reproduire sur Vite au port 4916 avec Chromium et ANGLE Vulkan, lancer `PMB_ANGLE=vulkan node tools/captures/comparatif/scenes.mjs apres calandre hayon fourgon` et `PMB_ANGLE=vulkan PMB_PORT=4916 node tools/captures/catalogue.mjs apres van`. La seconde commande actualise la vignette du garage. Avant une nouvelle série, figer les références avec `avant` sous de nouveaux noms pour conserver les anciennes vues. [Vue côte à côte des projecteurs](../captures/decembre/presentation-van.png).

**Contrôles de la dixième passe**

- 2 255 tests réussis, dont 23 en ligne de commande. Deux mesures facultatives ignorées. Compilation de production, analyse statique, garde du dépôt et contrôles des modèles et des quatre cartes terminés sans erreur. Avertissements connus pour les 109 primitives du concept brut et six hôtes externes.
- Les trois scènes 3D comptent chacune 1 032 triangles de moins pour un appel de dessin en plus. Le comparatif autonome a passé la vérification hors ligne sur 51 chapitres et 71 vues. L’aperçu local sert le même GLB que celui des captures.
- Mesure sur ordinateur, Chromium avec ANGLE Vulkan sur Intel Iris Xe, fenêtre de 844 × 390 à densité 1. Sur `src/dev/sortie/`, sélectionner le van, Miami Beach et la poursuite. Lancer `await pmbSortie.aller({s:480})` puis `await pmbSortie.cadence(5000)`. La première série en parallèle de la compilation a été interrompue après 55,8 images/s en Standard. La série isolée ci-dessous porte sur environ 40 m après le point 504 m. Les compteurs de géométrie décrivent la dernière image de chaque essai.
- Aucun appareil Android détecté par ADB. Il reste à mesurer la stabilité en conditions réelles sur téléphone, y compris après plusieurs minutes de conduite et en portrait.

| Réglage | Conditions | Images/s | 95 % des images en | Appels de dessin | Triangles |
| --- | --- | ---: | ---: | ---: | ---: |
| Économie, mouvement réduit | Jour sec | 60,0 | 16,8 ms ou moins | 112 | 200 391 |
| Standard | Jour sec | 60,0 | 16,7 ms ou moins | 137 | 266 969 |
| Max | Nuit sous la pluie | 60,0 | 16,8 ms ou moins | 154 | 282 039 |

**Onzième passe, éclairage du garage du 16 décembre**

- Les six spots du fond et les trois du rail éclairent les panneaux peints. Les teintes suivent les ambiances Bichon, Néon et Atelier. Les volumes fixes proches des murs assombrissent les zones de contact. Le calcul exclut les petits objets et les meubles qui disparaissent selon le véhicule.
- Le garage calcule le grain, les joints et les ombres une fois à sa création. Au changement d’ambiance, seules les couleurs des deux textures sont recalculées. Le canal alpha contient l’atténuation de la peinture. Une lecture par pixel de mur restitue le tout. Les deux cartes RGBA de 512 × 192 et 400 × 192 occupent 684 Kio en mémoire centrale et environ 912 Kio sur la carte graphique avec les niveaux de détail. Aucun fichier image supplémentaire à télécharger.
- Le filtre du reflet répartit trois lectures autour du point du miroir et une sur le reflet déjà flouté. Les joints mats atténuent le reflet du véhicule. En Économie, la sonde seule éclaire le sol.
- La touche **0** du [comparatif local](../captures/decembre/Comparatif.html#spots) ouvre le garage. Le coupé est présenté en Bichon sur ordinateur et en portrait, puis en Néon sur ordinateur. La Cox permet de voir le relief sous la lumière blanche de l’atelier.

Relevés de « Sous le capot » sur le coupé immobile à l’ouverture du jeu, ambiance Bichon, Chromium avec ANGLE Vulkan, 390 × 844 et densité 1. Chaque colonne compare la version publiée et la version locale. Les compteurs décrivent une image du garage, sans mesure de cadence sur téléphone.

| Qualité | Appels de dessin | Triangles | Programmes de nuanceur | Reflet du sol |
| --- | ---: | ---: | ---: | --- |
| Économie | 82 → 81 | 284 478 → 284 434 | 48 → 50 | Sonde |
| Standard | 163 → 161 | 543 745 → 543 657 | 54 → 56 | 195 × 422 |
| Max | 179 → 176 | 554 250 → 554 118 | 61 → 63 | 390 × 844 |

**Contrôles de la onzième passe**

- 2 258 tests réussis, dont 23 en ligne de commande. Deux mesures facultatives ignorées. Le parcours tactile des trois ambiances sur le site compilé vérifie que la sonde de réflexion reste au repos entre les changements.
- Compilation, analyse statique, garde du dépôt, contrôle des modèles et des quatre cartes sans erreur. Avertissements déjà connus sur les 109 primitives du modèle brut du concept et six hôtes externes dans les fichiers compilés.
- Comparatif autonome vérifié hors ligne sur 54 chapitres et 75 vues. Aucun téléphone Android détecté par ADB. Il reste à chronométrer sur appareil le premier affichage, le changement de palette et la rotation en continu.

**Mesure de conduite** avec le concept de série au premier départ de chaque carte, sur le sec, direction assistée, sans NOS, au pas de 0,1 s. On compare deux stratégies sur le nouveau tracé. Les durées sont des simulations, pas des records de joueurs.

| Parcours | Avec freinage anticipé | Gaz à fond sans freiner |
| --- | ---: | ---: |
| Plateau matheysin, Laffrey | 288,4 s | 316,9 s |
| Monaco, ville | 137,3 s | 160,5 s |
| Monaco, circuit | 111,3 s | 132,3 s |
| Miami Beach, Ocean Drive | 101,4 s | 103,8 s |

La comparaison étendue couvre les 16 départs, les 5 véhicules et les 3 météos. Le freinage anticipé gagne dans 78 essais sur 80 au sec, 65 sous la pluie et 61 sur la neige (une égalité). Sur le sprint nord de Miami à sec, le concept et la sportive gagnent encore du temps à fond dans le dernier virage. Ces essais comparent deux stratégies de conduite assistée, avec des véhicules de série, sans adversaire ni NOS.

Pour reproduire les 240 essais après fabrication des cartes, définir `PMB_MESURES_FREINAGE` avec le chemin d’un CSV neuf et lancer `npm run test -- tests/unit/adversaire.test.ts -t "anticiper les virages bat"`. Le test ajoute une ligne par essai avec la carte, le départ, le véhicule, la météo, les temps avec et sans freinage et le gain en secondes. Sans cette variable, la suite vérifie les 20 premiers départs à sec.

**Vérifications locales du 14 décembre** — Compilation de production, typage, analyse statique, garde du dépôt et contrôles cartes, assets et audio réussis. Les 24 épreuves de carrière ont été simulées. La suite unitaire compte 2 223 tests réussis et 2 ignorés. Deux scénarios Playwright ont été rejoués dans Chromium avec le profil téléphone pour la première passe. Le premier couvre les deux pouces, le recul tactile et clavier, la pause, les réglages, la rotation de l’écran et le redémarrage. Le second contrôle le régime moteur et la coupure du son. Pour la deuxième passe, sept scénarios ciblés passent sur Chromium, dont le changement de véhicule avec sauvegarde des peintures, le choix des tours, le départ et les menus en texte agrandi. Le comparatif a été vérifié sans réseau sur 27 vues dont 26 paires, avec le curseur, le zoom et le plein écran. La suite complète des parcours reste à jouer avant publication. Le fichier du concept comporte encore 109 primitives, au-delà de la cible de 80 avant fusion des pièces en jeu.

### 20 et 21 novembre

| Demande (ses mots) | Ce qui a été livré | Commit |
|---|---|---|
| « si un participant arrive sur la ligne d'arrivée il bloque les autres potentiellement. Il faut pas que ça bloque une fois sur la ligne. Par contre pendant la course ça doit rester comme actuellement » | Une fois l'un des deux arrivé, le contact ne s'applique plus entre eux (l'autre passe à côté ou au travers) ; pendant la course, rien ne change | `ff0fc7f` |
| Ses décisions du 22 novembre (§ 5) | « Atelier » dans la vue intérieure (nom accessible « Revenir à l'atelier », la roue dentée s'appelant déjà « Atelier ») ; « Ton compte » ; menu fermé au lancement en paysage ; Custom en trois familles (Couleurs, Pièces, Habitacle) ; « D'origine » du moteur sans les niveaux d'optimisation ; sons de gain +5 dB ; lignes d'échappement plus graves, plus de basses et saturation douce (Sport, Libre) ; moteur de l'adversaire au niveau du joueur de près, qui monte en approche et baisse en éloignement | `36eb276` |
| (décisions sur l'audit, 21 novembre) | Un seul écran « Jouer » : cartes Continuer, Carrière, Course, Duel, Drift, Balade ; « Jouer » dans l'en-tête du menu à toute profondeur (réduit à son triangle quand la place manque) ; bouton rond de la carrière retiré ; aperçu seulement en Balade ; titre d'étape au lieu du fil ; première course libre en 4 ou 5 appuis au lieu de 7. Retouches : pastille d'état, étiquette en double, fondu et molette des rangées, rubriques de l'Atelier visibles en paysage, Échap et P pour la pause, « ? » masqué en course, raccourcis clavier au garage, « Sortir » devenu « Vue atelier » | `3b2cee9` |
| « lorsqu'on charge une course au début c'est figé […] laisser l'écran de chargement de la course un peu plus longtemps, 1 à 2 s » | L'écran de chargement reste 1,5 s de plus, les feux attendent (`CHAUFFE_MS`) | `aa89235` |
| « lance une analyse des menus et place-toi en expert du jeu vidéo et de l'ergonomie de jeux vidéo mobile et PC […] fais un état des lieux et propose des améliorations » | Rapport docs/AUDIT_MENUS.md : 39 problèmes classés, architecture cible, plan. Ses décisions du 21 novembre : bouton rond « Carrière » retiré au profit d'un seul écran « Jouer » ; porte de garage sur le mur avant, près du néon ; aperçu seulement en Balade ; retouches rapides et écran « Jouer » lancés | `80ec58a` |

### Soir du 19 novembre

| Demande (ses mots) | Ce qui a été livré | Commit |
|---|---|---|
| « Direction à renommer en conduite assistée » | Le réglage s'appelle « Conduite assistée », choix « Oui » et « Non » | `59b38d2` |
| « il faudra revoir les distances de circuit annoncés dans les menu ca affiche 0km parfois c'est juste pas possible » | Chaque départ affichait sa borne kilométrique (« km 0,0 » pour le premier) : il dit maintenant la distance jusqu'à l'arrivée, ou la longueur du tour sur un circuit | `59b38d2` |
| « au premier virage elle a freiné tellement que je l'ai dépassée sans souci. J'ai même cru qu'elle était à l'arrêt. Aussi il manque un personnage sur les véhicules de duel » (20 novembre, après essai) | L'adversaire ne freine plus avant la conduite de référence ; nouveau réglage « audace » par niveau (Difficile : il ne lève pas le pied, comme un joueur plein gaz) ; il a un pilote, du même modèle que le joueur, à la tenue teintée de sa couleur | `cdd0c8b` |
| « un élément à fixer ca sera pour la configuration des stickers j'ai l'impression qu'on a pas toutes les options visibles par exemple je peux pas en supprimer » | Les gestes du sticker (dont « Supprimer » et « Curseurs ») étaient au bout d'une rangée qui défilait de côté, hors de l'écran : ils ont leur propre rangée, qui passe à la ligne | `7b4f566` |
| « les préparation moteur ca doit etre payant » | Chaque option de la fiche de préparation (hors « Origine ») est un article, valable pour tous les véhicules : Stage 1 à 3 à 120, 220, 350 $ ; carburation à 80, 160, 260 $ ; nitro à 100, 200, 320 $. Une option déjà montée dans une sauvegarde reste montée et agit ; elle garde son cadenas (règle commune des panneaux) | `215b80d` |
| « pour les écrans de chargement il faudra générer des fonds (fond général de chargement de l'application, fond pour chaque lieux de courses) » | Des rendus de nos propres scènes par le jeu (son choix), de nuit, chaussée mouillée : le garage néon au lancement, une vue par carte au chargement de la sortie, en portrait et en paysage ; outil `npm run fonds:build` ; versés après son accord (« Envoi », 20 novembre) | `0dd9a7c` |
| « traite les reste du del en prio puis NOS puis rodéo puis cartes puis vehicules » | Duel : plus de saut au contact, on double partout où il y a la place, l'adversaire a le son de son moteur (spatialisé) et envoie son NOS en Normal et Difficile | `47be627` |
| (même demande) | NOS : flammes pour le concept et le van, un vrai dard vu de dos, des traits de vitesse lisibles de jour, une poussée qui se sent sur chaque véhicule (la Cox 60 → 92 km/h en 3 s) | `65b28a9` |

### Soirée et nuit du 18 au 19 novembre : six lots publiés dans la nuit

| Demande (ses mots) | Ce qui a été livré | Commit |
|---|---|---|
| « pouvoir ouvrir le capot au garage et même en conduite pour voir notre moteur custom, ou un capot en option qui laisse voir le moteur » | Capot moteur de la Cox : il s'ouvre au garage, se pose vitré ou se dépose ; le moteur de l'établi est dans la voiture ; « Sous le capot » dans Mécanique · Moteur | `d047d22` |
| « L'écran de fin de courses en paysage est pas optimisé […] retirer le bouton aller au garage depuis les écrans de chargement […] un bouton pour accéder directement à la course suivante » | Fin de course sur deux colonnes en paysage, « Course suivante » en carrière, chargement sans bouton | `3fbd2cd` |
| « Il manque les néons dans les customisation, les intérieur led etc même dans le concept je veux pouvoir custom l'intérieur » | Custom · Néons par zone, LED d'habitacle, intérieur du concept (teintes, ciel étoilé, LED) | `2c34cbf` |
| « le bouton de freins devrait permettre de faire des drifts. Les drift donnent des points » | Glisse au frein, points, format « Drift » | `b31da55` |
| « J'ai déjà terminé le mode carrière avec les 12 courses. Il faut ajouter du challenge […] une suite a ce mode carrière » | Carrière en saisons ; saison 2 : douze rendez-vous plus durs, avec contraintes | `ba7298b` |
| « On a toujours un mode course contre une IA en attente » | Duel contre un adversaire piloté par le jeu | `c97e0f4` |

### Journée du 19 novembre : ses retours après essai sur téléphone

| Demande (ses mots) | Ce qui a été livré | Commit |
|---|---|---|
| « déplacer le joysticks de départ en ba a gauche c'est plus naturel. Et […] pouvoir utiliser des touche clavier pour piloter » | Repère du manche en bas à gauche en paysage ; pilotage au clavier (flèches ou Z Q S D, Espace : NOS, Entrée : partir) | `95737b8` |
| « Le mode drift ne permet pas de drifter […] automatiquement désactiver la direction assistée si on fait une course en mode drift […] le score occulte souvent en 0, 2 et et perdu […] le même bug qui fait l'effet de tremblement » | Direction libre d'office en Drift ; compteur qui ne clignote plus au trottoir ; tremblement corrigé ; ligne d'aide au départ. Le geste n'a pas changé, à sa demande | `2662f34` |
| « Petit bug visuel des néon côté roues et en jeu le visuel des neon au sol est un peu carré pas assez en mode diffusion de lumière » | Arcs des passages de roue ancrés à la carrosserie ; lueur au sol qui se diffuse | `5920f18` |
| « dans le mode duel il faudra des niveaux de difficulté et que les véhicules adverse utilisent la puissance de leurs véhicules […] Attention à la ligne départ […] bien aligné » | L'adversaire court en temps réel ; trois difficultés ; cinq adversaires ; grille mesurée sur les seize départs | `45547c0` |
| « améliorer l'effet de boost lorsqu'on envoie le NOS […] un effet d'accélération, des flammes bleues » | Dards bleus à l'échappement, lueur sur la chaussée, champ qui s'ouvre, traits de vitesse, bouton NOS qui bat | `6394e93` |
| « [la direction assistée] ca doit être désactivé par defaut en drit mais activé par defaut piour les autres modes » | Direction assistée par défaut hors Drift ; au passage, Espace reste le NOS quand un bouton a gardé le focus | `6f20f20` |
| « le bouton sortir ca fait penser à quitter l'app, il faut le renommer en jouer » | « Jouer » au bout du menu de la sortie et sur la fiche de carrière (**pas encore publié**) | `9daa1d9` |

### Demandes notées, pas encore commencées

| Quand | Demande (ses mots) |
|---|---|
| 18 nov. | « des cartes sur des sections ligne droites en VS en mode accélération pure avec Nos, on place le Nos et des passages de rapport au bon moment […] (mode rodéo) » |
| 18 nov. | « on pourrait imaginer de nouvelles cartes spéciales drift » |
| 18 nov. | Cartes : « Paris sur le long de la seine avec les monuments […] l'Italie avec rome, pise. Des circuits […] connus » |
| 18 nov. | Véhicules : « de type hotroad, un buggy, un 4x4 » (un gros tout-terrain générique, sans nom de marque) |
| 17 nov. | « continuer d'améliorer les textures des maps » (demande de fond) |
| 19 nov. | Cartes : « moscou, tokyo, muraille de chine, milan, australie, US route 66 » |
| 19 nov. | Véhicules : reprendre des modèles 3D déjà faits, comme pour le concept ; « des camions transport, des camion transport execptionnel […] dans les camion on custom souvent les cabine à fond » |

Les demandes plus anciennes (menu par étapes, carrière, gains, préparation, vue intérieure, stickers, établi moteur…) sont livrées : voir `CAHIER_DES_CHARGES.md` § 11 et l'historique git.

## 3. Ce qui reste faux ou non vérifié dans ce qui est livré

Les contrôles visuels de décembre ont été faits dans Chromium en rendu logiciel. Fluidité, consommation, lisibilité sous le pouce et sensation de direction restent à vérifier sur téléphone. La manette physique reste à essayer.

- **Duel** — À écouter et à revoir sur téléphone, notamment le moteur adverse, le NOS et les mains du pilote. Le dernier virage du sprint nord de Miami et les sorties sur neige restent à équilibrer. Voir les mesures du 14 décembre.
- **Drift** (23 décembre) : les médailles sont calées sur un pilote simulé ; un quart d'heure d'essai au pouce doit dire si l'or est trop dur. Le geste en portrait (pousser le manche plus haut que Gaz) n'a jamais été essayé sur un téléphone. Coût de la fumée et des traces en temps d'image non mesuré sur téléphone. Sons et vibration jamais écoutés ni sentis.
- **Prise en main** (essai du 23 décembre au soir) : direction, trottoirs et drift au bord repris le 24 décembre (journal). À juger sur téléphone : si la voiture paraît trop vive, `tenue`, `fullGrip` et `expo` dans `PILOT.free` (`src/drive/pilote.ts`), puis recalculer temps et paliers.
- **Score du drift** (24 décembre) : règle des pneus cuits et paliers jugés par des conducteurs simulés seulement. Un martelage lent et à l'aveugle atteint encore parfois le bronze. À trancher : l'argent à 50 % de l'or, les départs retirés du drift (Front de mer, Le Louvre ; L'avenue à fond y est revenue avec l'allure réduite), des records à part quand la conduite assistée est active.
- **Rodéo** (24 décembre) : essayé sur son téléphone (« super, un peu compliqué à gérer le départ »), départ refait depuis et pas encore rejoué au pouce, relu par un second agent. Une pause pendant les feux fait lâcher Gaz et peut gâcher le départ. Fenêtres et pénalités posées par simulation, à élargir au besoin dans `src/data/rodeo.ts`. L'or de la sportive sur 400 m est plus facile que les autres. Debout, l'adversaire ne se voit que par son bord sur la grille. Quand les roues patinent (pluie, neige), le NOS ne rapporte rien.
- **Mont Haruna et route 66** (24 décembre) : jamais essayées sur téléphone ; les quatre longues courses n'ont été finies dans l'app que sur leurs 900 derniers mètres. Charge d'image du niveau de Paris (au plus 388 000 triangles sur la route 66, 382 000 au mont Haruna, 390 000 à Paris). La rue du village est inventée (la donnée n'y connaît que quelques bâtiments). Deux licences ouvertes ajoutées au contrôle, une par carte (relief du Japon, relief des États-Unis) : à valider.
- **Tokyo, Moscou, Rome, les Ardennes, la Muraille** (24 décembre) : jamais essayées sur téléphone ; les tours complets n'ont été courus que par des conducteurs simulés. Charge d'image au réglage du téléphone (Standard, 844 × 390, nuit et pluie, 16 points par carte), triangles au plus chargé : Paris 390 000, qu'il a trouvée fluide ; Rome 384 000, Moscou 378 000, les Ardennes 375 000, Tokyo 333 000, la Muraille 406 000 mais un tiers d'appels de dessin en moins. Temps de la puce graphique du poste au même réglage, médiane de six points : Paris 15,0 ms, Rome 15,0, Ardennes 15,0, Moscou 14,4, Muraille 12,6, **Tokyo 17,5** (16 % de plus que Paris) : c'est elle qu'il faut surveiller sur téléphone. Allégé depuis (calcul des lampes, `src/drive/scene/materiaux.ts`) : 6 à 8 % de moins à Tokyo, 4 à 10 % à Rome, rien de mesurable ailleurs, image inchangée hors grain et nuages. À faire si Tokyo peine encore : les lampes prennent toujours une bonne part du temps des murs vitrés. La Muraille pèse 11,6 Mo sur 12 et Rome demande 4,5 Mo à la ligne de départ. Ce qui est inventé carte par carte est dans `TODO_ASSETS.md`. Aucun son de pavé n'existe. Licences des reliefs mondiaux (Copernicus, USGS) à valider.
- **Panneaux du plateau** : 10 sur 533 ont leur pied derrière un parapet ou un mur.
- **Paris de près** (24 décembre) : 227 enseignes au lieu de 331, en remettre côté ville ; un grand mur aveugle au km 5,89 ; des buttes de terrain pavées aux km 8,4 et 10,02 ; dossier à 11,9 Mo sur 12. Les traînées de lumière se voient surtout depuis les ponts.
- **Courses à arrivée propre** (23 décembre) : la force de l'adversaire sur 1 à 2 km n'est mesurée nulle part (`simulerAdversaire` court jusqu'au bout de la route). En paysage, le départ choisi peut être hors de vue à l'ouverture du menu.
- **Paris** (23 décembre) : jamais jouée de bout en bout ni essayée sur téléphone ; temps d'image non comparé à Monaco. Les pelouses au bord des quais devraient être pavées, les façades de l'Institut et d'Orsay font encore un peu maquette, la tour domine peu les vues lointaines. La carte n'est pas encore dans la carrière.
- **NOS** : les deux embouts du concept et du van sont ajoutés en local. La poussée plus forte rend un record au NOS plus facile, et sous NOS les roues patinent un peu plus au départ par temps de pluie ou de neige.
- **Néons** : les arcs des roues sont un liseré fin, presque caché quand le pneu remplit l'arche ; celui du van se voit à peine (sa voûte modelée est plus basse que le jeu déclaré : réglage `wheels.gap` à décider) ; la lueur reste à plat et n'a pas été vue contre un trottoir de ville ; LED d'habitacle invisibles en caméra embarquée ; ciel étoilé du concept jamais vu à l'image ; pulsation sur la musique (§ 5.4) pas faite.
- **Carrière** — Le NOS est coupé dans les épreuves concernées en ligne. Les deux bilans de saison sont couverts en local sur résultats simulés. Reste à conduire la finale complète sur téléphone, environ neuf minutes.
- **Capot** : la Cox, le 4x4 et le van (le pivot du capot du concept n'est pas à la charnière, les motos ont leur moteur dans leur carrosserie) ; de dos, la vitre montre peu le moteur ; sur le 4x4 et le van, moteur à l'avant, il se regarde en sortie à la caméra Orbite ; pas d'ouverture en pause pendant une sortie.
- **Décisions du 22 novembre** : personne n'a écouté les nouveaux sons (gain, échappement, adversaire) ; après +5 dB, trois sons de gain dépassent 0 dBFS dans le fichier et seul le limiteur de la chaîne tient la sortie.
- **Menus** (21 novembre) : en paysage, la boutique de l'Atelier est plus serrée qu'avant (la rangée des rubriques prend 48 px ; feuille latérale à faire) ; texte très grand en paysage : le contenu de l'Atelier passe sous le « ? » en défilant ; le fondu des rangées ne marche que sous Chrome ; le choix du lieu défile encore (Miami caché en portrait) ; la liste des saisons de la carrière est repliée sous sa fiche, pas un écran à elle ; phares.spec:199 a échoué une fois sur cinq (rangée des départs qui bouge pendant l'appui).
- **Course à plusieurs** (25 décembre) : jamais conduite sur téléphone. La difficulté est réglée sur des conducteurs simulés : à trois en Normal, une conduite propre gagne presque toujours ; à six en Difficile, il faut un véhicule préparé. Les modèles allégés des rivaux montrent leurs facettes à moins de six mètres, n'ont pas de clignotants la nuit et ont des enjoliveurs gris mat. Hors ligne, un rival jamais vu s'affiche avec le modèle complet du garage, plus lourd.
- **Saison 6 et rendez-vous convertis** (25 décembre) : gagnables en simulation avec les neuf véhicules, jamais joués en entier à la main. Les textes et les personnages de l'histoire attendent son avis.
- **Monaco en gradins** (25 décembre) : ville et circuit rhabillés, route identique ; jamais vus ni conduits sur téléphone. Au-delà de 110 m de la route, les immeubles restent des blocs pâles de jour. Reste détaillé dans `TODO_ASSETS.md`.
- **Fonds de chargement** remplacés le 21 décembre, voir la trente-cinquième passe. Les vues des cartes se chargent à la demande.
- **Fin de course** : en paysage et très grand texte, le bouton du garage s'écrit sur plusieurs lignes ; l'écran d'un rendez-vous manqué n'a pas de capture.
- **Clavier** — Échap et P disponibles, essai sur clavier physique à faire.
- **Tests** : `sortie-pilotage.spec.ts:204` est trop lourd (à couper en deux) ; `drift.spec.ts` a besoin de quinze minutes en CI, et le 19 novembre à 18 h 39 sa tranche (parcours complets 5/5) a atteint la limite de 60 min avec un échec à `drift.spec.ts:257` (`data-placement` du manche sous 0,5), alors que le test passe en local : la publication n'en dépend pas, mais la CI est rouge ; `carriere.spec.ts:310` a échoué une fois sur un chargement de modèle (« Failed to fetch »), vert rejoué seul ; le parcours d'échec de la carrière est à réécrire.
- **Autres points ouverts** — Contrôler le raccord des talus sur les autres épingles, le moteur du van et le kit large. Tester les ombres sur les pièces ajoutées après chargement et sur les motos.

## 4. Lots à venir

<a id="jouabilite-virage"></a>
### Douzième passe — jouabilité en virage du 16 décembre

- **Frôlement.** La perte varie avec l’angle par rapport au bord. Jusqu’à 5°, seul le frottement agit. Une pression continue coûte davantage après 250 ms et cesse de coûter dès que le conducteur se dégage. La composante de choc dépend de la vitesse vers le mur au-delà d’un seuil de 8° qui descend à 5° à grande vitesse. La perte prolongée de motricité augmente avec la vitesse d’entrée et dépend de l’adhérence. Pour le coupé de série, elle apparaît progressivement entre 17 et 20 m/s. La décélération due au choc cesse sous 6 à 6,65 m/s selon le véhicule de série. Le frein manuel, la marche arrière et les règles de comptage des chocs restent inchangés.
- **Stabilité.** Les ressorts de roulis et de plongée ont un amortissement critique. Le roulis des voitures à la limite d’adhérence passe à 2,5–3°. La vue embarquée en reprend 32 %. L’inclinaison des motos est conservée. Le déplacement assisté près du neutre dépend moins de la largeur de la route et reprend la course initiale à mi-manche.
- **Étincelles.** Les deux côtés des glissières sont repérés par travée dans la route générée. Au contact d’un bord dur, les particules quittent le flanc qui frotte et poursuivent leur trajectoire dans le monde, indépendamment de la voiture. Pas de gerbe sur un accotement herbeux ni sous 2 m/s. Un seul appel de dessin mesuré en Standard pendant l’effet, pour 72 particules au plus. Économie et mouvement réduit en utilisent 24. La pause fige les particules et le redémarrage les efface.

**Relevé de conduite.** Deux passages de quatre secondes à Monaco, 24 pas par seconde, départ à 90 km/h, gaz à 55 %, sans freinage. Deux petites corrections de sens opposés puis maintien du manche au centre. Les deux tests comportent un appui prolongé. Le roulis est relevé avant le contact, sur les 22 premières images. Les vitesses sont des minima sur le passage entier.

| Véhicule | Contact | Vitesse avant → après | Roulis maximal avant → après |
| --- | --- | ---: | ---: |
| Coupé de nuit | Gauche, vers 155 m | 14,4 → 70,7 km/h | 0,85° → 0,08° |
| Van de jour | Droite, vers 421 m | 18,2 → 72,4 km/h | 0,93° → 0,09° |

- À 50, 90 et 130 km/h, sur chaque bord, au sec et sous la pluie, le test à 4,8° limite la perte à 5 % par rapport à la même conduite hors contact, seconde suivante comprise. Le test de réponse du volant utilisait une piste de 7 m où la Cox touchait le bord après 153 pas. Sur une piste dégagée de 40 m, les deux versions atteignent 63 % du braquage après 25 pas à 120 Hz.
- En simulation sur le premier départ des quatre cartes avec les cinq véhicules, anticiper les virages bat le plein gaz sans freinage. Les temps de référence et les scores de drift sont recalculés. Les 24 rendez-vous de carrière passent le contrôle de faisabilité. La dernière série locale sur la conduite, les duels, les courses et la carrière couvre 40 fichiers, avec 490 tests réussis et une mesure facultative ignorée.
- Au départ du Plateau en direction libre, le coupé passe la deuxième en 3,3 s au sec et 4,1 s sous la pluie malgré le contact dans la première courbe. Sous Chromium en émulation mobile, la caméra embarquée de la Cox de nuit en Balade et le pilotage tactile en paysage avec gaz et direction simultanés passent sur la version compilée. Aucun téléphone physique testé. Vérifier la tenue après plusieurs tours, le dégagement du bord et la lisibilité des étincelles au soleil sur appareil réel.

<a id="facades"></a>

### Treizième passe — façades et raccords du 16 décembre

- À Miami, les marquises éclairent les portes en laiton et les dalles en Standard et Max. Les vitrines ont deux plans de profondeur et des reflets lisses. À Monaco, les phares éblouissent moins sur les glissières et les mâts proches de la caméra en orbite s’effacent pour dégager la vue.
- À la fabrication des trois cartes urbaines, les façades des tronçons voisins contribuent à la couleur et à l’ombre du sol dans un rayon de 8 m. Les données occupent quatre octets par sommet de terrain ou d’accotement. Les quatre cartes restent chacune sous 12 Mo.
- Sur les quatre cartes, la chaussée, les accotements et le terrain partagent leurs normales de part et d’autre des limites de tronçon, à rôle et position identiques au millimètre. Ce réglage porte sur la lumière. La géométrie et les collisions restent inchangées.

| Carte | Points communs vérifiés dans les GLB | Écarts supérieurs à 0,01° avant → après | Octets ajoutés aux tronçons |
| --- | ---: | ---: | ---: |
| Miami Beach | 664 | 155 → 0 | 170 712 |
| Monaco Circuit | 388 | 341 → 0 | 125 800 |
| Monaco Ville | 570 | 541 → 0 | 160 616 |
| Plateau matheysin | 1 948 | 1 829 → 0 | 0 |

- Sur les six paires de vues, le nombre d’appels de dessin reste identique. À Monaco en portrait 390 × 844 sous Chromium en Standard, le décor reste à 42 appels et 39 596 triangles. La vue complète atteint 98 appels et 264 705 triangles. À Miami en Max, les entrées ajoutent 608 à 1 444 triangles selon le cadrage.
- Les quatre cartes ont été régénérées et contrôlées. Les 253 tests ciblés passent, le tableau de diagnostic facultatif reste désactivé. Compilation PWA, lint et vérification hors ligne du comparatif réussis. Le contrôle du dépôt signale six avertissements. Aucun téléphone Android connecté pour mesurer le temps d’image réel.

<a id="promenade-port"></a>

### Quatorzième passe — promenade du port et végétation du 16 décembre

- Entre 1 160 et 1 268 m à Monaco Ville, le tablier en pierre, les garde-corps et le mobilier suivent la hauteur du rail. Le joint entre les tronçons à 1 236 m ne dépend plus de leur ordre de chargement. Les voiliers restent au niveau du bassin. Les dalles portent les ombres des bancs et des jardinières, avec des reflets chauds près des lanternes.
- L’allée devant les bancs est dégagée. Les massifs bordent la balustrade et les troncs reçoivent une grille. Les chevrons très proches de la caméra en orbite s’effacent comme les lampadaires. Les panneaux en conduite restent visibles. La trajectoire et les collisions sont inchangées.
- En Standard et Max, les pins des cartes côtières ont trois branches et plusieurs étages de feuillage. Le profil Éco conserve la silhouette à 16 triangles et laisse de côté le mobilier du quai et les massifs. Les terrains urbains accueillent 653 massifs bas supplémentaires, dont 331 à Miami, 170 à Monaco Ville et 152 à Monaco Circuit.
- Les quatre cartes passent le contrôle de construction. Les 275 tests ciblés passent, le tableau facultatif de mesure du tremblement est désactivé. L’album autonome a été contrôlé sous Chromium hors ligne. Les chiffres ci-dessous concernent le décor visible. Ils ne mesurent pas la cadence sur téléphone physique, aucun appareil Android connecté.

| Vue | Profil | Appels de dessin avant → après | Triangles avant → après |
| --- | --- | ---: | ---: |
| Promenade à l’aurore | Max | 75 → 75 | 81 171 → 84 923 |
| Jardinières | Max | 89 → 89 | 97 835 → 105 691 |
| Lanternes | Max | 48 → 48 | 63 734 → 66 280 |
| Bord du circuit | Max | 65 → 65 | 61 546 → 64 030 |
| Poursuite à 1 190 m | Max | 68 → 69 | 89 367 → 95 261 |
| Même poursuite en 390 × 844 | Standard | 41 → 41 | 57 060 → 59 606 |

<a id="direction-pouce"></a>

### Quinzième passe — direction et reprise en virage du 16 décembre

- En portrait, la réduction au cercle touchait aussi les commandes. À 56 px en haut et 56 px de côté, le conducteur perdait près de 35 % des gaz. Les deux axes sont maintenant indépendants. Le dessin reste dans le cercle, la base du geste reste au point de contact initial. La courbe adoucit le braquage au pouce, à la souris, au glissé sur les pédales et à la manette physique. À 25 px sur les 56 px du rayon, la consigne passe de 34 % à 20 %. La butée reste accessible.
- En assistée, le premier geste et le contre-braquage partent de la position réelle si la visée précédente est du mauvais côté. Au lâcher, l’avance résiduelle de la consigne est limitée à 15 cm. En direction libre, le joueur reste responsable du cap.
- Un contact léger coûte moins de vitesse. La perte de motricité en appui rapide augmente progressivement sur 250 ms. Braquer vers l’intérieur de la piste lève cette part de pénalité. Le frottement décroît en revenant parallèle au mur et les impacts francs gardent leur coût. Une entrée beaucoup trop rapide sans correction peut toujours fortement ralentir le véhicule.

| Essai | Mesure |
| --- | --- |
| Simulation à 90 km/h, incidence de 10°, correction immédiate | Minimum de 37,5 km/h avant cette passe et 86,7 km/h après |
| Simulation à 130 km/h, même angle, correction après 150 ms | Minimum de 112,5 km/h après, essai des deux côtés |
| [Film à Monaco](../captures/decembre/conduite.mp4), coupé de nuit | Minimum depuis le premier contact de 70,7 à 102,2 km/h entre les passes 12 et 15 |
| Même film, van de jour | Minimum depuis le premier contact de 72,4 à 87,0 km/h entre les passes 12 et 15 |

Le film conserve à gauche la référence antérieure à la passe 12. Les deux véhicules rejouent quatre secondes à 24 Hz, avec les mêmes commandes de direction libre et 55 % de gaz. Les essais à 10° utilisent une piste synthétique et la direction assistée. Les tests de virage à 70 km/h couvrent les deux directions avec des gestes opposés de 25 px.

Les 252 tests ciblés passent, seul le tableau facultatif de diagnostic reste désactivé. Les chronos des médailles et les scores de drift sont recalculés. En simulation au sec depuis le premier départ des quatre cartes avec les cinq véhicules, anticiper les virages bat le plein gaz dans les 20 cas. Les 24 rendez-vous de carrière passent le contrôle de faisabilité. Compilation PWA et lint réussis.

Les deux parcours tactiles sur la version compilée passent sous Chromium en émulation mobile. Ils couvrent le manche en portrait, les gestes hors zone et à deux doigts, la reprise de capture, les commandes séparées en paysage, le recul et la pause. La lecture du film de 192 images et les 89 vues du comparatif sont vérifiées hors ligne. Aucun téléphone Android connecté pendant ces essais.

<a id="direction-souris"></a>
### Seizième passe — conduite à la souris à Monaco des 16 et 17 décembre

Dans la capture du joueur, le compteur descend d’environ 158 à 25 km/h alors que GAZ reste allumé. Le pointeur est invisible. Les indications gauche et droite permettent de reconstituer le sens des gestes, sans connaître leur amplitude en millimètres.

- À la souris, un écart horizontal de 36 px CSS ou moins garde le volant au neutre. À 44 px, premier seuil qui envoyait la voiture sur le côté en mode Pédales, la commande vaut désormais environ 2 %. La pleine direction arrive à 240 px. La course verticale du manche reste indépendante. Le tactile conserve sa propre échelle.
- En assisté, un geste maintenu fixe un décalage par rapport au début du geste. Sur une ligne droite de 16 m de large, 44 px pendant six secondes décalent le coupé de moins de 8 cm. Un clic sur GAZ reste sur GAZ même si la souris traverse la moitié gauche.
- Au contact, la résistance diminue avec la vitesse et l’angle du choc. La voiture garde de la motricité. Après deux forts chocs distincts en assisté, à plein gaz sans braquer, le jeu limite la relance et affiche « Relâche les gaz puis réaccélère ». Lever le pied ou braquer rétablit la poussée. Les chronos et scores de drift sont recalculés.
- Le roulis et le tangage de la voiture ainsi que les mouvements de la caméra de poursuite diminuent. L’ouverture directe de `#/sortie` attend les préférences enregistrées avant d’initialiser la conduite.

[Film de 12 secondes](../captures/decembre/monaco-souris.mp4) · [Mesures avant](../captures/decembre/conduite/souris/avant.json) · [Mesures après](../captures/decembre/conduite/souris/apres.json). Monaco Ville, départ à 3 510 m, coupé concept, pédales et assistance, gaz maintenus sans freiner. Le scénario de `tests/unit/drive-direction.test.ts` rejoue les gestes à ±44 px ou au neutre pendant 15 s. Le film à 24 images/s commence après 3 s. Les tests répètent le parcours à 10, 30 et 60 Hz.

| Mesure dans le film | Avant | Après |
| --- | ---: | ---: |
| Vitesse minimale après la borne 3 700 m | 23,9 km/h | 88,8 km/h |
| Roulis maximal en valeur absolue | 2,56° | 1,23° |
| Tangage maximal en valeur absolue | 1,99° | 1,01° |

Les sept parcours sous Chromium passent sur la version compilée, dont les essais à la souris, au clavier, en émulation tactile et la réouverture directe de la balade. Ce dernier essai échouait avant la correction du démarrage. Les deux films et les 89 vues du comparatif ont été vérifiés hors ligne.

Pour la démonstration, ouvrir le comparatif et taper **S** pour les corrections à la souris ou **V** pour les contacts. Les films et leurs mesures restent locaux. À valider en main avec la souris du joueur et sur téléphone physique.

<a id="immersion-vitesse"></a>
### Dix-septième passe — sensation de vitesse et son du 17 décembre

- En poursuite, la hauteur et le champ de vision suivent la vitesse avec une constante de temps de 220 ms. À 159 km/h dans le film, le champ vertical passe de 57,7° à 60,1°. La voiture est plus bas dans l’image et le centre de la route reste net. Le pilote et les commandes restent ceux de `6c67ee3`.
- Sur les côtés, le flou suit les lignes de fuite et monte progressivement entre 65 et 202 km/h. Il utilise quatre lectures supplémentaires sur les bords. Il est absent en économie, en mouvement réduit, en marche arrière, en pause, au ralenti, après baisse automatique de qualité et dans les autres caméras. Le seuil de qualité compare les temps d’image à la même précision que le tableau de mesures pour garder le profil choisi à exactement 24 i/s.
- Le son de roulement et le vent continuent à monter en hauteur jusqu’à 220 km/h. Sous la voûte, le souffle du vent diminue. En vue embarquée d’une voiture, les bruits extérieurs sont atténués et filtrés. Les motos gardent le son de plein air.
- [Film local](../captures/decembre/monaco-immersion.mp4), touche **I**. Deux lectures de 8 s à 30 i/s. Les images sont simultanées, le son de la première lecture est celui d’avant, la seconde fait entendre le nouveau réglage. Chaque lecture comprend 5 s en poursuite et 3 s en vue intérieure. Vent et pneus seuls, reconstitués hors ligne avec les fichiers du jeu et les paramètres mesurés, même décalage initial des boucles et gain de présentation de +6 dB pour les deux versions.
- Monaco Ville, concept, aurore, sec, qualité standard. Départ à 3 510 m, mêmes gestes que le film à la souris. Les deux premières secondes sont coupées. Les 240 paires de mesures donnent exactement la même progression, vitesse, inclinaison de caisse et les mêmes contacts. [Mesures avant](../captures/decembre/conduite/immersion/avant.json) et [après](../captures/decembre/conduite/immersion/apres.json).
- Contrôles sur le poste. 211 tests unitaires ciblés réussis, un diagnostic facultatif ignoré. Les quatre parcours audio, le manche et les deux parcours souris passent sous Chromium après correction de deux problèmes de synchronisation des tests. La mesure du régime commence avant l’ouverture du panneau de réglages et l’essai du NOS attend la télémétrie de la grille pour ignorer le départ de l’aperçu. Vérification en paysage à 105 km/h de nuit sous la pluie sur le plateau matheysin, profil standard. Les 89 vues et les trois films du comparatif passent hors ligne.

<a id="ombres-caisse"></a>
### Dix-huitième passe — ombres et reflets du 17 décembre

- En sortie et en duel, la peinture et les vitres utilisent la carte d’ombre qui sert déjà à la chaussée. Le soleil s’atténue sous les branches et les immeubles. Les reflets du ciel restent visibles. Après un passage de nuit à l’arrêt, le retour au jour réactive aussi une carte d’ombre encore valide.
- Les reflets des six enseignes proches dépendent de la position de la caméra, de la courbure et de la finition. Ils se combinent avec les gouttes de pluie. En qualité économie, seule la peinture lit l’ombre, avec un échantillon par pixel au lieu de quatre. Ce profil garde les anciens reflets.
- Dans [le comparatif](../captures/decembre/Comparatif.html#ombrage), **O** puis **Vidéo** ouvre le [film de huit secondes](../captures/decembre/monaco-ombres.mp4). Monaco Ville, coupé métallisé, sec, qualité standard, 768 × 432 par vue. Départ de jour à 1 168 m, de nuit à 1 126 m, vitesse initiale de 14 m/s. Les 192 paires à 24 i/s ont les mêmes valeurs de distance, vitesse, roulis, contact et activation de la carte d’ombre.
- Sur les sept paires de vues fixes, le nombre d’appels de dessin et de triangles reste identique entre les versions. En poursuite, on mesure 128 appels sur ordinateur en qualité maximale et 98 en portrait en qualité standard. Ce contrôle ne mesure pas le surcoût du calcul par pixel. Vérifier la cadence, la lisibilité des panneaux et le son sur téléphone physique.
- Compilation, ESLint et garde-fous du dépôt réussis. Les six avertissements du contrôle concernent des liens externes dans les dépendances compilées et les licences. 169 tests unitaires ciblés réussis et un diagnostic facultatif ignoré. Le comparatif hors ligne passe les contrôles de navigation et de lecture des quatre films. Sous Chromium, le jeu compilé atteint 104 km/h de nuit sous la pluie sans erreur de console. Les deux parcours souris et le parcours au manche en émulation tactile passent aussi sur cette version.

<a id="asphalte"></a>
### Dix-neuvième passe — route et marquages du 17 décembre

- Le marquage utilise les mêmes coordonnées que la chaussée. Le filtrage tient compte de la largeur projetée des lignes. En poursuite, les traits qui font plusieurs pixels de large restent visibles dans la profondeur. Les traces de roulement et le joint de rive suivent les courbes et la perspective.
- Les granulats gardent du contraste à moyenne distance. Sous la pluie, une partie de l’eau se retire des traces de roulement. Les regards en fonte ont une collerette, un joint et des stries qui s’estompent avec la distance. Aucun fichier de texture supplémentaire.
- [Comparatif](../captures/decembre/Comparatif.html#asphalte), **R** puis **Vidéo**. Le [film de huit secondes](../captures/decembre/plateau-asphalte.mp4) isole le rendu avant la passe 20. Sur le plateau, départ à 195 m au sec puis à 6 265 m de nuit sous la pluie, à 90 km/h. Les 192 paires ont les mêmes distances, vitesses, roulis et contacts. Le coupé arrive trop vite dans le premier virage et frotte à l’extérieur dans les deux versions.
- Cinq vues sur les quatre cartes en qualité maximale et deux vues en portrait en qualité standard. Mêmes nombres d’appels de dessin et de triangles sur chaque paire à décor identique. Pour le plateau de nuit, une nouvelle capture témoin a permis de comparer à niveau de détail identique. Le profil économie a aussi été vérifié en portrait à Monaco. La cadence sur téléphone physique reste à mesurer.

<a id="corde"></a>
### Vingtième passe — marge en virage du 17 décembre

- À basse vitesse, même manche au repos, la trajectoire assistée pouvait viser la limite de la chaussée au point de corde. Les coins de la caisse touchaient alors la bordure. La cible de l’assistance garde désormais jusqu’à 45 cm de marge, au plus le quart de la largeur disponible de chaque côté. Le geste du joueur est appliqué ensuite, sans modifier la sensibilité, le freinage, la direction libre ni le pilote automatique.
- [Comparatif](../captures/decembre/Comparatif.html#corde), **T** puis **Vidéo**. Dans le [film de six secondes](../captures/decembre/plateau-corde.mp4), départ du coupé à 195 m sur le plateau à 40 km/h, gaz à 10 %, direction assistée, manche au repos. Sur 144 images à 24 i/s, trois débuts de contact avant et zéro après. Ce constat concerne cette trajectoire. Il reste nécessaire de ralentir dans les lacets.
- Le test de non-régression part de 165 m et va à 280 m avec trois vitesses initiales (35, 40 et 45 km/h) et trois fréquences (24, 30 et 60 Hz). Les neuf passages se font sans contact ni freinage automatique.
- Chronos des médailles recalculés pour les quatre cartes. Le recalcul des références de drift laisse les fichiers inchangés. Les 24 épreuves de carrière passent la simulation. La suite locale compte 2 288 tests unitaires réussis et deux ignorés. Le build de production, ESLint et les garde-fous du dépôt passent. Les quatre parcours sur les commandes à la souris, la reprise des réglages, le manche tactile et la compilation des matières de nuit réussissent sur le build local. L’album autonome passe la vérification des 104 vues et des six films dans Chromium.
- Prochain essai sur téléphone, contrôler le premier virage du plateau en suivant le conseil de freinage puis vérifier les raccords du talus et du trottoir à droite du coupé.

<a id="relief-ponts"></a>
### Vingt et unième passe — ponts et relief du 19 décembre

- Les murs en aile avancent sur les bords exposés jusqu’à 30 m avant et après le tablier, hors tunnel et sans doubler une glissière repérée. Arêtes, couronnement, joints métriques et balises ambrées tous les 10 m. Le talus s’adoucit aux deux premiers rangs et retrouve son profil à six mètres. Le rail, la direction et les commandes de conduite restent inchangés.
- Variations de la forêt et des bancs rocheux sur les versants, brume dans la vallée et détail atténué à distance. Le relief de fond utilise les grilles géographiques existantes.
- Les normales de terrain sont encodées sur 16 bits par composante dans les GLB, avec `KHR_mesh_quantization`. Le plateau passe de 12,13 Mo après ajout des ponts à 11,65 Mo pour une limite de 12 Mo. Les quatre cartes passent `maps:check`. Aucune intrusion du terrain sur les 818 710 points contrôlés. À 230 m, 115 appels de dessin avant et après en qualité maximale, 102 en portrait standard. Le pont ajoute 622 triangles visibles à cet endroit.

### Vingt-deuxième passe — port de Monaco et éclairage

- Le quai minéral prolonge la promenade. Les neuf voiliers ont des pontons, des amarres et des défenses. Une approximation des reflets s’appuie sur la position des bateaux et l’angle de vue. Les rides se filtrent à distance. Les détails éloignés et les extrémités de lisses masquées ont été simplifiés pour tenir sous les 8 000 triangles du test du port.
- Les accessoires opaques en caoutchouc, alu, chrome ou noir utilisent des copies temporaires des matériaux du garage. Ils lisent la carte d’ombre du décor avec un échantillon. Les jantes peintes lisent aussi les enseignes. Le profil économique conserve son coût précédent. Contrôler le temps d’image sur appareil réel.

### Vingt-troisième passe — drift et carrière

- Sur Monaco Ville et le plateau, le départ conseillé en drift arrive en tête de liste, à 1 800 et 6 050 m du début du tracé. Un départ déjà choisi reste prioritaire. Les références de course et de drift ont été recalculées. Les cinq véhicules marquent des points en simulation sur chacun des deux départs. Les 24 épreuves de carrière passent la simulation.
- Les scores par carte et départ ont une clé distincte des temps des anciennes sauvegardes. Le menu présente le record, le bilan indique l’écart en points si le record est battu. Les primes de chrono restent séparées. La consigne de drift laisse 8 px à droite de la mini-carte à 390 × 844.
- En carrière, le bouton NOS et son indication au clavier sont masqués pendant une épreuve sans NOS. Le point d’entrée commun au clavier, à la manette et à l’écran rejette aussi l’impulsion. Le contrôle final du contrat reste actif.
- Les captures utilisent le jeu sous Chromium et une sauvegarde de démonstration isolée pour reproduire le bilan. Les essais physiques sur téléphone et à la manette restent ouverts.

### Vérification et suite des passes 21 à 23

- Compilation de production, TypeScript et ESLint réussis. L’[aperçu local](http://localhost:4173/PimpMyBichon/) a servi les scripts, les deux tracés et le premier tronçon du plateau identiques au build. Garde-fous du dépôt sans erreur, six avertissements liés aux dépendances. Les quatre cartes passent les contrôles de géométrie et de poids. Tests unitaires après optimisation des pontons, 2 293 réussis, deux ignorés.
- Les 29 parcours essentiels passent en local sur le jeu compilé. Trois essais complémentaires ont validé la première course sans NOS de la saison 2, le clavier et la souris. La trace d’un essai de drift à Miami a montré que la rotation du téléphone en pleine glisse relâchait le manche. Le test contrôle maintenant les deux orientations avant et après le geste. Il inverse la courbe réelle du manche pour contre-braquer. Deux passages successifs du parcours tactile se terminent avec un score positif. La rotation en pleine glisse reste à tester sur téléphone physique.
- Comparatif local testé hors ligne dans Chromium. La version légère utilise les mêmes prises et une compression WebP. La version intégrale reste en PNG et contient six films. Aucun des fichiers HTML de démonstration n’est inclus dans le jeu mobile.
- Pour la suite, essayer la tenue des deux épingles au pouce, puis profiler les ombres et la pluie après plusieurs tours sur appareil réel. Poursuivre les lots de fond ci-dessous après ces essais. Le moteur des courses reste WebGL, le banc WebGPU est isolé.

<a id="embouts-podium"></a>
### Vingt-quatrième passe — embouts et fourche, en local

- Le concept reçoit deux sorties ovales et le van deux sorties rondes. Le profil `exhaust.tips` complète un modèle dépourvu de tuyaux. Le désactiver si le GLB fournit ses propres nœuds `exhaust.nodes`. Le bord, la gorge et les jets prennent le même repère sur la caisse. Les deux géométries sont libérées avec le véhicule. La finition reste au choix dans Mécanique → Échappement.
- À Miami, les deux embouts ensemble coûtent 2 appels de dessin et 1 440 triangles par véhicule. [Démo](../captures/decembre/Nouveautes.html#embouts), touche **E** puis deux fois → pour les jets. Le banc fixe leur intensité et leur phase pour comparer la position, sans modifier la conduite.
- [Bobber](../captures/decembre/Nouveautes.html#fourche). Les néons suivent la cote des roues montées et la direction du moyeu avant sur les deux motos. Leur lumière pivote au sol. À braquage identique sur le bobber, le passage de 20 à 32 segments ajoute 576 triangles pour les quatre anneaux. Le nombre d’appels de dessin reste à 84 sur cette vue.
- Tests des menus mis à jour en local. Le catalogue des véhicules est agrandi automatiquement. Le test des deux onglets passe par Peinture pour manipuler la poignée. Les commandes de place sont contrôlées au-dessus du menu compact et du catalogue ouvert.

### Vingt-cinquième passe — bilans de saison, en local

- [Saison 1](../captures/decembre/Nouveautes.html#saison) et [fin de carrière](../captures/decembre/Nouveautes.html#finale), touche **K** puis →. À la fin du défilé, le bilan de saison précède les gains. Les meilleures médailles sont comptées une seule fois par épreuve, y compris les arrivées validées sans médaille. La première saison conserve la clé de sauvegarde de son haut fait et les récompenses existantes.
- Rejouer les captures avec `node tools/captures/comparatif/pilotage.mjs apres saison finale` sur Vite (port défini par `PMB_PORT`). Le banc utilise une session vierge, des résultats simulés et les fonctions de clôture du jeu. Il vérifie le passage à « L’argent, sans NOS » et l’absence de course suivante à la fin de la carrière. Les captures ne mesurent ni un chrono réel ni la fluidité sur téléphone.

### Vérifications des passes 24 et 25, le 20 décembre

- Compilation, TypeScript et ESLint réussis. 2 297 tests unitaires réussis et 2 ignorés. Les 29 parcours essentiels passent en émulation tactile Chromium. Neuf parcours complémentaires ont vérifié les onglets, les places, les finitions, les flammes et les néons. Sept scénarios de capture à la demande du fichier `neons.spec.ts` sont restés désactivés.
- Les contrôles du dépôt et des assets ne signalent aucune erreur. Il reste les six avertissements du contrôle du dépôt et le dépassement du concept d’origine, 109 primitives dans le GLB pour une cible de 80 avant fusion. Les essais sur un téléphone physique restent à faire.
- [Comparatif intégral](../captures/decembre/Comparatif.html#embouts) vérifié hors ligne avec ses 100 chapitres, 131 vues et six vidéos. L’album léger de 22 chapitres reste autonome et tient sur les cinq formats de test.

<a id="reprise-garage"></a>
### Vingt-sixième passe — reprise du garage le 20 décembre, en local

- Si le modèle ne se charge pas, le garage nomme le véhicule indisponible. Les raccourcis sur les objets de la scène s’effacent pendant l’erreur. La radio reste disponible dans la colonne de commandes. Le bouton Réessayer évite l’aide et la pastille du cache, y compris en très gros caractères. [Voir le garage avant et après](../captures/decembre/Nouveautes.html#reseau).
- Test avec le modèle du van coupé puis rétabli. Vérification des commandes en 320 × 568, 360 × 780, 390 × 844 et 844 × 390, avec trois tailles de texte. Après rotation, le nouvel essai charge le van sans perdre la sélection. Les trois parcours de reprise après erreur passent aussi.
- Deux tests de route utilisaient des commandes obsolètes. Le test du jour attend l’aperçu en balade avant de mesurer les 20 m de déplacement. Après une balade puis une rotation, celui de l’arrivée en course maintient Gaz en paysage et vérifie l’appui. Les deux arrivent au bout. Conduite et chronométrage inchangés.
- 37 parcours Chromium réussis en local, dont les 29 essentiels, les six vérifications du garage et de la route ci-dessus et les deux accès à la radio. Compilation, TypeScript et ESLint réussis. Contrôle du dépôt sans erreur avec les six avertissements connus. Comparatif intégral vérifié hors ligne avec 101 chapitres et 132 vues. Les 23 chapitres du fichier léger passent sur cinq formats.

<a id="miroir-route"></a>
### Vingt-septième passe — coût des reflets sous la pluie, en local

- Le 20 décembre, le miroir de la route redessinait jusque dans les flaques le volant, le pilote et les étriers de frein du coupé. En poursuite et en vue embarquée, les roues d’une voiture se dessinent désormais en un appel dans ce miroir, à la taille et à l’angle de chaque roue. Les pièces intérieures et le conducteur sont masqués uniquement pendant ce calcul. Le joueur et son adversaire utilisent le même mécanisme. Les motos conservent leur silhouette complète.
- [Poursuite à Monaco](../captures/decembre/Nouveautes.html#miroir), [gros plan du coupé](../captures/decembre/Nouveautes.html#miroir-roues) et [chromes du van](../captures/decembre/Nouveautes.html#miroir-van). Le premier essai perdait le reflet clair des enjoliveurs du van en vue de côté. En orbite et pour les autres plans extérieurs hors poursuite, le miroir conserve donc les vraies jantes. Une coupe de caméra force la mise à jour immédiate du reflet. Ces prises figent les gouttes pour isoler le sol. Les mesures suivantes incluent la pluie animée sur le trajet.
- Reproduire sur le serveur Vite de développement du port 4916 avec `node tools/captures/reflet-route.mjs`. Chromium, Vulkan sur Intel Iris Xe, 390 × 844, qualité standard, de nuit à Monaco Ville. Départ à 1 190 m, vitesse initiale 85 km/h. Le banc compare les deux modes dans la même page, sur 72 images de conduite à pas fixe, dont 36 rendus du miroir. Le temps GPU est relevé séparément sur 96 images au même point fixe.

| Mesure locale | Sec | Pluie, avant | Pluie, après |
| --- | ---: | ---: | ---: |
| Appels par rendu du miroir | 0 | 77 | 41 |
| Appels moyens par image, toutes passes | 186,2 | 228,8 | 210,8 |
| Triangles moyens par image, toutes passes | 352 082 | 491 496 | 442 961 |
| Temps GPU médian au point fixe | 4,25 ms | 5,07 ms | 4,79 ms |
| Intervalle médian en mouvement | 16,7 ms | 16,7 ms | 16,7 ms |

- Sur ce relevé, 46,8 % d’appels en moins dans le miroir et 9,9 % de triangles en moins sur l’image complète sous la pluie. La passe principale garde ses 105 appels et 291 203 triangles. La cadence sur ce PC reste proche de 60 images/s. Le gain sur téléphone physique reste à mesurer.
- Un duel sous la pluie entre le concept et le van a confirmé quatre roues par voiture dans le miroir allégé et le retour au reflet détaillé en orbite. Les maillages simplifiés sont invisibles dans la passe principale après chaque rendu. Nouvelle suite de tests sur la direction, les pièces retirées, le conducteur et les motos.
- Compilation, TypeScript et ESLint réussis. 2 300 tests unitaires réussis et deux ignorés, puis 19 contrôles ciblés après intégration du reflet au modèle. Contrôle du dépôt sans erreur avec six avertissements connus. Comparatif complet de 104 chapitres et 135 vues vérifié hors ligne, version légère de 26 chapitres vérifiée sur cinq formats.
- En parallèle, une trace du duel a révélé un appui sur la météo pendant le chargement du tracé. Le test attend désormais le plan du départ avant de toucher Météo. La route interceptée par ce test arrive après les crédits qui servaient de repère. Les trois parcours Chromium de jour, de nuit et en duel passent en série et en parallèle.
- Suite proposée au prochain passage. Mesurer la sonde de carrosserie à Monaco, en priorité les pointes lors des passages devant les façades et les transitions entre tronçons. Vérifier les variations sur plusieurs cycles de six faces et préserver les reflets des enseignes. Les 109 primitives du concept brut sont déjà fusionnées au chargement.

<a id="tunnel-drift"></a>
### Vingt-huitième passe — campagne, glisse et sons de conduite, en local

- [La grille du tunnel](../captures/decembre/Nouveautes.html#tunnel-grille). Au départ de « Le tunnel sans une égratignure » à Monaco, le coupé était à 3,29 m du centre, sans contact dans la capture initiale. En carrière, la grille se place maintenant au centre et l’aide rejoint sa trajectoire sur les 24 premiers mètres. Les contacts comptent dès le vert. Les grilles de duel restent inchangées.
- [Alerte de campagne](../captures/decembre/Nouveautes.html#tunnel-alerte). Le premier échec irréversible remplace le rappel de mission. Le suivi s’appuie sur les chocs et les poussées de NOS du bilan ainsi que le seuil exact de la médaille pour le véhicule et la météo. On peut continuer ou toucher **Retenter** pour revenir aux feux. Le NOS interdit reste indisponible.
- [Virage ou drift](../captures/decembre/Nouveautes.html#tunnel-drift). Dès 26 km/h, braquer et toucher **Drift** ou appuyer sur **X**. En appui, la direction assistée permet aussi de le déclencher manche au neutre. Maintenir les gaz pour prolonger, relâcher pour reprendre l’axe. L’impulsion dure 0,56 s et utilise la physique de la glisse, avec frottement et angle entre caisse et trajectoire. Le geste historique au frein bref reste disponible. Au même braquage de 23 %, la comparaison sur le mouillé montre 0° avant et 16,7° de dérive avec le bouton.
- La commande du volant, le patinage au départ ou un contact ne lancent plus à eux seuls le crissement. Le son court demande au moins 36 km/h, 93 % de l’adhérence en appui et une courbe de rayon inférieur à 150 m pendant 160 ms. Le son long suit la dérive mesurée et la vitesse. Il prend le dessus sur le son court, avec un délai de retour de 0,6 s. Le bruit de frein demande un freinage réel. Les harmoniques des prises moteur s’adoucissent au lever de pied.
- Les deux boutons sonores du comparatif permettent de changer de version au même instant. Séquence de démonstration de 12,5 s à mesures imposées, enregistrée avec les lecteurs Web Audio du jeu. V8, courbe à 2,4 s, virage serré à 5 s, drift à 7,3 s et freinage à 10,6 s. Les prises provisoires et leurs licences restent inchangées. Recréer avec `node tools/captures/comparatif/sons-virage.mjs 4917 4916` sur deux serveurs Vite locaux, ancien et nouveau, puis régénérer les deux albums.
- Vérification directe sur Chromium en portrait et paysage. Le coupé a touché le bord en direction libre après le départ, l’alerte est apparue, puis la relance a effacé l’échec. La commande tactile et la touche X ont déclenché une glisse. Le parcours de carrière long vérifie aussi le délai de médaille dépassé avant la ligne. Les 12 parcours Chromium ciblés ont réussi avec le contrôle du son, du clavier, du tactile, du drift et des deux saisons.
- Compilation, TypeScript, ESLint et contrôle audio réussis. 2 312 tests unitaires réussis et 2 ignorés. Garde du dépôt sans erreur avec six avertissements. Vérification hors ligne réussie sur les 107 chapitres et 140 vues du comparatif, ainsi que les 29 chapitres légers dans cinq formats. Les deux extraits V8 mesurent −17,3 et −17,9 LUFS intégrés.
- Suite proposée. Essai sur téléphone physique au casque puis sur haut-parleur, notamment sur le mouillé et avec la moto. Prévoir des prises en charge et en décélération par régime pour remplacer les banques encore provisoires. Reprendre ensuite la mesure de la sonde de carrosserie de la passe 27.

<a id="sonde-route"></a>
### Vingt-neuvième passe — répartition des reflets sous la pluie, en local

- La passe 28 était terminée à la reprise. Le journal de test indiquait 2 312 réussites, 2 tests ignorés et 12 parcours Chromium réussis. La dernière publication consignée et la référence Git locale `origin/main` sont à `b7b7d69`. Aucun accès distant pendant ce suivi.
- [Port en poursuite](../captures/decembre/Nouveautes.html#sonde-port) et [gros plan en ville](../captures/decembre/Nouveautes.html#sonde-ville). La sonde de carrosserie rend les six directions depuis le même point. Le filtrage du cube entier termine maintenant le cycle sur le ciel, avec moins de géométrie à dessiner. Le miroir de la chaussée travaille sur les pas 1, 3 et 5, ou 1 et 4 lorsque le rendu de pluie est allégé. Le premier affichage et les changements de caméra gardent la priorité. Si la sonde ralentit ou est désactivée, le miroir conserve sa cadence indépendante.
- Mesure par `node tools/captures/sonde-route.mjs`, Vite local sur 4916, Chromium Vulkan en 390 × 844, coupé, nuit, pluie, qualité standard. Deux chargements par version, 144 images par passage, simulation à 30 Hz, départ lancé à 85 km/h. Le chronomètre GPU couvre toute l’image. Pour la référence, lancer sur la copie précédente avec `PMB_AVANT=1 PMB_PORT=4917`. Les fichiers de mesure de cette passe sont dans `/tmp/pmb29-{avant,temoin,apres2,final}`.

| Portion | Pic d’appels avant | Pic après | Temps GPU au 95ᵉ centile avant | Après |
| --- | ---: | ---: | ---: | ---: |
| Port, 1 190 m | 296 puis 255 | 226 puis 226 | 14,31 puis 13,08 ms | 13,25 puis 12,29 ms |
| Ville, 360 m | 350 puis 311 | 284 puis 284 | 13,10 puis 12,94 ms | 12,29 puis 12,03 ms |

- Sur le premier chargement de référence, les 24 filtrages coïncidaient avec le miroir. Sur le second, aucun. Après modification, aucun chevauchement sur les quatre passages, toujours 72 miroirs et 24 cubes par passage. Le nombre moyen d’appels varie peu. Le gain porte sur les pointes et dépend de la machine. La mesure de la passe 27 confirme toujours 41 appels pour le miroir allégé contre 77 pour le modèle complet.
- 85 tests ciblés réussis. Le contrôle des six caméras vérifie leur orientation, l’amorçage en milieu de cycle et les cadences normale, allégée et économique. Les images du comparatif sont prises avec la même caméra pour chaque paire, après stabilisation de la sonde.
- Compilation, TypeScript, ESLint et 11 parcours Chromium réussis, dont le duel sous la pluie en paysage, les changements de météo et les mises à jour simulées localement. Le contrôle du dépôt conserve les six avertissements sur les hôtes externes, sans erreur. Vérification hors ligne réussie pour 109 chapitres et 142 vues, dont 31 chapitres légers vérifiés sur cinq formats.
- Aucun téléphone détecté par ADB. Prochain point sur appareil physique, vérifier les temps d’image sous la pluie à la sortie du tunnel. En local, mesurer le coût de la sonde à l’arrêt et étudier une mise à jour moins fréquente lorsque la voiture et l’éclairage restent fixes.

#### Essais du 20 décembre sur Xiaomi 17 Ultra

Compilation locale de la passe 29, Chrome Android, qualité standard. Parcours de la mission de Monaco S2, rendez-vous 4, sous la pluie avec le concept. Profil de campagne de test isolé sur un autre port local. Commandes tactiles envoyées par le débogueur à Chrome sur le téléphone. Captures et mesures brutes dans `captures/decembre/xiaomi-20/`.

- Le départ au centre et l’alerte « Objectif raté » avec « Retenter » fonctionnent. Avec la direction assistée au neutre, contact après 51 à 54 m à plein gaz en portrait et en paysage, également à 43 % de gaz maintenus en portrait. En levant le pied et en plafonnant à 45 km/h, 118 m parcourus sans contact. Ce premier virage mérite une indication de freinage plus précoce ou un réglage de la vitesse d’approche. La direction seule ne suffit pas à expliquer les échecs.
- À 33 km/h maximum, 73 m sans crissement ni contact. À 45 km/h maximum, un crissement bref en courbe et aucune glisse prolongée. En portrait, le deuxième doigt déclenche le drift sans couper les gaz, glisse mesurée dès 49 km/h. La caisse pivote et la boucle de glisse monte en volume. Vérification des événements et du gain Web Audio, sans évaluation du timbre au haut-parleur.
- Cadence des rappels `requestAnimationFrame` de Chrome, distincte du nombre d’images effectivement présentées par le GPU. En portrait, 58 Hz sur 15,3 s. En paysage plein écran, 114,2 Hz sur 31 s avec 8 intervalles supérieurs à 50 ms, dont un de 275 ms. Dans les deux secondes de part et d’autre de la sortie du tunnel, deux interruptions de 142 ms environ. Pluie complète conservée. Prochain contrôle utile, corréler ces pics avec le chargement des tronçons et le travail du GPU.

- Pour les prochains tests USB, exécuter le contenu du script local `captures/decembre/xiaomi-20/veille-debug.js` dans la console du seul onglet de test sur localhost. Chrome garde l’écran allumé tant que le jeu est visible, pendant 45 minutes au maximum. Terminer par `await window.finVeillePMB?.()`. Essai en pause au-delà du délai habituel de 60 s réussi, libération vérifiée côté Android. Aucun changement de verrouillage système.

### Trentième passe — départ assisté et fluidité à Monaco sur téléphone

Essais locaux du 20 décembre sur Xiaomi 17 Ultra, avec les commandes tactiles envoyées par le débogueur à Chrome. L'onglet de test sur localhost utilise une sauvegarde de démonstration isolée. Aucun changement de la version en ligne. [Avant et après sur le téléphone](../captures/decembre/Nouveautes.html#tunnel-virage).

- En campagne, seulement pour une mission sans contact avec direction assistée, le jeu dose la poussée en fonction de la courbure et de l’adhérence sur les 60 premiers mètres. La marge se libère dès que la courbe s’ouvre. Le jeu ne freine pas et comptabilise tous les chocs. Le NOS, le drift et la direction libre restent à la main.
- En portrait, sur le départ du tunnel sous la pluie, vitesse au point de corde ramenée de 70 à 38 km/h pour le concept. Plus de contact dans le premier virage, à fond comme à 43 % des gaz. En provoquant un drift à deux doigts le coupé pivote, le gain de la boucle augmente et un contact fait toujours échouer l’objectif. Sur la manette en paysage, à fond sans jamais freiner, premier échec après environ 325 m. Les cinq véhicules passent 120 m en simulation. Le test s’arrêtait à 30 m avant cette passe.
- En portrait, si la rotation automatique échoue, l’instruction de tourner le téléphone apparaît dans le bouton du mode manette. Elle s’efface au vert et ne recouvre plus le NOS.
- Les fichiers de décor arrivaient en quelques millisecondes, puis la construction de la grille de hauteurs du sol bloquait le fil principal. Chaque tronçon du port répétait une grande surface de mer. La grille stocke les deux niveaux dans une seule tuile et remplit les grands triangles à la première consultation de chaque tuile. Contrôle avant et après sur les quatre cartes en demandant toutes les tuiles en attente. Les niveaux hauts et bas sont identiques octet par octet sur les 100 tronçons, soit 99 044 352 cases allouées, cases vides comprises.

Mesures de Chrome en plein écran paysage, 869 × 400, rendu standard, pluie complète, gaz à fond pendant 31 s depuis la grille. Les valeurs sont les intervalles entre rappels d’animation du navigateur. La fenêtre de sortie du tunnel couvre deux secondes avant et après la sortie. Les trois parcours utilisent le nouveau dosage des gaz.

| Calcul du relief | Intervalles > 50 ms | Maximum | Maximum à la sortie du tunnel |
|---|---:|---:|---:|
| Initial, prise 21 | 10 | 166,5 ms | 125 ms |
| À la demande, prise 24 | 0 | 50 ms | 33,3 ms |
| À la demande, prise 25 | 0 | 41,8 ms | 25 ms |

Les traces sont dans `captures/decembre/xiaomi-20/`. La prise 24 conserve une tâche de 53 ms au départ. Le gain concerne surtout les à-coups, la cadence moyenne se situe entre 111 et 115 Hz. Une seule machine testée. Prochain contrôle utile sur mobile, refaire le trajet à Miami et évaluer le moment de l’avertissement de freinage pour le virage dans le tunnel. Au retour de la course, le plein écran est resté actif sur le Xiaomi et a été quitté manuellement.

Validation de cette passe en local le 20 décembre à 13 h 29. Compilation Vite, TypeScript, ESLint ciblé et 124 tests unitaires réussis. Le parcours de 15 km, initialement hors délai de 5 s sous charge, passe avec deux workers et un délai de 60 s. Quatre parcours Chromium réussis, dont le refus de rotation et le drift en direction libre. Le dernier parcours, texte agrandi en paysage, a été relancé seul après interruption du processus. Comparatif hors ligne contrôlé avec 110 chapitres et 143 vues, dont 32 chapitres dans la version légère. Sur le téléphone, retour à la fiche de la mission et fermeture de la connexion de débogage. Le port USB de test 49189 reste redirigé vers la prévisualisation locale 4173.

### Trente et unième passe — commandes au pouce en paysage

Le 20 décembre, en local. [Avant et après sur le Xiaomi](../captures/decembre/Nouveautes.html#pouce). Les captures de départ 24 et 29, le drift à deux doigts et la séquence à un seul doigt sont dans `captures/decembre/xiaomi-20/`.

- Gaz est le point d'appui. Glisser à gauche coupe l'accélération et freine. En diagonale vers le haut à gauche, Drift garde les gaz. Vers le haut, NOS fait de même. Les deux actions sont ponctuelles. Repasser par une pédale ou lever le pouce avant de passer de Drift à NOS évite le déclenchement accidentel. Un appui direct fonctionne également. En mission sans NOS, les autres boutons gardent leur place.
- Les commandes de droite suivent le même doigt pendant le glissement. La direction reste indépendante à gauche. En portrait le manche conserve ses deux axes et les pédales séparées restent disponibles. La pause, l'annulation du geste et la sortie du pavé relâchent les pédales tactiles.
- Sur Xiaomi 17 Ultra, 869 × 400 pixels CSS, les centres sont à 88 px de Gaz pour NOS, 95 pour Frein et 104 pour Drift, auparavant à environ 185 px pour Drift. Sur sept tailles vérifiées de 568 × 320 à 960 × 540, aucune intersection entre les quatre boutons et au moins 51 px de diamètre.
- Chrome Android, commandes tactiles envoyées par le débogueur. À Monaco sous la pluie, une seule touche en conduite assistée a lancé la glisse en courbe à 39 km/h. Avec le pouce gauche sur le manche, sa valeur de 0,23 est restée stable pendant toute la séquence de droite. Le passage direct de Drift à NOS n'a rien consommé, le passage par Gaz a bien déclenché le NOS. Annulation pendant le freinage et mise en pause pendant l'accélération vérifiées. Reste à juger le confort en main et à tester la prise en main d'un gaucher.

- Compilation, TypeScript, ESLint ciblé et 51 tests unitaires réussis. Deux parcours Chromium validés en paysage, dont la marche arrière, la pause et le passage en portrait après relance du parcours interrompu. Albums vérifiés hors ligne avec 111 chapitres et 144 vues, dont 33 chapitres dans la version légère.

<a id="retour-manette"></a>

### Trente-deuxième passe — retour au garage après le mode manette

Suivi de 14 h le 20 décembre, uniquement en local. Depuis le bilan de midi, les passes 30 et 31 ont traité le premier virage de Monaco, la fluidité du relief et le pavé du pouce droit. La dernière publication consignée reste `b7b7d69`. Le résultat de la CI du 19 décembre est celui déjà consigné, sans nouvelle consultation distante.

- Régression reproduite sur le Xiaomi 17 Ultra avec Chrome Android en plein écran. Le téléphone basculait en paysage, mais la promesse de verrouillage restait en attente. Le jeu ne se considérait donc pas encore en mode manette. Dix secondes après le retour au garage, la fiche de carrière était toujours bloquée en paysage.
- La session commence maintenant dès l'appui. Quitter la sortie libère l’orientation même si Chrome n’a pas encore répondu. Une réponse tardive de l’ancienne partie ne ferme plus la suivante. Si le navigateur était déjà en plein écran avant la demande, le jeu le laisse dans cet état.
- Deux essais de retour avec le téléphone tenu droit, sur la fiche du tunnel à Monaco. Les deux fois, le jeu est revenu de 869 × 400 à 400 × 689 pixels CSS, avec le bouton Jouer visible. Annuler la sortie par « Rester sur la route » conserve le plein écran paysage. Traces locales 31 à 33 dans `captures/decembre/xiaomi-20/`.
- [Comparer le retour au garage](../captures/decembre/Nouveautes.html#retour-manette). Même fiche et même échelle physique. La capture avant est orientée telle qu’elle se lit en tenant le téléphone droit. Les zones de Chrome absentes de la capture après sont représentées par des marges.
- Les 34 tests unitaires ciblés, la compilation Vite, TypeScript, ESLint ciblé et le parcours portrait de Chromium passent. Le test simule désormais le refus de rotation au second départ pour que la durée de la capture initiale ne fasse pas manquer le décompte. Le comparatif complet compte 112 chapitres et 145 vues. Les 34 chapitres de la version légère ont été vérifiés sur cinq formats.
- Prochaine étape sur mobile, mesurer si le conseil de freinage laisse assez de temps au pouce pour aborder la courbe dans le tunnel de Monaco sous la pluie.

<a id="banc-moteurs"></a>

### Trente-troisième passe — préparations et son des moteurs

Le 20 décembre au soir, en local. Le suivi horaire est désactivé à la demande du joueur. Aucun changement de la version publiée.

- La préparation augmentait aussi la traînée, avec une limite de vitesse inchangée. Le moteur utilise maintenant la résistance de série, une poussée de départ liée à la puissance et une limite qui progresse selon la racine cubique du rapport de puissance, jusqu’au rupteur. La boîte, les pneus et la météo gardent leurs effets. Les configurations de série et les temps de référence restent inchangés.
- Les petits kits pouvaient se confondre avec le NOS gratuit, les gros entre eux. La dose achetée s’ajoute à la poussée commune pendant les trois secondes d’activation. Le supplément est dosé en fonction de la motricité disponible. Sur piste sèche, chaque niveau des deux postes améliore le kilomètre des cinq véhicules. Un essai ne garantit pas le même classement sur neige ou à la sortie d’une épingle.
- [Avant l’achat](../captures/decembre/Nouveautes.html#prepa-choix), comparer la pièce proposée au montage du joueur. [Après montage](../captures/decembre/Nouveautes.html#prepa-banc), comparaison avec le véhicule de série. Le même pilote que sur les circuits accélère sur une ligne droite sèche. Pour un kit, les deux colonnes utilisent le NOS aux deux tiers de la pointe de série, au plus tôt à 100 km/h. La vitesse d’arrivée est mesurée au kilomètre. La [vignette du garage](../captures/decembre/Nouveautes.html#prepa-parc) indique la limite théorique hors NOS, arrondie au km/h.
- Sur téléphone, la première étape du [tutoriel](../captures/decembre/Nouveautes.html#prepa-tuto) visait les boutons audio hors de la fenêtre. Elle montre désormais les trois valeurs de puissance. Les dialogues ignorent les cibles hors écran.
- Son des cinq familles retravaillé sur les prises existantes. Correction du médium et des aigus, relâchement plus rapide des gaz, atténuation en retenue et suivi de la boîte toutes les 50 ms. Les prises restent provisoires. Lancer `node tools/captures/comparatif/sons-moteur.mjs apres 4916` avec Vite sur ce port pour refaire les cinq écoutes. Le comparatif conserve les dix extraits hors du jeu et permet de changer de version au même instant.
- Sur le téléphone en USB, sauvegarde de démonstration isolée. Achat du Stage 3, retour après rechargement, démarrage du diesel, signal Web Audio au ralenti et en charge puis silence à la coupure. Sur Collins Avenue de jour au sec, plein gaz sans NOS, deux mesures de 2 à 99 km/h sur le chrono du jeu donnent 13,4 s de série et 8,4 s au Stage 3. Cette plage utilise des vitesses relevées sur les deux passages. Traces 34 à 36 dans `captures/decembre/xiaomi-20/`.

| Van sur piste d’essai simulée | Série | Stage 3 |
| --- | ---: | ---: |
| Puissance hors NOS | 102 ch | 175 ch |
| 0 à 100 km/h | 13,90 s | 8,40 s |
| 1 km départ arrêté | 35,23 s | 29,55 s |
| Vitesse au kilomètre | 146 km/h | 177 km/h |

Contrôles réussis en local. Compilation Vite, TypeScript, ESLint ciblé, vérification des licences audio, 214 tests unitaires ciblés et cinq parcours Chromium distincts. Le garde du dépôt signale six avertissements de liens externes dans les bibliothèques et la licence du modèle. La démo légère passe sur cinq formats avec les cinq paires audio. Le comparatif complet contient 116 chapitres et 149 vues.

À suivre, écoute au haut-parleur et au casque avec le joueur, puis dosage des reprises et conseil de freinage dans le tunnel de Monaco sous la pluie.

### Trente-quatrième passe — son sans pack

Le 21 décembre, en local. Sur le Xiaomi reconnecté, la redirection USB avait disparu. Le garage restait accessible hors ligne, avec seulement les sons du diesel en cache. Le Concept ne pouvait plus charger son V8.

- L’installation garde les cinq moteurs, les sons de route et ceux de l’interface, soit 79 prises et sept manifestes pour environ 4,7 Mo. Les requêtes avec empreinte retrouvent la révision installée. Les prises se décodent à la demande. Une prise manquante laisse jouer les boucles disponibles et le lecteur réessaie au démarrage suivant.
- [Atelier FM sans pack](../captures/decembre/Nouveautes.html#radio-integree) reste accessible quand le stockage des imports est indisponible. Le premier morceau entendu peut démarrer avant l’installation du service worker. La page en garde alors une copie complète dès la lecture si le réseau et le stockage le permettent. Les autres morceaux restent à la demande. Un pack déjà installé garde la priorité.
- Essai sur une adresse locale vierge du Xiaomi, sans pack. Après le premier toucher et une seule visite, coupure de la liaison de ce site puis rechargement. « Midnight Cruise » rejoue et les 79 prises se décodent avec un signal non nul. Sur le V8, le signal en sortie du limiteur suit le ralenti, le coup de gaz puis la coupure. Cette mesure ne vérifie pas le volume matériel du haut-parleur.
- Mise à jour de la session de démonstration vérifiée. Le mixage mémorisé reste à 100 % pour le moteur, 70 % pour la route et 0 % pour la radio en conduite. Dans les réglages de sortie, « Son » puis « Valeurs d’origine » remet la radio à 45 %.

Vérifications locales réussies. Compilation Vite, TypeScript, ESLint ciblé, contrôle audio, 214 tests unitaires et 14 parcours Chromium distincts. La démo légère présente le panneau avant et après au chapitre 13 sur 39, vérifié en portrait, en paysage et sur ordinateur. Le comparatif complet contient 117 chapitres et 150 vues.

<a id="photos-chargement"></a>

### Trente-cinquième passe — photos de chargement et premier départ

Le 21 décembre en local. Les dix WebP de novembre ont été remplacés par des prises du moteur actuel, en 1 080 × 1 920 et 1 920 × 1 080. Le [garage](../captures/decembre/Nouveautes.html#chargement-garage) montre le Concept de face en trois-quarts en portrait et de dos en paysage. La marque se place à gauche en paysage. Les prises utilisent le viseur affiné du mode photo, sans les commandes ni la limite de largeur du garage sur ordinateur.

- [Plateau matheysin](../captures/decembre/Nouveautes.html#chargement-plateau) avec la sportive de jour, [Monaco en ville](../captures/decembre/Nouveautes.html#chargement-port) avec la Cox au port à l’aurore, [circuit de Monaco](../captures/decembre/Nouveautes.html#chargement-circuit) dans le tunnel et [Miami Beach](../captures/decembre/Nouveautes.html#chargement-miami) sous les palmiers de nuit.
- Les cartes utilisent des adresses qui changent avec les images. Les fonds du garage sont révisés par le précache. Si une orientation manque, tourner le téléphone redonne accès à l’autre photo. Aucun délai supplémentaire pour afficher les fonds.
- Essai sur Xiaomi en USB avec une partie vierge. Le premier tutoriel masquait le chargement et la course avait déjà consommé 46 secondes pendant la lecture. Il attend désormais que la route soit prête. Les feux, la simulation et le chrono restent suspendus pendant l’aide. L’essai a confirmé le maintien aux feux puis le départ après « Passer ». La session de démonstration a chargé la nouvelle version et décodé les dix photos.
- Validation locale avec Vite, TypeScript, ESLint ciblé, vérification des cartes et des ressources, 40 tests unitaires et trois parcours Chromium. Sur les dix vues à 390 × 844 et 844 × 390, contraste minimal mesuré de 5,68 pour 1 et poids maximal de 231 Kio par photo. L’avertissement antérieur sur les 109 primitives du modèle du Concept reste présent.

<a id="booster-moteur"></a>

### Trente-sixième passe — booster les pièces du moteur

Le 21 décembre en local. Dans **Mécanique → Moteur**, les [45 pièces des quatre moteurs de l’établi](../captures/decembre/Nouveautes.html#moteur-pieces) ouvrent d’abord « Booster ». Les 25 pièces auparavant limitées à la finition ont reçu une option de puissance ou d’allègement. Le van attend son modèle 3D et propose un raccourci vers sa préparation générale.

- Les [jauges avant achat](../captures/decembre/Nouveautes.html#moteur-boost) comparent la pièce essayée au montage actuel. Hors achat, elles comparent le montage au véhicule de série. Les valeurs sont simulées sur le sec sans NOS. La barre du 0 à 100 représente l’accélération moyenne, donc un temps plus court la fait monter. La pointe est le plafond du pilote, limité par la boîte. L’adhérence en courbe suit les pneus et l’assiette.
- Les pièces de puissance se cumulent avec la préparation. Les pièces allégées réduisent la masse utilisée par le pilote. Le départ tient compte du rapport poids/puissance. Le gain maximal des pièces seules varie de 18 à 21 % selon le moteur.
- Un achat débloque le niveau pour toutes les pièces compatibles. Le montage reste propre à chaque pièce et à chaque véhicule. « Origine » dans Booster retire le niveau sans perdre l’achat. « D’origine » dans la liste remet les finitions et les échanges à zéro et conserve les améliorations.
- Sur le Xiaomi en USB, avec une sauvegarde de test distincte, le V8 passe de 480 à 499 ch avec le gros alésage. Le carter en magnésium ramène la masse de 1 250 à 1 245 kg. Ensemble, ils font passer le 0 à 100 de 3,56 à 3,50 s et la pointe de 300 à 303,9 km/h. Après rechargement, les deux pièces sont restées montées. Dépose et remontage n’ont rien coûté.

- Vérifications locales réussies avec Vite, TypeScript, ESLint ciblé et trois parcours Chromium. Sur 2 340 tests unitaires, 2 331 ont réussi au premier passage, deux étaient ignorés et sept ont dépassé cinq secondes. Les quatre fichiers concernés ont ensuite réussi leurs 100 tests avec deux processus et un délai étendu. Les chapitres 19 et 20 de la démo légère ont été vérifiés hors ligne dans les deux orientations. L’onglet de jeu du Xiaomi utilise la nouvelle version, avec le solde de 1 000 $ intact.

### Autres lots

Les commandes en paysage, la pause, les routes et une première passe de rendu ont été traitées localement. Les points ouverts du 14 décembre figurent au § 3.

0. **Menus** — Les choix de véhicule, de mode, de lieu, de circuit et de départ ont été revus le 14 décembre. Restent les autres panneaux en paysage, la porte de garage et la disposition générale sur ordinateur. Voir aussi les décisions du 22 novembre au § 5 et `docs/AUDIT_MENUS.md`.
1. **Essais de conduite sur téléphone** — Tester le recul sur une grille de Monaco, la lisibilité du freinage sous la pluie, le passage à deux de front en van et le drift en ville.
2. **Rendu : aller vers une qualité « vitrine »** (demande du 21 novembre : « J'aime bien tes propositions d'amélioration, alimente le plan avec tout ça pour que ça soit travaillé à la suite » ; probablement la semaine du 25 novembre, selon le quota). Pas un rendu de jeu de console sur téléphone (le GPU d'un téléphone est 3 à 5 fois moins puissant et chauffe, et le vrai fossé est celui des assets), mais le garage au niveau des meilleurs jeux de voiture sur mobile, et une nuit néon fluide en course. Dans l'ordre :
   1. *État des lieux du rendu* (Opus, analyse, comme l'audit des menus) : image par image, ce qui fait « amateur », ce que chaque chantier ci-dessous apporterait, son coût en temps d'image sur le téléphone de référence et en quota ; des paliers de qualité (bas, haut) et une résolution qui s'adapte.
   2. *De vrais modèles de véhicules* : le premier levier, de loin (la voiture est dans chaque image) ; la Cox et le van sont encore des substituts générés par code. Licence ouverte vérifiée seulement (CC0, CC-BY : décision du 22 novembre, aucun budget) : commencer par le sourcing (recherche par la boucle principale, avec le réseau).
   3. *Éclairage précalculé*. Les deux murs peints du garage sont traités depuis le 16 décembre. Les ombres au pied des façades et la diffusion des néons sont en place sur les trois cartes urbaines. Mesurer le temps d’image sur téléphone pendant plusieurs tours de nuit sous la pluie, puis travailler la jonction du bassin avec les berges et la profondeur des arrière-plans du port.
   4. *Passage à WebGPU* (Opus, deux ou trois lots) : le moteur de rendu WebGPU de three.js, avec repli WebGL pour les téléphones qui ne l'ont pas ; meilleurs reflets, brouillard volumétrique, anticrénelage propre, plus d'objets à l'écran.
   5. *Cartes habillées* (gros, carte par carte ; rejoint « Textures des cartes ») : textures de chaussée et de façades (les immeubles sont aujourd'hui des boîtes tirées d'OpenStreetMap), mobilier urbain, végétation modélisée, lumière précalculée par tronçon.
   6. *Mode photo en rendu de film* (moyen) : un moteur de lancer de rayons qui affine l'image en quelques secondes pour les captures du garage ; c'est là qu'on approche le plus le photoréalisme.
3. **Rodéo** : fait le 24 décembre (journal). Des rendez-vous de rodéo sont dans la saison 3 de la carrière.
4. **Cartes** (gros, une par lot ; données téléchargées par la boucle principale, licence notée dans `CREDITS.md`) : Paris, le mont Haruna, la route 66, puis Tokyo (avec Shibuya), Moscou, Rome, les Ardennes et la Grande Muraille sont faites (24 décembre, journal). Pise, Milan et la côte australe sont faites aussi (25 décembre, journal) : la liste est finie.
5. **Véhicules** (gros, un par lot) : le buggy et le 4x4 sont faits (25 décembre, journal) ; leur moteur d'établi, celui du van et le hot rod aussi (même jour) ; le camion et sa cabine aussi. Un convoi avec remorque articulée est un chantier à part (conduite, caméra, grille).
6. **Sourcing de modèles 3D** ([première sélection du 19 décembre](VEHICULES_CANDIDATS.md)) : une liste de modèles existants de voitures et de camions sous licence ouverte vérifiée (CC0 ou CC-BY), sans constructeur réel, découpables en pièces ; rien n'est téléchargé avant son choix. Un modèle acheté ne peut vivre que dans le dépôt privé des assets.
7. **Course à plusieurs** (demande du 25 décembre, 19 h 21 : « j'aimerais ajouter un mode course avec plusieurs véhicules participants. Genre 3 ou 6 un vrai mode course. Le mode course actuel où on est solo devient un contre la montre ») : faite le 25 décembre (journal). Restes au § 3.
8. **Carrière** (demande du 25 décembre, 19 h 23 : « Tenir compte de tout ces nouveaux véhicules, modes et cartes pour le mode carrière. Il faudrait ajouter du Storyteling au mode carrière et peut être une animation d'intro ») : histoire, intro et saison 6 faites le 25 décembre (journal). Six saisons, soixante-douze rendez-vous : c'est le plein du format (`SAISONS_MAX`, `RENDEZ_VOUS_MAX`, `src/data/carriere.ts`). Un rendez-vous se change dans `public/assets/carriere/carriere.json`, puis `node tools/courses/faisabilite.mjs --saison <id>` (`--peloton` pour les courses à plusieurs seules).
9. **Textures des cartes** (demande de fond) et les points ouverts du § 3.

## 5. Décisions qui attendent le commanditaire

Tranché le 19 novembre au soir : publier (fait), l'ordre des lots, « Conduite assistée », l'arc de néon du van laissé tel quel, les prix et les gains posés sans lui gardés.

Tranché le 22 novembre (ses réponses) :
- la vue intérieure : « Atelier » au lieu de « Vue atelier » ;
- « Jouer » réduit à son triangle quand l'en-tête manque de place : gardé ;
- la rubrique de l'Atelier s'appelle « Ton compte » ;
- en paysage, le menu est fermé par défaut ;
- regroupement des entrées de Custom et ordre des sections : appliquer les recommandations de l'audit (docs/AUDIT_MENUS.md § 5.4) ;
- le bord de route freine trop (environ 10 g, ne jamais freiner est la meilleure conduite) : le durcir, avec l'élargissement des routes ; **caduc** : le 15 décembre, il a demandé l'inverse pour les trottoirs et les bords (« ça doit juste le ralentir légèrement ») ;
- le « D'origine » du moteur ne remet que les pièces, pas les niveaux d'optimisation payés ;
- modèles de véhicules : aucun budget, donc licence ouverte vérifiée seulement (CC0, CC-BY), rien d'acheté ;
- sons de gain : plus forts (« on n'entend pas trop ») ; lignes d'échappement : plus agressives (« ça fait jouet ») ;
- taille du compte-tours en paysage : « parfait » ;
- moteur de l'adversaire au duel : plus fort, surtout de près, qui monte quand il arrive et baisse quand il s'éloigne, dans un sens comme dans l'autre.

Encore en attente : ses retours après essai de chaque publication (en particulier les sons, à l'oreille).

## 6. Reprendre le travail

1. Lire `CLAUDE.md` (règles, agents, quota), puis ce document.
2. Vérifier l'état réel : `git status`, `git log origin/main..HEAD`, la CI du dernier push, la version en ligne (l'identifiant du commit est dans le script d'index du site).
3. Avant toute publication : `npm run check`, `npm run build`, `npm run test:e2e:essentiel`, puis les parcours des écrans touchés ; regarder les captures. Ne rien pousser sans l'accord du commanditaire donné dans la conversation.
4. Un lot d'agent travaille dans une copie du dépôt, sans réseau, sans commit ; sa fusion, sa validation et sa publication restent dans la boucle principale.
5. Mettre ce document à jour à chaque étape : une ligne au journal, les restes au § 3, la file au § 4.


### Conserver les comparaisons pour le direct

Pour chaque écran retouché, conserver son premier état et actualiser la vue après dans le même album. Les raccourcis sont **3** pour les vues 3D, **4** pour la conduite et les circuits, **5** pour la série lumière, **6** pour le port et les détails du véhicule, **7** pour Ocean Drive, **8** pour la Cox, **9** pour le van, **0** pour l’éclairage du garage, **V** pour les contacts, **S** pour les corrections à la souris, **I** pour la caméra avec le son de la route, **O** pour les ombres et les reflets, **R** pour la route, **T** pour la trajectoire assistée, **L** pour les façades, **P** pour la promenade du port, **F** pour le plein écran, **←** et **→** pour les chapitres, **A** puis **B** pour basculer entre les deux versions, **C** pour le séparateur, **D** pour les deux vues côte à côte et **Z** pour le zoom sur les menus en portrait. Quand le curseur a le focus, les flèches règlent la séparation.

1. Avant le changement, sauvegarder la référence dans `captures/decembre/avant-<nom>-<format>.png`. Utiliser `portrait`, `paysage` ou `pc`. Garder la première référence si le fichier existe. Conserver les mêmes dimensions, le même parcours et le même état de sauvegarde.
2. Pour les menus, compiler avec `npm run build`, lancer `npm run preview` sur le port 4173, puis exécuter `node tools/captures/comparatif/menus.mjs avant`. Ce script ne remplace jamais une référence. Après modification, recompiler et utiliser `node tools/captures/comparatif/menus.mjs apres`. Le sélecteur du ciel se reprend avec `node tools/captures/comparatif/menus.mjs apres ciel` sur les trois formats. Pour un nouvel écran, étendre le parcours de capture ou déposer sa paire de PNG selon la même convention.
3. Pour les deux vues du garage sur le site compilé, utiliser `node tools/captures/comparatif/menus.mjs apres garage`. Pour les quatre vues des éclairages du garage, lancer `PMB_ANGLE=vulkan node tools/captures/comparatif/atelier.mjs apres` sur le même serveur au port 4173. Pour les parcours 3D, lancer `npm run dev -- --port 4916 --strictPort`, puis `node tools/captures/comparatif/scenes.mjs avant`. Après modification, utiliser `node tools/captures/comparatif/scenes.mjs apres`. On peut préciser une ou plusieurs vues, par exemple `apres deco neons bitume dunes`, ou indiquer un autre serveur avec `PMB_PORT`. La commande `essai` laisse les deux versions intactes. Pour les façades, lancer `PMB_ANGLE=vulkan node tools/captures/comparatif/scenes.mjs apres marquises galerie arcades vitrines pavage` puis `PMB_ANGLE=vulkan PMB_PORTRAIT=1 PMB_QUALITE=standard node tools/captures/comparatif/scenes.mjs apres pavage`. Pour la promenade, reprendre ces deux commandes avec `apres corniche jardin lanternes pineraie balade` sur ordinateur et `apres balade` en portrait. Attendre la fin des prises avant de modifier le moteur ou de reconstruire les données.
4. Pour la [vidéo de conduite](../captures/decembre/conduite.mp4), servir Vite au port 4916 et lancer `PMB_ANGLE=vulkan node tools/captures/comparatif/conduite.mjs avant` sur la version de référence équipée de la prise de diagnostic `driveDebug.pas`. Les fichiers de référence existants sont conservés. Refaire la commande avec `apres` sur la version modifiée, puis lancer `node tools/captures/comparatif/film.mjs` avec FFmpeg et libass. Le film et les deux paires de captures restent hors du site.
5. Ajouter le titre et la légende dans `tools/captures/comparatif/build.mjs`. Lancer `npm run comparatif`. Le constructeur détecte les paires et refuse d’écraser l’album si une vue déjà présentée manque ou si les dimensions diffèrent.
6. Pour les nouveaux écrans de jeu, servir Vite et lancer `PMB_PORT=4916 node tools/captures/comparatif/pilotage.mjs avant` sur la version de référence, puis `apres` sur la version à comparer. Les vues 3D viennent de `scenes.mjs`. Mettre à jour la sélection `nouveautes` dans le constructeur et lancer aussi `npm run comparatif -- --leger`. Cette seconde démo est autonome et ne contient que les dernières paires en WebP, sans les films.
7. Lancer `node tools/captures/comparatif/verifier.mjs` et regarder les vues produites. Le fichier `Comparatif.html` embarque les images et la police du jeu. Lui seul suffit pour la démo hors ligne. Conserver aussi les PNG sur le poste pour les mises à jour suivantes.
