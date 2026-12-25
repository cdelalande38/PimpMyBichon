# Contrôles automatiques du dépôt

Trois contrôles tournent en CI et se lancent à la main. Chacun passe sur un arbre sain et échoue (code de sortie 1) dès qu'une règle est enfreinte, avec un message qui dit quoi et où.

| Commande | Script | Ce qui est vérifié |
|---|---|---|
| `npm run guard` | `tools/guard.mjs` | requêtes vers un tiers, noms de marques, données personnelles et identifiants |
| `npm run assets:check` | `tools/assets-check.mjs` | sources lourdes, licences déclarées dans `CREDITS.md`, budgets de poids, structure des véhicules, triangles, appels de dessin et textures des GLB |
| `npm run audio:check` | `tools/audio-check.mjs` | synthèse dans la chaîne moteur et la radio, manifestes `engine.json`, licences des fichiers audio |

`npm run check` les enchaîne avec le typage, le lint et les tests. Ce mode d'emploi ne couvre que ces trois contrôles.

## Lancer un contrôle

```sh
node tools/guard.mjs                    # contrôle ce dépôt
node tools/guard.mjs --root <dossier>   # contrôle un autre arbre (les tests s'en servent)
node tools/guard.mjs --json             # sortie machine à la place de la sortie lisible
node tools/guard.mjs --help
```

Les trois scripts acceptent ces options ; le garde y ajoute `--add-brand` et `--brands`, décrites plus bas. Codes de sortie : `0` aucune erreur, `1` au moins une règle enfreinte, `2` mauvais usage de la commande ou erreur inattendue.

## Lire la sortie

Une ligne par constat, puis un bilan :

```text
chemin:ligne  règle  message
```

- `chemin` sans numéro de ligne : le constat porte sur le fichier ou le dossier entier. `(dépôt)` : il porte sur le dépôt.
- **Erreurs** : une règle est enfreinte, le contrôle échoue.
- **Avertissements** : à relire, sans faire échouer.
- **Notes** : ce qui a été contrôlé, les exceptions acceptées, et ce qui ne l'est pas encore (« non contrôlé à ce jalon : … »). Rien n'est réduit en silence.

Avec `--json`, la sortie est un objet `{ tool, ok, errors, warnings, notes }` ; chaque constat a la forme `{ file, line, rule, message }` (`line` vaut 0 pour un fichier entier, `file` est vide pour le dépôt).

## Ce qui est parcouru

- Jamais lus : `node_modules` et `.git` à toute profondeur ; à la racine du dépôt seulement, `dist`, `dev-dist`, `test-results`, `playwright-report`, `captures`, `coverage` et `.private-assets`. Un dossier du même nom rangé plus bas (dans `src/` ou `public/`) reste contrôlé.
- `dist/` n'est lu que par les règles qui le visent : hôtes externes du build (guard) et poids du site (assets-check).
- Les liens symboliques ne sont jamais suivis ; ils sont signalés.
- Un fichier qui contient un octet nul dans son début est tenu pour binaire : son contenu n'est pas lu (sauf les noms du JSON d'un GLB, lus par la règle `marque`).

## guard : garde-fous du dépôt public

« L'app » désigne `src/`, `public/`, `index.html` et `assets-src/` (dessins en attente, destinés à l'app). La règle `marque` couvre en plus `tests/`, `tools/` et `docs/`. Le prototype (`proto/`) et les documents de la racine (`README.md`, cahier des charges…) ne sont concernés que par la famille c.

### a. Requêtes vers un tiers

| Règle | Niveau | Ce qui la déclenche |
|---|---|---|
| `url-tierce` | erreur | dans l'app, toute URL absolue écrite en toutes lettres : avec schéma (`http`, `https`, `ws`, `wss`) ou sans (`//hôte/…`) |
| `hote-cdn` | erreur | dans `dist/`, un hôte de CDN que les bibliothèques web et 3D appellent d'elles-mêmes : polices, décodeurs de géométrie et de textures, environnements HDR, miroirs de paquets npm |
| `hote-externe` | avertissement | dans `dist/`, tout autre hôte externe : une ligne par hôte, avec un fichier d'exemple |

Seule exception écrite dans le code : les espaces de noms XML en `www.w3.org` (SVG, XLink, XHTML, MathML), que le navigateur n'appelle jamais. Leur liste est dans `tools/lib/third-party.mjs`, avec celle des hôtes de CDN. Les cartes de sources (`*.map`) de `dist/` ne sont pas lues. Sans `dist/`, une note le dit : lance le build, puis relance le garde.

Les bundles citent des pages de documentation sans effet : c'est pour cela qu'un hôte inconnu donne un avertissement et non une erreur. Relis la liste à chaque nouvelle dépendance.

### b. Noms de marques : règle `marque`

Aucun nom de constructeur automobile ou moto, d'équipementier, de sponsor, d'émission ou de jeu vidéo dans l'app, les tests (`tests/`), les outils (`tools/`) et la documentation (`docs/`) : contenu des fichiers texte, noms de fichiers et de dossiers, et noms écrits dans le JSON de chaque `.glb` de ce périmètre (nœuds, maillages, matériaux, scènes, textures, images, animations, peaux, caméras), lisibles dans le fichier livré.

- **Exception nommée** : `docs/SOURCING_AUDIO.md` (constante `BRAND_EXEMPT` de `tools/lib/guard.mjs`). La présélection des sons cite les titres des enregistrements tels que leurs auteurs les ont publiés, pour retrouver leur licence ; rien n'en entre dans l'app. Le rapport le rappelle par une note `exception`.
- **GLB produits** : les modèles des substituts n'existent qu'après `npm run vehicles:build`. Le garde lit les GLB présents ; leurs noms viennent de `assets-src/vehicles/` et de `tools/vehicles/`, contrôlés comme texte.

La liste d'interdits ne figure nulle part en clair dans le dépôt. `tools/guard-brands.sha256` contient une empreinte SHA-256 par ligne, celle du terme normalisé (minuscules, sans accents, espaces simples). Le scan découpe le texte en mots (aux espaces, à la ponctuation et aux frontières d'un identifiant : majuscules internes, chiffres, tirets, soulignés), normalise, puis compare l'empreinte de chaque suite de un, deux ou trois mots.

**Ajouter un terme interdit**

```sh
node tools/guard.mjs --add-brand "<terme>"
```

- La commande n'écrit que l'empreinte, et garde le fichier trié. Le terme lui-même ne doit apparaître ni dans le code, ni dans un test, ni dans ce mode d'emploi, ni dans un message de commit.
- Un terme fait un à trois mots, au moins trois caractères et deux lettres.
- Un terme à majuscule interne reçoit deux empreintes : découpé comme il s'écrit, et d'un seul tenant.
- L'option se répète pour ajouter plusieurs termes ; ils sont traités dans l'ordre.
- N'ajoute aucun terme qui soit aussi un mot courant français ou anglais, un prénom, ou un identifiant plausible dans le code d'une app 3D : il bloquerait du code légitime. En cas de doute, écarte-le. Seule exception admise : le nom commercial des modèles dont les véhicules du catalogue s'inspirent, même s'il est aussi un mot courant ; un emploi légitime de ce mot passe alors par une exception motivée (`guard-ignore-next-line marque : <raison>`).

**Retirer un terme** : le message d'erreur donne le début de l'empreinte du terme trouvé ; supprime la ligne qui commence ainsi dans `tools/guard-brands.sha256`.

**Dans les tests** : uniquement des termes inventés, passés par une liste temporaire (`hashesOf` dans `tests/unit/tools/helpers.ts`, ou `--brands <fichier>` en ligne de commande). Jamais une vraie marque.

### c. Données personnelles et identifiants

Sur tous les fichiers texte du dépôt, ligne par ligne, une erreur par occurrence. Les messages ne recopient jamais la valeur entière : la sortie finit dans des journaux de CI publics.

Dans ce tableau, L vaut pour une lettre capitale et C pour un chiffre.

| Règle | Ce qui la déclenche | Ce qui passe |
|---|---|---|
| `email` | une adresse e-mail | les domaines d'exemple (`example.com`, `example.org`, `example.net`), les extensions réservées aux essais (`.test`, `.invalid`, `.example`, `.localhost`), les adresses `noreply@…` et `no-reply@…`, le compte technique `git@…` des forges |
| `telephone` | un numéro français : `0C CC CC CC CC` (séparé par des espaces, des points, des tirets, ou d'un seul tenant), ou le même avec l'indicatif international de la France | les nombres décimaux, les suites de chiffres plus longues |
| `plaque` | une plaque française : `LL-CCC-LL`, ou l'ancien format `CCCC LL CC` | les minuscules, les références plus longues |
| `chemin-perso` | un chemin de dossier personnel : `/home/<nom>/`, `/Users/<nom>/`, ou son équivalent sous Windows ; la cible d'un lien symbolique est contrôlée aussi | les comptes génériques (`runner`, `user`, `username`, `node`, `ubuntu`, `vscode`, `shared`, `public`) |
| `cle-privee` | l'en-tête d'un bloc de clé privée au format PEM | les clés publiques et les certificats |
| `jeton-forge` | un jeton d'accès de forge logicielle, reconnu à son préfixe | un préfixe sans jeton derrière |
| `cle-api` | une clé d'API de service courant reconnue à sa forme, un jeton signé, ou une longue valeur d'allure aléatoire affectée à un nom qui annonce un secret | une valeur lisible, une variable d'environnement |

`package-lock.json` et les autres fichiers de verrouillage recopient des métadonnées de paquets tiers : la règle `email` ne s'y applique pas (une note le rappelle), les autres règles si.

### Poser une exception

Une exception se pose sur la ligne qui précède, dans un commentaire qui occupe sa ligne :

```text
guard-ignore-next-line <règle> : <raison>
```

- `<règle>` : l'identifiant de la règle à ignorer, parmi `url-tierce`, `marque`, `email`, `telephone`, `plaque`, `chemin-perso`, `cle-privee`, `jeton-forge` et `cle-api`.
- `<raison>` : obligatoire. Sans raison, sans les deux-points ou avec une règle inconnue, l'exception est refusée : c'est une erreur, et le constat qu'elle visait reste une erreur.
- Tous les styles de commentaire conviennent : `//`, `#`, `/* … */`, une ligne ` * ` d'un bloc, `{/* … */}` en JSX, `<!-- … -->` en HTML et en Markdown.
- Elle ne couvre que la règle nommée, et que la ligne suivante. Pour deux règles sur la même ligne, empile deux commentaires.
- Elle reste visible : chaque exception acceptée donne une note `exception` dans le rapport ; une exception qui ne couvre aucun constat donne un avertissement `exception-inutile`.
- La ligne de l'exception est contrôlée elle aussi : n'écris pas dans la raison ce que tu veux faire ignorer.
- Citée dans une phrase ou dans une chaîne de caractères, la directive n'a aucun effet.

Exemple, dans un composant qui affiche les crédits :

- ligne 1 : `// guard-ignore-next-line url-tierce : texte de licence affiché, jamais appelé`
- ligne 2 : la constante qui contient l'adresse de la licence.

Les règles d'`assets-check` et d'`audio-check`, ainsi que `hote-cdn` et `hote-externe`, ne connaissent pas d'exception : on corrige le fichier, ou on déclare sa licence.

### Ce que le garde ne voit pas

- Les requêtes dont l'adresse est calculée à l'exécution : seules les URL écrites en toutes lettres sont vues.
- Le contenu des fichiers binaires : textures des GLB, métadonnées des images et des sons. Des GLB, le garde ne lit que les noms du JSON (`assets-check` les mesure).
- Les GLB qui n'existent pas encore quand il tourne (substituts produits ensuite par `npm run vehicles:build`).

## assets-check : assets et budgets

| Règle | Ce qui la déclenche |
|---|---|
| `extension-interdite` | un fichier `.blend`, `.blend1`, `.wav`, `.flac`, `.aif`, `.aiff`, `.psd`, `.kra` ou `.xcf`, où qu'il soit : les sources lourdes et les masters vivent hors du dépôt public |
| `licence` | un fichier de `public/assets/` (hors `.gitkeep`) qu'aucune ligne de `CREDITS.md` ne couvre, ou couvert par une licence hors liste |
| `poids-fichier` | un fichier du dépôt de plus de 25 Mo |
| `poids-vehicule` | un dossier `public/assets/vehicles/<id>/` de plus de 15 Mo, toutes variantes comprises |
| `poids-decor` | `public/assets/garage/` de plus de 10 Mo, ou `public/assets/city/` de plus de 12 Mo |
| `poids-site` | `dist/` de plus de 1 Go (limite de l'hébergeur) ; en dessous, une note donne le total et les cinq plus gros fichiers |
| `vehicule` | un dossier de véhicule sans `vehicle.json` (JSON valide, champ `id` égal au nom du dossier), sans le modèle annoncé par son champ `glb` (simple note pour un substitut déclaré ; `thumb.webp` facultatif), ou dont l'un de ces fichiers est vide |
| `lien-symbolique` | avertissement : un lien symbolique sous `public/`, dont la cible échappe aux contrôles |

Les mégaoctets sont décimaux (1 Mo vaut un million d'octets) : c'est la lecture la plus stricte des budgets. Dossier absent, aucun véhicule, pas de `dist/` : une note le dit, sans erreur.

### Budgets des modèles GLB

Chaque `.glb` sous `public/assets/` est lu en Node pur (en-tête, bloc JSON, bloc binaire ; `tools/lib/glb.mjs`) et reçoit une note chiffrée : triangles, primitives, maillages, nombre de textures, plus grande texture, part de KTX2, poids.

- **Posé, pas déclaré** : triangles et primitives sont comptés par nœud qui porte un maillage (`countPlacedGeometry`), comme `tools/vehicles/build.mjs`. Une roue déclarée une fois et posée par quatre nœuds compte quatre fois ; un maillage qu'aucun nœud ne pose ne compte pas.
- **Triangles** : somme sur les primitives en mode triangles (indices divisés par 3, ou sommets divisés par 3 sans indices) ; une bande ou un éventail compte n - 2 ; points et lignes n'en comptent pas.
- **Appels de dessin** : une primitive posée vaut un appel. C'est un majorant : les instances et la fusion à l'exécution ne sont pas simulées.
- **Textures** : les images du JSON, avec leurs dimensions lues dans l'en-tête de l'image (KTX2, PNG, JPEG, WebP), qu'elle soit embarquée, en URI de données ou dans un fichier voisin du GLB.

| Règle | Où | Ce qui la déclenche |
|---|---|---|
| `modele` | tout `public/assets/` | GLB illisible (en-tête absent, version autre que 2, fichier ou bloc tronqué, JSON invalide) : erreur. Un fichier vide est refusé par `vehicule`, sans doublon |
| `modele-triangles` | véhicules : erreur ; substitut déclaré (manifeste avec `placeholder`) ou banc d'essai : avertissement | plus de 400 000 triangles dans un fichier |
| `modele-appels` | idem | plus de 80 primitives posées dans un fichier |
| `modele-texture` | idem | une texture de plus de 2048 px, de largeur ou de hauteur ; avertissement partout si des dimensions n'ont pas pu être lues |
| `modele-format` | avertissement | une texture qui n'est pas en KTX2 |

« Véhicules » : `public/assets/vehicles/**`, variantes comprises. « Banc d'essai » : `public/assets/bench/**`, substitut déclaré, qui reçoit les mêmes seuils en avertissements. Les autres dossiers (garage, route) sont mesurés et lisibles, sans seuil. Les seuils sont dans `MODEL_LIMITS` (`tools/lib/models.mjs`).

Non contrôlé à ce jalon : budgets de triangles et de draw calls des décors (garage, route), textures de 1024 px hors caisse et atlas, appels de dessin réels à l'exécution (instances, fusion).

### Format de `CREDITS.md`

`CREDITS.md`, à la racine, déclare la licence de chaque fichier embarqué dans un tableau Markdown :

```md
| Fichier(s) | Origine | Auteur | Licence | Date | Note |
|---|---|---|---|---|---|
| `public/assets/stickers/**` | dessinés pour le projet | projet PimpMyBichon | création projet | 2026-11-14 | planche de stickers |
| `public/assets/garage/sol.glb`, `public/assets/garage/mur.glb` | banque de modèles libres | nom de l'auteur | CC0-1.0 | 2026-11-14 | |
```

- **Fichier(s)** : un ou plusieurs chemins ou motifs **entre accents graves**, relatifs à la racine du dépôt. Une ligne sans accent grave ne couvre rien (avertissement).
- **Licence** : l'une des licences admises dans un dépôt public, et rien d'autre dans la cellule : `CC0-1.0`, `CC-BY-3.0`, `CC-BY-4.0`, `OFL-1.1` ou `création projet`. La casse, les accents et la ponctuation ne comptent pas (« CC BY 4.0 » convient) ; un lien Markdown est lu par son libellé.
- Les autres colonnes sont libres : elles servent à la traçabilité (source, auteur, date d'entrée, preuve d'abonnement pour la musique générée).

Motifs reconnus, sensibles à la casse :

| Motif | Ce qu'il couvre |
|---|---|
| `dossier/fichier.ext` | ce fichier |
| `dossier` ou `dossier/` | tout le contenu du dossier |
| `*` | n'importe quoi dans un seul nom de fichier ou de dossier |
| `**` | n'importe quelle suite de dossiers, y compris aucun |
| `?` | un caractère, sauf la barre oblique |
| `{a,b}` | l'une des variantes, sans imbrication |

La lecture est tolérante :

- l'ordre des colonnes est libre : la colonne des chemins est repérée par son en-tête (« Fichier(s) », « Chemin » ou « Motif » ; à défaut, c'est la première), celle des licences par « Licence » ;
- un tableau sans colonne « Licence » est ignoré, et plusieurs tableaux peuvent se suivre dans le fichier ;
- les blocs de code et les commentaires HTML ne déclarent rien : un exemple de format n'est pas une déclaration.

Deux règles à connaître :

- un motif large ne rattrape pas une licence refusée : si deux lignes couvrent un fichier, les deux doivent porter une licence admise ;
- si `CREDITS.md` est absent, chaque fichier de `public/assets/` est une erreur ; s'il n'y a rien à couvrir, une simple note.

## audio-check : audio

| Règle | Niveau | Ce qui la déclenche |
|---|---|---|
| `synthese` | erreur | dans `src/audio/engine/` et `src/audio/radio/`, l'un des noms `createOscillator`, `OscillatorNode`, `createPeriodicWave`, `PeriodicWave`, `createConstantSource` ou `ConstantSourceNode` |
| `synthese` | avertissement | les mêmes noms ailleurs dans `src/`, le reste de `src/audio/` compris : vérifie que ce son n'est ni un moteur ni une musique |
| `manifeste-moteur` | erreur | un `engine.json` sous `public/assets/` qui n'est pas du JSON valide |
| `licence` | erreur | un fichier `.mp3`, `.ogg`, `.opus`, `.m4a`, `.aac` ou `.weba` sous `public/` sans ligne de licence admise dans `CREDITS.md` (même lecture que pour `assets-check`) |
| `lien-symbolique` | avertissement | un lien symbolique sous `src/` ou `public/` |

- La recherche de la synthèse est textuelle, sans analyse du code. Un accès par crochets avec une chaîne littérale est vu, même déguisé par un échappement ; un commentaire qui cite le nom est signalé lui aussi. Un nom assemblé à l'exécution ne l'est pas.
- Tant qu'un fichier réel manque, l'emplacement reste muet et figure dans `TODO_ASSETS.md` : on ne le comble pas par un oscillateur.
- La musique et les sons de banque ne vont jamais dans le dépôt public : ils vivent dans le dépôt privé d'assets.
- Dossiers absents : une note « 0 fichier contrôlé », code 0.

Non contrôlé à ce jalon : niveaux (LUFS, crête vraie), formats et points de bouclage, complétude des jeux de sons moteur (jalon 9).

## Code et tests

- `tools/<nom>.mjs` ne fait que lire la ligne de commande ; la logique vit dans `tools/lib/*.mjs`, sous forme de fonctions qui retournent `{ errors, warnings, notes }`.
- ESM Node pur, typé par JSDoc (`// @ts-check`), sans dépendance hors bibliothèque standard, compatible Node 20.19.

| Fichiers de `tools/lib/` | Rôle |
|---|---|
| `cli.mjs`, `report.mjs` | arguments, affichage et code de sortie ; constats et rapport |
| `fs-walk.mjs`, `text.mjs`, `glob.mjs` | parcours de l'arbre, lecture des fichiers texte, motifs de chemins |
| `guard.mjs`, `third-party.mjs`, `brands.mjs`, `secrets.mjs` | le garde et ses trois familles de règles |
| `credits.mjs`, `assets.mjs`, `audio.mjs` | lecture de `CREDITS.md`, contrôle des assets, contrôle audio |
| `glb.mjs`, `models.mjs` | lecture d'un conteneur GLB (comptages, dimensions d'images) ; budgets des modèles |

Les tests sont dans `tests/unit/tools/` et travaillent sur des arbres temporaires :

```sh
npx vitest run tests/unit/tools
npx tsc -p tsconfig.node.json
npx eslint tools tests/unit/tools
```

Le garde contrôle aussi ses propres sources et ses tests : les chaînes sensibles y sont fabriquées à l'exécution (voir `fake` dans `tests/unit/tools/helpers.ts`), jamais écrites en clair.

## Œuvres du garage : fabrication, copie servie, contrôle

Hors des trois contrôles ci-dessus. Les œuvres originales du garage sont produites dans `assets-src/garage/` (mode d'emploi : `assets-src/garage/LISEZ-MOI.md`) ; l'app ne lit que leur copie servie.

```sh
node assets-src/garage/outils/fabriquer.mjs   # écrit et contrôle les SVG, puis copie les œuvres servies
npx vite --port 5193 --strictPort             # serveur de développement (autre terminal)
node assets-src/garage/outils/capturer.mjs --detail   # captures/deco/oeuvres.png et oeuvres-detail.png
npx vitest run tests/unit/oeuvres.test.ts
```

- **Copie servie** : chaque œuvre qui passe les contrôles et n'est pas marquée `servie: false` (les deux enseignes néon, qui deviennent des tubes) est copiée octet pour octet dans `public/assets/garage/art/<id>.svg`. Aucune copie si une œuvre échoue ; un SVG de ce dossier qui ne correspond plus à aucune œuvre est retiré. Précachée par le motif `svg` de `vite.config.ts` (≈ 92 ko, 22 ko compressés).
- **Registre** : `src/data/garageArt.ts` (fichier, viewBox et rapport, taille réelle, matière, teinte d'attente, résolution de texture, place prévue, cases des planches). Chargement en texture : `acquireArtwork` de `src/scene/garage/artwork.ts`.
- **Test** : `tests/unit/oeuvres.test.ts` vérifie que chaque entrée a son fichier, copie exacte de sa source, que rapport et taille suivent le viewBox, et que les fichiers servis n'ont ni texte, ni image, ni lien externe et pèsent 40 ko au plus.
- **Page de contrôle** : `src/dev/oeuvres/index.html` (hors de l'app livrée, servie par le serveur de développement) pose chaque œuvre et chaque case à sa taille réelle sous une lumière ambiante neutre ; `?echelle=<px par mètre>&centre=<id ou id#case>` pour cadrer de près.

## Coupe caméra : planches du tour du véhicule

Hors des trois contrôles ci-dessus. `tools/captures/orbite.mjs` fait le tour du véhicule sur le site construit et range des planches de contrôle de la coupe caméra (le décor qui passerait devant le véhicule quitte l'image, `src/scene/garage/cut.ts`).

```sh
npm run build                                   # ou npx vite build
node tools/captures/orbite.mjs                  # captures/jalon-1/orbite/apres-*.jpg
node tools/captures/orbite.mjs --prefix essai --out captures/autre --port 4180
```

- **Quatre planches** de douze vues (un tour complet chacune, portrait 390 × 844) : `-depart` (distance et hauteur de départ), `-recul` (recul maximal), `-haut` (recul maximal en plongée), `-pres-bas` (caméra basse, au plus près). Sur chaque vue, le véhicule entier et son reflet doivent être dégagés ; rien ne flotte (un objet retiré emporte ce qu'il porte, son œuvre et son ombre de contact) ; les retombées et leurs spots restent sur les murs du fond quand la caméra recule.
- **Préfixes déjà rangés** : `avant` (garage d'origine, sans coupe), `apres` et `apres2` (coupe caméra), `deco` (mobilier remodelé, œuvres, néons en tubes, ombres de contact).
- **Relevé** `<préfixe>-coupe.json` : pour chaque planche, le nombre d'éléments du décor retirés à chaque vue (attribut `data-coupe` de la scène).
- Le script lance `vite preview` sur le port donné (4179 par défaut) et le Chromium de Playwright en rendu logiciel, avec les arguments de `playwright.config.ts`. Compter une vingtaine de minutes ; lancer un seul tour à la fois sur une machine partagée.
- Les preuves chiffrées de la coupe sont dans `tests/unit/coupe.test.ts` (règles, garde-fou de structure, balayage de 2 170 positions d'œil vérifié par lancer de rayons, sources de nuanceur sans `discard` hors du define `PMB_CUT_DITHER`, règle « quel matériau porte la trame ») et `tests/e2e/coupe.spec.ts` (glissés, fondu, repos sans dessin, trame seulement pendant le fondu, aucun programme compilé ni aucune requête GL de premier usage — journal de liaison, emplacements des uniformes — pendant les images du premier fondu ; attributs `data-trame`, `data-trame-pret` et `data-programmes` de la scène). Les variantes « trame » ne sont préparées que pour les matériaux opaques qui dessinent au moins un élément de la coupe ; leur premier usage est fait hors des images (`primeCutDither`, `src/render/cutDither.ts`).

## Cadence : temps de carte graphique par image

Hors des trois contrôles ci-dessus. La ligne « Cadence » de « Sous le capot » est plafonnée par l'écran (60 i/s) : elle ne dit rien d'une carte qui a de la marge. `tools/captures/cadence.mjs` relève, image par image pendant la rotation lente, le **temps de carte graphique** (requête de minuterie `TIME_ELAPSED` d'`EXT_disjoint_timer_query_webgl2`), les appels de dessin, les triangles et les programmes de nuanceur vivants, sur un ou plusieurs sites construits.

```sh
npx vite build                                                     # dist/ de ce dépôt
node tools/captures/cadence.mjs                                    # ce dépôt, Standard et Max, 3 séries
node tools/captures/cadence.mjs --root /chemin/avant --root . --label avant --label apres --repeat 4
node tools/captures/cadence.mjs --levels max --frames 1000 --repeat 1 --out captures/cadence/essai.json
node tools/captures/cadence.mjs --root /chemin/avant --root . --levels standard --repeat 2 --detail
node tools/captures/cadence.mjs --root /chemin/avant --root . --tour images --tour temps --label avant --label apres
```

- **Racines** : `--root <dossier>` désigne un dossier qui contient `dist/` (défaut : ce dépôt), répétable ; `--label` nomme chaque racine (défaut : nom du dossier). Une ancienne version se prépare par `git archive <commit> | tar -x -C <dossier>`, un lien `node_modules` vers celui du dépôt, puis `npx vite build` dans ce dossier.
- **Serveur** : intégré, une racine par port à partir de `--port` (4321 par défaut), sous `/PimpMyBichon/` comme GitHub Pages ; service worker bloqué (pas de précache pendant la mesure).
- **Page** : Chromium de Playwright sur la vraie carte (ANGLE sur OpenGL ES : `--use-angle=gl-egl --ignore-gpu-blocklist --enable-gpu`), 412 × 915 à densité 2 (rendu de 824 × 1830 px, proche du téléphone de référence), mouvement non réduit. Une série = une page neuve : niveau choisi par le bouton rond « Atelier », rubrique « Réglages » (menus éclatés), rechargement, la rotation lente repart de la vue de départ. Une version d'avant les menus éclatés (bouton « Réglages » dans le dock) ne se mesure plus telle quelle : l'outil ne cherche plus ce bouton.
- **Relevé** : crochets posés avant le code de l'app (aucune aide de sa part, donc valable sur une ancienne version) : une requête de minuterie autour de chaque rappel `requestAnimationFrame` qui dessine, appels et triangles comptés sur `drawElements`/`drawArrays`, programmes comptés sur `createProgram`/`deleteProgram`. On attend le véhicule posé, on saute `--skip` images (120), puis on garde un tour entier de rotation lente (la médiane ne dépend donc pas de l'instant de départ) : au temps (`--tour temps`, défaut : 66,7 s de rotation, écarts entre images dessinées bornés à 0,1 s comme l'app, quelle que soit la cadence) ou en images (`--tour images`, versions jusqu'à 8dc262f, où la rotation avançait d'un angle fixe par image : 4 000 images). Un `--tour` par `--root`, dans l'ordre. `--frames <n>` impose n images à toutes les racines (essai court). Contrôlé par l'azimut réel : 359,6° à 58 i/s, 357,1° à 43 i/s.
- **Bruit** : `--repeat` séries par racine et par niveau (3), ordre des racines inversé une série sur deux. La synthèse donne la médiane des médianes de série, et le bruit comme demi-étendue de ces médianes. Relever aussi `uptime` : sur un poste chargé (rendu logiciel d'autres parcours), le temps de carte monte de quelques pour cent ; refaire la série finale au calme.
- **Détail** : `--detail` ajoute au JSON, par série, chaque image `[rang, angle en degrés depuis la première image gardée, temps de carte en ms, appels, matériaux en trame]` (« matériaux en trame » vaut −1 sur une version qui n'expose pas `data-trame`). Sur ce poste, une même fenêtre d'angle varie de ± 1 ms d'une série à l'autre (perturbations passagères) : comparer des médianes de série, pas des fenêtres isolées.
- **Sortie** : une ligne par série pendant la mesure, puis une ligne par racine et par niveau (`médiane … ms (± bruit) · p90 … · appels · triangles · programmes · véhicule posé à … s`) ; relevé complet en JSON (`--out`, défaut `captures/cadence/cadence-<date>.json`) : par série, médiane, neuvième décile, moyenne et maximum du temps de carte, appels, triangles, programmes, images par seconde, fréquence de la carte (Intel, sysfs), instants de démarrage (première image, véhicule posé, trame de la coupe prête si la version l'expose), attributs de `.stage`.
- **Limites** : une carte de bureau ne reproduit pas forcément le coût d'une carte de téléphone (tuiles, test de profondeur précoce) : ce relevé compare des versions sur ce poste, il ne prédit pas la cadence d'un Adreno. `--logiciel` passe en rendu logiciel (pas de minuterie : seuls appels, triangles et programmes ont un sens). Compter environ une minute et demie par série.

### Sur le téléphone : « Comparer »

« Sous le capot », bouton « Comparer » (à côté de « Mesurer ») : cinq variantes de la scène au niveau en cours, mesurées chacune deux fois, à l'aller puis au retour (A B C D E, puis E D C B A), en 33 s environ sans toucher à rien. Une dérive régulière (chauffe, fréquences) s'annule dans la moyenne des deux passages, et leur écart dit le bruit de l'essai. Chaque fenêtre attend que les nuanceurs soient prêts et que le nombre de programmes ne bouge plus, puis un temps de pose (2,5 s la première fois, le temps que les fréquences remontent, 0,5 s ensuite) et 2,5 s de rotation. Un nuanceur compilé, un écran retaillé (pixel ratio remis par le Canvas, téléphone tourné) ou la trame en préparation relancent la fenêtre ; au-delà de trois reprises, la variante est notée « non mesurée » avec la vraie raison, et son retour n'est pas tenté. Les cinq : **Réglage en cours** ; **Trame partout** (trame posée sur tous les matériaux opaques du décor, dans l'ordre de dessin actuel : ce n'est pas exactement l'état d'avant `8dc262f`, qui dessinait dans l'ordre par défaut et tramait aussi les voiles transparents) ; **Sans reflet du sol** ; **Sans mobilier** (groupes `garage_mobilier`, `garage_oeuvres` et `garage_contact` cachés : le poids du décor remodelé ; la coupe continue de décider pour eux, et la sonde, si elle se refait pendant la mesure, les voit quand même) ; **Densité 1**.

Dans chaque fenêtre, sur les mêmes images : la cadence (intervalles entre les horodatages `requestAnimationFrame`, calés sur l'écran), le temps de carte (une requête `TIME_ELAPSED` de `EXT_disjoint_timer_query_webgl2` encadre chaque image, du début du calcul à la fin de la chaîne d'image ; résultats lus une à trois images plus tard, images « disjointes » écartées, médiane par fenêtre ; rien si le navigateur ne donne pas la minuterie, ou si un outil en a déjà une en cours), le temps « processeur » (fil principal par image) et les appels. Chaque ligne donne la moyenne des deux passages, l'écart au réglage en cours (« dans le bruit » s'il ne dépasse pas le bruit de l'essai) et l'écart aller-retour. Bruit de l'essai : le plus grand écart aller-retour d'une même variante, pour la cadence et pour la carte ; au-delà de 10 % de la valeur du réglage en cours (0,5 ms au moins), l'état conseille de recommencer (la cadence ne compte pas quand le réglage en cours est au plafond de l'écran). Rythme de l'écran : estimé sur les horodatages (plus longue période de 50 à 165 i/s dont 90 % des intervalles sont des multiples) ; une ligne dont la cadence l'atteint à 97 % est marquée « au plafond de l'écran ». Limite : un écran à 120 i/s dont toutes les images prennent exactement deux périodes est pris pour un écran à 60 i/s.

Abandon si le panneau se ferme, l'onglet se cache, le contexte WebGL se perd, le mode photo s'ouvre, le niveau change ou la scène s'arrête ; tout revient à l'état d'origine (pixel ratio, reflet du sol, mobilier, trame), et aucune ligne n'est gardée tant qu'aucune variante n'a fini ses deux passages. Logique pure : `stepCompare`, `combinePasses`, `readCompare`, `estimateScreen` (`src/render/frameMeter.ts`, `tests/unit/mesure-comparee.test.ts`) ; parcours : `tests/e2e/mesure.spec.ts`.

Pourquoi la minuterie de la carte et pas la lecture d'un pixel : un « coût d'une image » mesuré en forçant la fin du travail de la carte (`gl.readPixels` d'un pixel en fin d'image) a été essayé (correction E, 15 novembre). Il met processeur et carte bout à bout : sur la carte du poste, ses écarts entre variantes s'éloignaient de ceux de la minuterie de 1,5 à 4,8 ms (« Sans reflet du sol » retire aussi 2 à 3 ms de processeur). Il n'est donc pas affiché. La minuterie de l'app, comparée à celle de `tools/captures/cadence.mjs` sur des images alternées des mêmes fenêtres, donne les mêmes écarts entre variantes à 1 ms près en Standard (0,3 à 0,8 ms sur 4 essais), et à 0,9 à 1,9 ms en Max sous une charge de 13 à 20 (signes changeants : bruit, pas biais).

## Formes du décor : studio de contrôle

Hors des trois contrôles ci-dessus. Le vocabulaire de formes du décor (`src/data/garageShapes.ts`) se construit par `shapeGeometry` de `src/scene/garage/shapes.ts` : repères, sens des contours, budgets de triangles et un exemple par forme sont écrits en tête de ce fichier. `tools/captures/studio.mjs` photographie une planche de pièces du studio (`src/dev/studio/`, page de développement absente du build).

```sh
node tools/captures/studio.mjs salon garage --port 5201            # une famille du mobilier : captures/deco/salon-garage.png
node tools/captures/studio.mjs canape-a studio --port 5201 --out captures/deco/salon   # un objet seul
npx vitest run tests/unit/mobilier.test.ts                         # noms, matériaux, œuvres, place, budgets par famille et des néons, recoupements bornés, connexité des pièces
```

- **Mobilier** : planches toutes faites, tirées de `src/data/garageProps/*.ts` (rien à déclarer) : une par famille (`salon`, `atelier`, `engins`, `loisirs` : tous ses objets côte à côte, étiquette « nom · triangles ») et une par objet (nom sans `placeholder_`, tirets : `canape-a`, `moto-sportive`, `panneau-cible`…). Vraies matières de `GARAGE_MATERIALS` (cartes comprises), œuvres posées (`art`) avec leur dessin, réglées comme au garage (`artworkMaterial` et `ART_GAP` de `src/scene/garage/artwork.ts` : œuvres découpées sans aplat). Pas d'assombrissement de pied ni de tache de contact : ils n'existent qu'au garage (`src/scene/garage/build.ts`). Un objet adossé est tourné pour montrer sa face côté pièce ; tous sont posés au sol du studio.
- **Capture** : 1600 × 1000, écrite dans `<dossier>/<planche>-<éclairage>.png` (`--out <dossier>`, `captures/deco` par défaut) ; une option de vue ajoute son suffixe (`-a60`, `-c0-5`, `-damier`). Le script lance le serveur de développement sur le port `--port <n>` (5191 par défaut ; ou réutilise celui qui y tourne), le Chromium de Playwright en rendu logiciel avec les arguments de `playwright.config.ts`, attend l'attribut `data-studio-pret` de la page (posé quand les dessins des œuvres sont arrivés ; 60 s au plus), puis arrête le serveur qu'il a lancé, et lui seul. Plusieurs captures en même temps : un port chacune (modeleurs : 5201 à 5204). Une dizaine de secondes par capture.
- **Éclairages** : `studio` (environnement neutre, une lumière principale) ou `garage` (bande bleu-violet à gauche, rouge à droite, environnement sombre). Sol sombre légèrement brillant, caméra de trois quarts cadrée sur la planche.
- **Autres planches** : `formes` (toutes les formes et variantes) et `exemples` (canapé en coussins, roue, casque), par exemple `node tools/captures/studio.mjs formes studio --cadre=0-5 --azimut=60 --damier`.
- **Options** : `--azimut=<degrés>` tourne la caméra (20 par défaut, 0 = de face) ; `--cadre=<i>-<j>` cadre les pièces de rang i à j pour les voir de près ; `--damier` pose un damier de 10 cm (ligne rouge au mètre) sur toutes les pièces pour juger les coordonnées de texture.
- **Page à la main** : `npx vite --port 5191 --strictPort`, puis `/PimpMyBichon/src/dev/studio/index.html?planche=formes&eclairage=garage` ; souris pour tourner autour.
- **Ajouter une planche** : un fichier dans `src/dev/studio/planches/` qui exporte `planches` (nom → liste de pièces : forme, position, rotation, couleur, rugosité, métal, étiquette ; ou `materiau` du garage, `objet`, `oeuvre`). Outils de `src/dev/studio/registre.ts` : `grille` range des pièces isolées sur le sol, `objet` pose un objet composé (décalage et lacet). Planches fournies : `formes` (toutes les formes et variantes, étiquetées avec leur nombre de triangles) et `exemples` (canapé en coussins, roue, casque).
- **Test** : `tests/unit/formes.test.ts` vérifie chaque forme et ses variantes (nombres finis, normales unitaires et du côté de la face, boîte englobante, budget, surface fermée et tournée vers l'extérieur, volume, coordonnées de texture en mètres), la fusion de toutes les formes, les paramètres refusés, et que les formes d'origine se construisent comme le faisait `partGeometry`.

## Véhicules modelés par le code, aperçu, pack de musique

Hors des trois contrôles ci-dessus.

| Commande | Script | Ce qu'elle fait |
|---|---|---|
| `npm run vehicles:build [-- <id>…]` | `tools/vehicles/build.mjs` | importe `assets-src/vehicles/<id>/model.mjs` et écrit `public/assets/vehicles/<id>/body.glb` (jamais versionné) ; affiche triangles, appels de dessin, matériaux, nœuds, boîte englobante, poids et durée. Fabrique ensuite, pour chaque véhicule, le concept compris, son modèle allégé `leger.glb` (`tools/vehicles/leger.mjs`, tiré de `body.glb`, pour les rivaux d'une course à plusieurs : 22 000 triangles, 12 appels de dessin et 600 ko au plus, roues comprises ; au-delà, sortie en erreur). Fabrique aussi les roues partagées (`tools/vehicles/roues.mjs` : une jante par dessin, un pneu par type et par genre, d'après `public/assets/shared/wheels/catalogue.json`) dans `public/assets/shared/wheels/` (jamais versionnées), et compte chaque véhicule complet, la jante et le pneu les plus lourds posés sur chacune de ses ancres `roue_*` : au-delà du maximum du § 8 (400 000 triangles, 80 appels de dessin, 6 de plus par roue au-delà de quatre), il le dit « HORS BUDGET » et sort en erreur. Lancé d'office avant `npm run dev`, avant `npm run build` et dans `npm run check` |
| `node tools/vehicles/origine.mjs <source.glb> <id>` | `tools/vehicles/origine.mjs` | découpe un modèle téléchargé (licence ouverte) en coques et en teintes, sans textures ni roues, dans `assets-src/vehicles/<id>/origine.glb` ; mode d'emploi : `assets-src/vehicles/LISEZ-MOI.md` |
| `node tools/captures/vehicule.mjs <id> [--port <n>]` | `tools/captures/vehicule.mjs` | page d'aperçu `src/dev/vehicule/` (peinture de l'app, studio à deux barres néon) sur la vraie carte : six vues, `planche.png` et la vignette `thumb.webp` dans `captures/vehicules/<id>/` |
| `npm run sons:ecoute [-- --port <n>]` | `tools/sons/ecoute.mjs` | page d'écoute locale (127.0.0.1:4950, jamais publiée) : par famille et par emplacement, les découpes du dossier privé `.private-assets/sons/` avec description, durée, régime estimé et licence ; écoute, boucle réglable, choix écrit dans `assets-src/sons/choix.json`. Mode d'emploi : `tools/sons/LISEZ-MOI.md` |
| `npm run sons:build [-- --famille <id>] [-- --verifier]` | `tools/sons/build.mjs` | fabrique les sons d'après le choix : `public/assets/audio/engines/<famille>/` (Opus mono 48 kHz, boucles sans clic, niveaux égalisés, `engine.json`) et `public/assets/audio/sfx/<famille>/`, puis `src/audio/engine/familles.json` et la section « Sons » de `CREDITS.md` ; versionnés (la CI n'a pas le dossier privé). Sans dossier privé ni ffmpeg : ne fait rien et le dit |
| `npm run radio:pack -- <source> <sortie> [--par-station]` | `tools/radio/pack.mjs` | fabrique un pack de musique (ZIP sans compression, noms UTF-8) : un ZIP version 2 pour tous les sous-dossiers de `<source>` (un sous-dossier = une station), ou un ZIP version 1 par station ; jamais versionné |

- **Générateur** : boîte à outils `tools/vehicles/kit.mjs` (loft, révolution, tube, symétrie, roues voiture et moto, optiques), écrivain GLB `tools/vehicles/glb-writer.mjs` ; elle refuse tout matériau hors des conventions du § 8. Mode d'emploi et exemple : `assets-src/vehicles/LISEZ-MOI.md`. Le build est déterministe (octets identiques d'un build à l'autre).
- **Catalogue** : un dossier `public/assets/vehicles/<id>/` avec `vehicle.json` suffit ; `src/data/vehicles.ts` le découvre au build, le valide (une erreur cite le fichier) et le trie par `order`. La liste des modèles présents est relevée au démarrage de Vite : en développement, un GLB produit après le démarrage reste « modèle absent » jusqu'au redémarrage du serveur.
- **Pack de musique** : chaque sous-dossier devient une station ; titre et artiste viennent des étiquettes ID3, sinon du nom de fichier (« 01 - Artiste - Titre.mp3 »). Le ZIP s'importe dans l'app par fichier, par adresse, ou par un lien `…/PimpMyBichon/?pack=<adresse du ZIP>` (recette dans `docs/DEPLOIEMENT.md`). L'hébergement doit servir le ZIP en https avec l'en-tête `Access-Control-Allow-Origin` ; pour la reprise après coupure, il doit aussi accepter les requêtes `Range` et exposer `Content-Length` et `Content-Range`.
## Cartes de sortie (`tools/maps/`)

Une carte = un dossier `assets-src/maps/<id>/` avec sa définition écrite à la main, `carte.json`
(fournisseur de données, emprise, itinéraire, couloir, pas du relief, départs proposés, points de
vue des captures). Aucun identifiant de carte dans le code.

### Ajouter une carte, du lieu aux temps de référence

1. **Choisir le lieu.** Une route connue par sa forme (lacets, front de mer, ligne droite) sort mieux qu'un
   lieu connu par ses monuments, qu'il faut modeler. Compter 3 à 20 km. Vérifier sur
   openstreetmap.org que la route est d'un seul tenant et noter son numéro (attribut `ref`).
2. **Choisir les sources** : `fournisseur` et `relief`, deux choix séparés (tableau ci-dessous). Avec
   `monde`, ajouter `pays`. Une source nouvelle : lire sa licence à la page d'origine avant de télécharger.
3. **Écrire `assets-src/maps/<id>/carte.json`** en partant d'une carte voisine : `mont-haruna` ou `route-66`
   (route numérotée à l'étranger), `miami-beach` (ville étrangère, mer), `plateau-matheysin` (route en
   France), `monaco-circuit` (boucle), `paris-seine` (fleuve et monuments). L'`emprise` déborde le parcours de 500 m
   au moins ; `lointain.loin.pas` est un multiple de `lointain.proche.pas`. Dire dans `note` pourquoi chaque valeur.
4. **Télécharger** : `npm run maps:fetch -- <id>`, avec le réseau, de 2 à 30 minutes. À lire dans le relevé :
   longueur, suite des rues, `demi-tours` (étape mal posée : la mettre sur un carrefour, ou rogner), et
   « attention » (relief troué). S'il s'arrête, corriger `carte.json` et relancer : ce qui est déjà dans
   `brut/` n'est pas redemandé.
5. **Fabriquer** : `npm run maps:build -- <id>`. À lire : `pente` (plus de 15 % sur une vraie route : monter
   `lissageAltitude`), `rayon`, `fautes` de chaussée, `herbe`. Une épingle qui se replie : baisser `rayonMin`
   (8 au moins) ou `largeurMin.virage`.
6. **Regarder** : `node tools/maps/plan.mjs <id>`, puis `node tools/captures/carte.mjs <id>`.
7. **Recaler les départs** sur les virages et le profil de `route.json` (règles plus bas), et refaire le point 5.
8. **Écrire le manifeste** `public/assets/maps/<id>/map.json` (`src/data/mapTypes.ts`, `MapManifest`) : nom,
   `kind`, `order`, `zone`, et `credits`, recopiés de `sources` dans `donnees.json`. C'est lui qui fait
   apparaître la carte dans l'app. Ajouter la source et sa licence à `CREDITS.md`.
   Si la carte a une vraie ligne droite, la déclarer dans `droites` : `{ "id": "collins", "label": "Collins
   Avenue", "at": 1310, "longueur": 1000 }` (`at` : abscisse du départ dans `route.json`, en mètres ; `longueur` :
   mètres courables depuis là). C'est tout ce qu'il faut pour qu'elle apparaisse en Rodéo : le 400 m et le
   1 000 m y sont proposés s'ils tiennent dans `longueur` (`src/data/rodeo.ts`). `maps:check` exige un rayon de
   400 m au moins, 6,4 m de chaussée, et 100 m sans virage serré après l'arrivée (`tools/maps/droites.mjs`).
9. **Contrôler** : `npm run maps:check -- <id>`, puis `npm run assets:check`.
10. **Temps et scores** : `npm run courses:temps -- --carte <id>`, puis `npm run courses:drift -- --carte <id>`.
    Ils écrivent `courses.json` et `drift.json` à côté du manifeste : sans eux, pas de médailles. À refaire
    chaque fois que le tracé, la largeur ou un départ change. `courses:temps -- --rodeo` ne refait que les temps
    des lignes droites (quelques secondes).
    Pour un véhicule neuf, `courses:drift -- --ajouter <id,id>` ne calcule que lui et garde les paliers des autres.
11. **Fond de chargement** : une prise dans `tools/fonds/prises.json`, puis `npm run fonds:build -- <id>` (`y`, facultatif :
    hauteur du véhicule dans l'image, 0,5 d'office ; plus bas, un monument haut tient dans le cadre). La
    vignette du menu en sort : `node tools/captures/catalogue.mjs` écrit `src/ui/catalogue/lieu-<id>.webp`.
12. **Verser** : `carte.json`, `donnees.json`, `map.json`, `courses.json`, `drift.json`, les deux fonds et la vignette. `brut/`,
    `route.json`, `apercu.json`, `chunks/` et `lointain.glb` ne sont jamais versionnés.

### Relief (`relief` dans `carte.json`, `tools/maps/fournisseurs/relief.mjs`)

| `relief` | Où | Ce que c'est | Licence |
|---|---|---|---|
| `ign` (à défaut) | France, Monaco | sol nu, service d'altimétrie de l'IGN | Licence Ouverte 2.0 |
| `japon` | Japon | sol nu à 5 m, à défaut 10 m, tuiles de l'autorité japonaise (GSI) | libre avec mention de la source |
| `etats-unis` | États-Unis | sol nu (1 m par endroits), interpolé par le service de l'USGS | domaine public |
| `monde` | ailleurs, avec `pays` | haut des arbres et des toits, au mètre entier, tous les 30 m | mention propre au pays |
| `plat` | bord de mer sans relief | 0 m partout, déclaré | aucune |

- `monde` est lissé sur 75 m, sinon chaque pâté de maisons et chaque lisière fait une bosse. On y perd ce qui
  est plus étroit que 100 m environ (talus, replats d'épingles, ravins : 28 m d'écart au pire dans un essai en
  montagne) et le sol reste 5 à 15 m trop haut sous une forêt ou un centre-ville continus : une route de lacets
  y sera mauvaise. Un pays dont la mention n'est pas dans `MENTIONS` est refusé.
- Un point sans donnée ne vaut 0 m qu'en mer (ou à 15 m du rivage), sur une carte qui déclare `mer`. Hors de
  l'emprise, c'est le trait de côte d'OpenStreetMap qui dit où est la mer, même pour une carte de l'IGN : une
  requête de plus, faite seulement s'il manque des points. À terre, un trou est rempli d'après ses voisins et
  annoncé ; plus de 5 % de points manquants arrêtent le téléchargement.
- Sur un pont et dans un tunnel, l'altitude de la route est interpolée d'un bout à l'autre.

### Champs de `carte.json`

- **Itinéraire** : `route`, `depart` et `arrivee` (une route numérotée de bout en bout), ou
  `itineraire` : des `etapes` (longitude et latitude, ou `carrefour` de deux rues nommées, avec
  `par` : les rues préférées pour y arriver), reliées par le plus court chemin sur les `routes`
  numérotées données (« D1085 » pour l'IGN ; avec OpenStreetMap, un des numéros de l'attribut `ref`, écrit
  pareil : « 33 », « US 66 Hist ») ou, sans elles, sur toutes les rues carrossables de l'emprise ; `boucle` pour
  un circuit refermé, `sensIgnore` pour une route fermée (sens uniques ignorés), `penalite` (4) :
  coût des rues non préférées. Le relevé de `maps:fetch` liste les rues traversées et les demi-tours.
- **Mer** : `"mer": true` referme le trait de côte (limite terre-mer) sur l'emprise, du côté où le
  parcours ne passe pas ; altitude 0.
- **Fabrication** : `pasRail`, `pasProfil` (un profil en travers tous les N points, 2 par défaut),
  `lissagePlan`, `lissageAltitude`, `longueurTroncon`, `hauteurMax` des bâtiments (40 m par défaut),
  `pasLampadaires` (15 m), `porteeEau` (1 200 m : l'eau visible depuis un tronçon y est entière),
  `glissieres` (`"partout"` : un circuit en ville ; `"rares"` : au dehors des virages serrés seulement, le vide
  reste ouvert ailleurs).
  `virages` (`"nets"` : pour une route à épingles, la bande de terrain s'arrête au cœur de l'épingle au lieu de le
  traverser et d'y dresser des lames ; les cartes sans ce champ ne changent pas).
  `vitesseMin` (km/h) : plancher des vitesses limites, pour une ville limitée à 30.
  `viaducs` (`[[début, fin], …]`, abscisses du rail) : ponts du parcours, à la place de ceux de la donnée ; quand le
  parcours repasse dessous, la travée s'ouvre et le sol continue. `urbain: true` : trottoirs partout, sans herbe de talus.
  `combler: true` : bouche les jours du terrain entre deux branches rapprochées du parcours (`tools/maps/comblement.mjs`).
- **Nivellement** (`nivellement`, `tools/maps/nivellement.mjs`) : là où le relief mondial lit le haut des toits, une surface
  souple passe par la route (`profil` : `[abscisse, altitude]`) et par des points cotés (`sol` : `[longitude, latitude,
  altitude]`) ; le relevé reprend la main entre 160 et 500 m du dernier point.
- **Pavés** (`paves` : `[[début, fin], …]`, abscisses) : chaussée de petits pavés sombres, sans autre effet que l'image.
- **Massifs** : `"massifs": false` retire les bosquets du bord de route.
- **Habillage du lieu** (`tools/maps/habillage.mjs`) : tout est facultatif, une carte qui n'en déclare rien ne
  change pas. L'app lit le style, jamais le nom de la carte.
  - `climat` : `"aride"` (sable, roche rouge, plantes sans fleurs, ciel violet la nuit), `"brumeux"` (brume
    couchée dans les creux), `"encaisse"` (rue au pied d'immeubles hauts, éclairée de jour par le ciel), `"forestier"` (sapins
    sombres, prés gras, nappe basse au fond des vallons), `"cretes"` (automne doré, montagnes en plans bleus) ou `"hivernal"`
    (arbres nus, blancs quand il neige). Teintes et brume par moment dans `src/data/climats.ts`.
  - `modeles` : `arbre` (`"platane"`, `"cedre"`, `"yucca"`), `lampadaire` (`"lanterne"`, `"papier"` ou `"globes"` : trois globes laiteux), `glissiere: "blanche"`,
    `axe: "jaune"` (double ligne pleine dans les virages, tirets ailleurs), `virage: "panneaux"` (chevrons aux virages serrés seulement, sans
    la lisse que l'app ajoute aux virages ouverts).
  - `semis` : `espece` (`arbre`, `hetre`, `massif`, `cactus`, `rocher`), `zones` (abscisses `[de, a]` plantées ; absentes, partout), `parHectare`, bande `de`…`a` en mètres depuis le
    bord de l'accotement, `taille` (deux échelles). Posé sur le terrain seulement, loin des chaussées, de l'eau et
    des murs ; en agglomération, au-delà de 17 m.
  - `mobilier` : `miroirs: true` (un miroir rond au dehors de chaque épingle, trouvée d'après le tracé) et `objets`
    (`nature` : `distributeur` ou `lanterne`, `s`, `cote`, `ecart` au-delà de l'accotement, `nombre`, `pas`).
  - `aires` : `debut`, `fin`, `largeur` ; la chaussée s'élargit sur ce tronçon (parking, belvédère).
  - `bati: "bois"` : maisons de planches ; `devantures` (`debut`, `fin`, `cote`) bâtit des rangées de façades à
    fronton le long de la rue, à la place des bâtiments de la donnée qu'elles recouvrent.
  - `enseignes` : `mots` (nature de commerce → mot de l'enseigne, pris dans `SIGN_ITEMS`,
    `src/drive/scene/enseignes.ts`, mots génériques seulement ; les enseignes d’ambiance n’y sont plus que des formes) et `poses` (`s`, `cote`, `genre`).
- **Grande ville d'Asie, la nuit** (`"bati": "neon"`, `tools/maps/neons.mjs` ; façades et enseignes :
  `src/drive/scene/villeNeon.ts`) : immeubles étroits vitrés, seuls les murs vus de la route sont écrits.
  - `neons` : `jeu` (mots d'enseigne, `assets-src/maps/enseignes/<jeu>.json` et son dessin, refait par
    `node tools/maps/enseignes.mjs <jeu>` sur un poste qui a la police, puis versionné), `partout` (part des façades à
    enseignes), `serre` (part des vides du bord de rue bâtis d'immeubles étroits), `zones` (`de`, `a`, `densite`,
    `ecrans` : part d'écrans animés, `serre` ; la première zone qui contient l'abscisse l'emporte), `ecrans` (écrans
    posés un par un : `s`, `cote`, `largeur`, `hauteur`, `y`, `motif`), `viaducs` (`s`, `angle`, `portee`, `largeur`,
    `dessous`, `metro` : une rame éclairée y passe), `fils` (`de`, `a`, `cote` : poteaux et fils électriques).
  - `marquage` : `rives` (lignes blanches), `losanges` (avant les passages piétons), `arrets` (abscisses des 止まれ
    peints), `carrefours` (`s`, `rayon`, `foule` : grand passage en travers et en diagonale, personnes qui attendent).
  - `fabrication.etagesDefaut` (`surface`, `de`, `a`) : étages tirés au sort quand la donnée n'en dit rien ;
    `fabrication.raserBosses` : ôte du relief les remblais plus étroits que deux fois ce nombre de mailles.
- **Piste fermée** (bloc `piste`, avec `"modeles": { "bord": "piste" }` ; `tools/maps/vibreurs.mjs`,
  `tools/maps/tribunes.mjs`, dessin dans `src/drive/scene/circuit.ts`) : vibreurs aux virages trouvés d'après le tracé,
  puis dégagement roulable, puis glissière ou mur de pneus. Place roulable écrite dans `route.json` (`piste.place`).
  - `accotement` et `virage` : largeur du dégagement en ligne droite et en virage, m ; `peint` : abscisses au bitume
    peint au lieu des graviers ; `eclaires` : abscisses des mâts d'éclairage rapprochés.
  - `depart` (portique), `stands` (`de`, `a`, `cote`, `ecart`), `tribunes` (`s`, `cote`, `longueur`, `rangs`, `ecart`,
    `toit`), `passerelles` (abscisses), `campements` (`s`, `cote`, `ecart`, `tentes`), `foret` (abscisses bordées d'une
    lisière dessinée au second plan).
  - `fabrication` : `epingles` (`[abscisse de la pointe sur l'axe brut, rayon]` : l'épingle s'ouvre vers l'extérieur),
    `foret` (`pMin`, `pMax` : densité tirée des bois de la donnée), `hetres` (part de feuillus).
  - Arbres et bâtiments : posés sur le terrain dessiné ; rien au-delà de 80 % du couloir, là où son bord plonge. Les noms
    de course des virages ne sont pas gardés dans `donnees.json`.
  - `marquage` : `axe: false` (pas de ligne au milieu), `grille` (`s`, `places` : places de départ peintes).
- **Port de commerce** (bloc `port`, avec `piste` et `"modeles": { "bord": "port" }` ; `tools/maps/port.mjs`,
  `src/drive/scene/docks.ts` ; modèle : `assets-src/maps/docks-yokohama/carte.json`) : une piste fermée (dégagements et
  virages de `piste`, ici `"vibreurs": false`, et `"jointure": true` pour le virage qui passe la jointure de la boucle) sur le béton d'un port. Tout se place par l'abscisse `s` et le `cote` de la
  marche : `bords` (murs de conteneurs au ras du dégagement, à la place de la glissière : `etages: [min, max]`, `rangs`),
  `parcs` (blocs en retrait), `grues` (à cheval sur la route ou au bord de l'eau, `levee` : flèche en l'air), `portiques`
  (`route: true` : enjambe la chaussée), `hangars`, `vrac`, `navire`, `remorqueur`, `bouees`, `enFace` (le quai d'en face),
  `pont` et `ville` (au large). Le reste est semé : glissières de béton, pneus au dehors des virages de moins de 130 m de
  rayon, mâts de trente mètres, lampadaires, engins, bollards. Rien ne mord sur la route ni sur l'eau : une pièce sans place
  est écartée et nommée au journal. Les bâtiments d'OpenStreetMap deviennent hangars, ou cuves s'ils sont ronds.
- **Chemin de ronde** (`rempart`, `tools/maps/crete.mjs`) : la route court sur un mur crénelé, de tour en tour.
  - `hauteur`, `hauteurMin` (m au-dessus du terrain), `pente` (la plus forte, 0,13 donne 14 % une fois lissée), `arrondi`
    (écart type du lissage en long, en points), `portee` (m : jusqu'où le relief est raccordé au mur).
  - `tours` : `pas`, `marge` (aux deux bouts), `ruines` (rangs des tours effondrées), `pavillons` (une tour sur tant porte un
    pavillon) ; `herbe` : tronçons `[de, a]` envahis d'herbe ; `pavillons` : `s`, `ecart` (m à droite), sur une butte.
  - `hameaux` (`x`, `z`, `maisons`, `rayon`) : villages du relief lointain, fenêtres allumées la nuit.
  - Largeur : la même partout, ou par `aires` emboîtées de 25 cm en 25 cm. Un rétrécissement net arrête la voiture à plus
    d'un mètre du parapet dessiné.
  - `modeles` : `arbre: "feuillu"`, `lampadaire: "papier"`, `chaussee: "dalles"`, `virage: "creneaux"` ; `climat: "cretes"`
    (forêt d'automne, brume dans les vallées).
- **Ville à fleuve et à monuments** : tout ce qui suit est facultatif, placé en longitude et latitude,
  et part dans `permanent.glb` (le fleuve, les repères vus de 2,5 km ou plus : chargé au départ) et
  dans `permanent/` (un fichier par case de 400 m et par repère : chargé à l'approche, puis gardé).
  - `"sol": "pave"` : le terrain est pavé hors des parcs et jardins d'OpenStreetMap, et le relief
    lointain se lit en toits. `couloir.horizon` (m) : bâtiments gardés jusqu'à cette distance de la
    route, écrits seulement s'ils dépassent ce qui les précède.
  - `quais.trouees` (`pas`, `largeur`, m) : trouées régulières dans les arbres, entre la route et l'eau.
  - `quais` (`berge` : hauteur en mètres de la berge basse au-dessus de l'eau ; `parapet` : la sienne, 0,95 par défaut) : murs verticaux, berge
    pavée et parapet le long des cours d'eau ; le terrain est coupé au pied du parapet, l'eau prend le
    miroir planaire. `surface` (m²) : tout plan d'eau plus grand est un fleuve, quand la donnée ne le dit pas.
  - `ponts` : `a`, `b` (les deux bouts), `largeur`, `genre` (`pierre` ou `fer`), `travees` (nombre
    d'arches ou ouvertures relatives), `bombe`, `teinte`, `neon`, `chaussee` (0 : passerelle),
    `bastions`, `pylones` (`tools/maps/arches.mjs`).
  - `bati: "pierre"` : immeubles de pierre à toits de zinc (`tools/maps/immeubles.mjs`) ; un mur que la
    route ne voit jamais n'est pas écrit. `modeles` : `arbre: "platane"`, `lampadaire: "lanterne"`.
    `bouquinistes` : tronçons de parapet garnis de boîtes à livres.
  - `reperes` : les monuments, visibles jusqu'à `portee` mètres ; le bâtiment d'origine est retiré.
    Chacun porte `id`, `lon`, `lat`, `axe` (degrés), une teinte et un style de `mur` et de `couvert`
    (`STYLES`, `tools/maps/volumes.mjs`). Ses volumes viennent d'OpenStreetMap dans un `rayon`
    (`sans` : identifiants écartés ; `regles` : style par identifiant ; `mini` : surface minimale au sol, en m²), de
    `volumes` écrits à la main (`boite`, `rond` ou `arc`, base `de`, sommet `a`, `toit`, `ht`), ou d'une
    `tour` ajourée (`profil`, `niveaux`, `arc`, `poutres`, `plateaux`, `fleche`). `osm: false` : tout à la main.
  - Dans un repère : `arc` accepte `aplati` (ellipse), et `arche` (`[u0, v0, u1, v1]`, sommet `a`, `baies` :
    milieu, largeur, hauteur sous clef ; `crete` brisée ; `dedans`) bâtit un mur percé d'arches à jour
    (`tools/maps/voutes.mjs`).
  - Remparts et coupoles : un repère à `remparts` (`contour` fermé [u, v, …], `h` par côté, `sauf`) suit le terrain, créneaux en
    queue d'hirondelle (`tools/maps/remparts.mjs`) ; un volume à `tour` (`cote`, `corps`, `etages`, `tente`, `lanterne`,
    `fleche`, `ronde`, `horloge`, `blanc`) y pose une tour. `toit: "bulbe"` et `bulbe` (`motif`, `a`, `b`, `cotes`, `relief`,
    `torsion`, `forme`, `or`, `ampleur`) coiffent un volume d'une coupole peinte (`tools/maps/coupoles.mjs`) ; `boule` (rayon) :
    boule dorée au sommet. Styles `brique`, `tuiles`, `bulbe`, `galerie` (vitrines aux arêtes d'ampoules).
- **Ville à tramways** (s'ajoute à la ville à fleuve) :
  - `dallage` (`[[de, a], …]`, abscisses) : chaussée en grandes dalles de granit ; `tramway` : la même chaussée avec deux voies de
    rails encastrés sur `rails` (`[[de, a], …]`), câbles au-dessus (`cables: false` pour s'en passer), et des `rames` arrêtées au
    bord (`s`, `cote`, `ecart` du bord de l'emprise au flanc, `longueur`). Outil `tools/maps/tramway.mjs`, image
    `src/drive/scene/rails.ts` ; ni l'adhérence ni le son ne changent.
  - `paroisLumineuses` (`de`, `a`, `teintes`) : filets de couleur sur les parois d'un tunnel, bornés aux parois dessinées ; la teinte glisse d'un bout à l'autre.
  - `lumieres` (`[[x, z, hauteur, r, v, b], …]`) : lumières posées à la main sur une place.
  - `facades: "balcons"` : enduits ocre, gris et crème, garde-corps de fer, dalle de balcon au premier étage, stores de toile.
  - Styles de pierre `vitrage` (tour de verre, filets qui montent d'étage en étage)
    et `marbre` (gothique blanc, projecteurs blancs ; une teinte sans bleu en fait une verrière d'ogive, largeur en
    dixièmes et hauteur en cinquièmes de mètre) : `src/drive/scene/tours.ts`.
  - `modeles.virage: "rares"` : peu de chevrons, sans glissière, aucun qui montre son dos à sa route au fond d'une épingle. Une tour de rempart à `tente: 0`, sans `etages`, s'arrête à ses créneaux.
  - `nivellement` ne va pas avec `fabrication.lisserRelief` : le relief lissé est lu avant le nivellement et l'annule.
- **Vieille ville du sud** (s'ajoute à la ville à fleuve) :
  - `facades: "ocre"` : enduits de couleur, persiennes de bois, toits de tuiles ; une église garde une coupole, et les
    bâtiments compris dans `ruines` (rectangles `x0, z0, x1, z1` en mètres) deviennent des pans de brique
    (`tools/maps/eglises.mjs`). `facades: "enduits"` : seulement des façades de couleur.
  - `ilots` (`de`, `a` : distances à la route ; `etages` ; `libres` : rectangles laissés vides) : immeubles inventés
    derrière ce que la donnée connaît et le long du quai d'en face (`tools/maps/ilots.mjs`).
  - `fabrication.talusTunnel` : arbres et objets posés sur le talus d'un tunnel, au lieu du niveau de sa dalle, et murs en aile
    qui ferment ses deux têtes ; à mettre sur toute carte neuve.
  - `fabrication.arbresPortee` (m) : aucun arbre plus loin de la route, là où le bord du couloir plonge sous le relief lointain.
  - `degagements` (rectangles `x0, z0, x1, z1`, m) : ni bâtiment, ni arbre, pour ouvrir une vue.
  - `paves` (`[[de, a], …]`, abscisses) : chaussée de petits pavés de basalte, ou en rangs avec `modeles.chaussee: "rangs"` ;
    ailleurs, de l'enrobé. Une carte pavée qui ne déclare pas d'`enseignes` n'a que celles de ses commerces, sans néon d'ambiance.
  - `essences` (`de`, `a`, `espece` : `pin` ou `cypres`, `part`) : change une part des arbres de la donnée.
    `mobilier.objets` connaît aussi `pin`, `cypres`, `terrasse` et `fontaine` ; avec `libre` (rayon, m), un objet qui
    tomberait dans un mur ou sur une route n'est pas posé.
  - `modelages` (`a`, `b`, `profil` : `[[écart à droite, hauteur], …]`, `bouts`) : talus et creux ajoutés au relief.
  - `quais.niveau` impose l'altitude du fleuve, `quais.surface` (m²) range parmi les cours d'eau un plan d'eau que la donnée
    ne dit pas être un fleuve.
- **Ville de marbre** (s'ajoute à la vieille ville du sud ; modèle : `assets-src/maps/pise-nuit/carte.json`) :
  - `reperes` : volumes `anneau` (`[u, v, rayon, travées]`) et `galerie` (`[u0, v0, u1, v1, travées]`, le dehors à droite de la marche), avec `de`,
    `a`, `r` (fût), `fond`, `plein` : colonnettes sous arcs, à jour (`tools/maps/galeries.mjs`) ; `merlons` (`[u0, v0, u1, v1]`, `a`) :
    couronne d'une porte ou d'une tour ; `penche` (`[degrés, cap]`, 180 : vers le sud) incline le repère entier autour de son pied.
    Styles `marbre` et `arcature` (`src/drive/scene/marbre.ts`).
  - `murailles` (`min`, `epaisseur`, `teinte`, `tours` : `pas`, `cote`, `h`, `portee`, `lumiere`) : les murs de la donnée hauts d'au
    moins `min` mètres deviennent une enceinte à merlons, ouverte là où passe la route (`tools/maps/murailles.mjs`).
  - `pelouses` (contours `[longitude, latitude]`) : herbe d'une place, éclairée la nuit au pied des monuments (`tools/maps/pelouses.mjs`).
  - `quais.rive` (m) : l'eau avance jusqu'à cette distance du trottoir là où la route la longe, sauf autour de `quais.pointes`
    (`[longitude, latitude, rayon]`) (`tools/maps/rives.mjs`) ; `quais.murets` (m) : pas de muret de la donnée à moins de cette distance de la rive.
    Avec `quais.rive`, les façades « ocre » du premier rang laissent leur traînée sur l'eau, la nuit (`refleterFacades`).
  - `quais.mur` (`teinte`, `lumiere` de 0 à 7) : mur de quai en brique sur un pied de pierre, éclairé la nuit ; sans lui, pierre non éclairée.
  - `modeles.chaussee: "dalles"` avec `paves` : dallage blond sur ces portions, enrobé ailleurs.
  - `fabrication.vitrines` (m, 14 par défaut) : distance d'un commerce à laquelle un immeuble prend une devanture.
    `fabrication.bandeaux` (m) : au-delà, le bandeau du premier étage n'est plus écrit, et il n'a plus de dessous (0,3 Mo de moins à
    charger). `fabrication.combles: "bornes"` : pas de toit en pointe au-dessus de la rue au bout d'un mitoyen (les cartes d'avant sont laissées telles quelles).
  - `ponts[].endroit: true` : faces du parapet du bon côté (sans lui, on voit à travers depuis le tablier ; les cartes d'avant sont laissées telles quelles).
  - `fabrication` : `lisserRelief` (m) efface les toits du relief « monde » ; `detours` (`de`, `a` sur l'axe de la donnée, `par`
    ou `sol`) reprend le tracé ; `urbain: "partout"` : lampadaires et trottoirs partout, ponts compris.
  - Nouvelle carte : `node tools/maps/reperes.mjs <carte> --requetes` affiche les requêtes Overpass qui
    manquent ; ranger chaque réponse dans `brut/reperes/<repère>.json`, puis relancer sans l'option :
    `reperes.json` (versionné) en garde les volumes, sans aucun nom.
  - N'y mets ni œuvre d'architecte encore protégée, ni éclairage d'auteur.
- **Ville en gradins sur la mer** (s'ajoute à la ville à fleuve ; modèle : `assets-src/maps/monaco-ville/carte.json`) :
  - `fabrication.gradins: true` : de part et d'autre de la route, le terrain monte et descend par paliers plats tenus par des murs
    (moellons, enduit, arcades, bougainvilliers), avec une balustrade au bord du vide (`tools/maps/soutenements.mjs`). Les
    paliers hauts sont de niveau par tronçons de 14 m ; entre deux lacets, un mur ferme le dénivelé. Un virage
    trop serré pour un mur garde son talus ; au-dessus d'un tunnel, le terrain garde sa pente.
    Avec `sol: "pave"`, seul le sol peu pentu (moins de 9 %) est pavé, relief lointain compris : les versants restent verts.
    `fabrication.combler: true` va avec (jours entre deux bandes de terrain).
  - `facades: "riviera"` : façades Belle Époque crème, ocre, rose et jaune, toits plats à balustrade ; au-dessus de 25 m, tours à
    loggias et garde-corps de verre sur un socle de deux niveaux à vitrines (`src/drive/scene/riviera.ts`).
  - `quais.recul` (m) : distance de l'eau où se lit le niveau du quai (à la place de 44 m), quand la ville monte tout de suite ;
    `quais.bittes: true` : bittes d'amarrage. `quais.surface` range la mer parmi les plans d'eau à miroir.
  - `bateaux` : lignes d'amarrage (`de`, `a` en longitude et latitude, `pas`, `taille`, `genres` : `voilier`, `vedette`, `yacht`,
    `cotes`), hors de la terre et des pontons (`tools/maps/bateaux.mjs`).
  - `reperes` : `altitude` (m, celle de la donnée) pose un repère à une hauteur absolue ; un volume `bati` accepte `retrait` (m).
  - `course` (`depart`, `passerelles`, `tribunes`, `stands`, comme `piste`), avec `"modeles": { "bord": "course" }` : tribunes,
    grillages, pneus et vibreurs peints d'un circuit en ville. Tout ce qui est dur reste derrière la glissière du trottoir : la
    route, sa largeur et ses `bords` ne changent pas.
- **Route de l'océan** (tout est facultatif ; `tools/maps/houle.mjs`, `tools/maps/bungalows.mjs`, `src/drive/scene/houle.ts`,
  `src/drive/scene/cotier.ts`) : une carte sans `mer.houle` garde sa mer et son terrain, à l'octet près.
  - `mer` (celui de `carte.json`, à la place de `true`) : `houle: true` (l'eau porte sa distance au rivage : rouleaux, écume et eau claire ;
    elle continue au loin jusqu'à `large`, m), `falaise` (largeur de la paroi au bord de l'eau, m), `deblai` (hauteur ajoutée aux
    talus côté terre, m, jusqu'à l'abscisse `deblaiJusque`), `plages` (`[[début, fin], …]`, abscisses : sable en pente douce),
    `embouchures` (un plan d'eau à moins de tant de mètres au-dessus de la mer est ramené à son niveau).
  - `fabrication` : `talus` (pente des talus), `arbresMax` (arbres par tronçon, 900 par
    défaut), `belvederes` (`debut`, `fin`, `largeur` : bas-côté de gravier élargi des deux côtés).
  - `climat: "austral"`, `bati: "balneaire"` (maisons de planches sur plancher, vérandas), `modeles` : `arbre: "eucalyptus"`,
    `conduite: "gauche"` (panneaux à gauche), `trottoirs: false` (village au bas-côté de gravier).
  - `semis` : `plat: true` (jamais sur une paroi ; au bord de l'océan, seuls les `bloc` descendent sur la plage) ; espèces `fougere` et `bloc`. `mobilier.objets` : `portique`, `losange`,
    `kangourou`, `jetee`, `parasol`, `planches`, avec `pose` (`"axe"` : en travers de la route ; `"eau"` : au niveau de la mer), `tourne`
    (degrés) et `recul` (à tant de mètres du rivage).
- **Front de mer pastel** (`tools/maps/deco.mjs`, `tools/maps/frontdemer.mjs`, `src/drive/scene/deco.ts`) :
  - `bati: "deco"` : chaque bâtiment devient un petit hôtel pastel (moins de 20 m, ou hauteur inconnue) ou une barre blanche à
    balcons ; le mobilier suit (palmiers en rangs, feux sur câbles, bancs, bouches à incendie, bornes, voitures des rues de côté),
    toujours au-delà du trottoir : `bords` ne change pas. Les mots des enseignes sont dans `MOTS`, tous communs.
  - `bouts: "raquette"` : aux deux bouts d'un parcours ouvert, un demi-disque de chaussée bordé d'un trottoir. Sans ce choix,
    c'est un demi-disque de trottoir, et la voiture du premier départ est posée dessus.
  - `climat: "tropical"` : nuit chaude à ciel magenta vers le couchant, jour blanc et eau turquoise.
  - `mer.niveau` (altitude de l'eau, m) et `mer.rive` (`distance` à l'axe et abscisse `fin`) : rivage ramené devant la
    `promenade`, pour que l'océan se voie de la route ; au-delà de `fin`, il rejoint en biais la côte de la donnée. Sur une
    carte à `relief: "plat"`, le bord de l'eau est une grève en pente douce, sans falaise.
- **Plateau de montagne** (`plateau-matheysin`, dessin dans `src/drive/scene/montagne.ts` et `alpage.ts`) :
  - `bati: "montagne"` (`tools/maps/montagne.mjs`) : maisons de pierre ou d'enduit à deux pans raides, débords, cheminées, quelques pignons à redents, granges,
    vitrines là où OpenStreetMap place un commerce, clocher sur un édifice religieux. Les pans que la route ne voit pas ne sont pas écrits ; l'app ne pose alors
    ni corniche lumineuse ni enseigne. `climat: "montagnard"` : prés en parcelles, grèves, lacs en miroir, falaises et neige des crêtes, brume des creux au lever du jour.
  - `abords` : `poteaux` (`pas`, `ecart`), `clotures` (`ecart`, `part`), `bornes` (`pas`), `virages` (`rayon` sous lequel un panneau annonce le virage),
    `soutenements` (`[[de, a], …]`), `rives` (`portee`, `pontons` par lac : roseaux, rochers, pontons, barques). Les pontons vont là où la poursuite les voit (rayon sans versant, toit, glissière ni arbre), et les roselières s'avancent jusque-là. Tout est posé au-delà de l'accotement ; la place roulable ne change pas.
  - Les routes voisines ne gardent que les suites de cinq pas (20 m) qui tiennent à plat sur le terrain dessiné (`epurerVoies`).
  - `fabrication.bouleaux` (part, avec `hetres`), `fabrication.fosses` (m, fossé d'herbe hors des bourgs), `fabrication.allegerLoin: true` (au-delà de 24 m de la route, un
    profil de terrain sur deux, puis sur quatre : 1,2 Mo de moins).
  - `semis` et `mobilier.objets` : `botte`, `roche`, `lavoir`.
- **Départs** : `debut`, `avantFin` (mètres avant la fin), `pres` (plan d'eau nommé), `etape` (rang
  d'une étape de l'itinéraire) ou `rue` (première entrée dans la rue), plus `decalage` en mètres.
  `arrivee`, en mètres depuis ce départ, lui donne sa propre ligne d'arrivée : une course courte sur la
  même carte, sans décor de plus (sur une boucle, elle peut passer la ligne qui boucle, un tour au plus).
  Sans elle, la course va au bout de la route, ou boucle. `"drift": true` : proposé en premier en mode Drift. Choisir l'endroit d'après le profil et les
  virages de `route.json`, avec la place de ralentir après la ligne (100 m au moins sur une route
  ouverte), puis relancer `npm run courses:temps` et `npm run courses:drift`.

- `npm run maps:fetch -- <id>` (`tools/maps/fetch.mjs`) : interroge le fournisseur déclaré
  (`tools/maps/fournisseurs/<nom>.mjs` : `ign`, WFS de la BD TOPO, Géoplateforme, sans clé, Licence
  Ouverte 2.0 ; `osm`, OpenStreetMap par l'API Overpass, avec un second service public après deux échecs
  du premier) et la source de relief, une requête à la fois, 300 ms entre deux (4 s vers Overpass) ; garde chaque réponse brute dans `assets-src/maps/<id>/brut/` (ignoré par git,
  jamais redemandée ; altitudes aussi mémorisées point par point) et écrit `donnees.json`
  (versionné, 3 Mo au plus) dans le repère de la carte.
- `npm run maps:build` (`tools/maps/build.mjs`, branché sur predev, prebuild et check) : hors ligne
  et déterministe, écrit `public/assets/maps/<id>/route.json`, `chunks/NNN.glb` et `lointain.glb`
  et, pour une ville à quais ou à repères, `permanent.glb` et `permanent/`
  (ignorés par git). Le manifeste `public/assets/maps/<id>/map.json` est écrit à la main.
- `npm run maps:check` (`tools/maps/check.mjs`) : contrat (`src/data/mapTypes.ts`), maillages
  `fusion_<rôle>`, budgets du § 8 (25 000 triangles par tronçon, 150 000 pour cinq tronçons
  consécutifs, 12 Mo par carte, `donnees.json` de 3 Mo au plus) et crédits.
- `node tools/maps/plan.mjs <id>` : plan vu de dessus et profil en long dans `captures/cartes/<id>/`.
- `node tools/captures/carte.mjs <id>` : vues de la page `src/dev/carte/` en 390 × 844 (points de
  vue de `carte.json`, ou `--vues nom=vue:s:regard[:hauteur],…` ; `--fenetre 1,2` ne charge que
  les tronçons que la sortie charge ; `--taille LxH`).
