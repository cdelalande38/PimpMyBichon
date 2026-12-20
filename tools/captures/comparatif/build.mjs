// Album cumulatif autonome. Une paire avant-X.png / apres-X.png suffit à ajouter un écran.
// Suffixe facultatif par appareil, par exemple avant-lieux-portrait.png.
import { readFileSync, readdirSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

// En complément de l’archive PNG et des films, une démo WebP autonome
// limitée au dernier lot pour les téléphones. Les originaux restent intacts.
const leger = process.argv.includes('--leger');
const nouveautes = new Set([
  'chargement-garage', 'chargement-plateau', 'chargement-port', 'chargement-circuit', 'chargement-miami',
  'moteur-pieces', 'moteur-boost', 'pouce', 'retour-manette', 'prepa-choix', 'prepa-banc', 'prepa-tuto', 'prepa-parc', 'radio-integree',
  'embouts', 'embouts-van', 'poussee', 'fourche', 'saison', 'finale', 'reseau', 'miroir', 'miroir-roues', 'miroir-van', 'tunnel-grille', 'tunnel-virage', 'tunnel-alerte', 'tunnel-drift', 'sonde-port', 'sonde-ville',
  'approche', 'parapet', 'arches', 'balises', 'passerelle', 'cretes', 'alpages',
  'bassin', 'digue', 'jantes', 'chromes', 'glisse', 'contrat', 'epingle', 'lacs', 'palmares',
]);

const dossier = resolve('captures/decembre');
const noms = readdirSync(dossier);
/** @type {Map<string, [string, string]>} */
const sujets = new Map([
  ['grille', ['Départ de nuit', 'Les feux arrière, les reflets sur la chaussée et les silhouettes des sapins se détachent sous la pluie.']],
  ['palmiers', ['Miami · Coupé candy', 'Regarde le contour des palmes devant la lune, puis la ligne de lumière qui suit les ailes du coupé. Les halos se posent sur les phares.']],
  ['riviera', ['Monaco · Cox métallisée', 'Les vitrines ont gagné de la profondeur. Les bandeaux colorés se reflètent sur la chaussée et la carrosserie turquoise.']],
  ['lacets', ['Plateau · Lacets de nuit', 'Les sapins se détachent sur le versant. Le reflet des lampadaires se brise sur le bitume mouillé à l’entrée du virage.']],
  ['van', ['Monaco · Circuit du port', 'Le soleil éclaire les flancs du van. Observe les ombres sur la chaussée et les façades vitrées au fond du virage.']],
  ['bobber', ['Miami · Bobber', 'En plein jour, les palmiers laissent passer la lumière entre leurs feuilles. Les reflets sur la moto suivent la courbe du réservoir.']],
  ['sportive', ['Plateau · Sportive', 'Le soleil découpe les reliefs du plateau. Les reflets dessinent les arêtes du carénage de la moto.']],
  ['embouts', ['Concept · Doubles sorties', 'Le bord des embouts ovales reflète les façades. Dans Mécanique → Échappement, essaie aussi les finitions noire et bleue.']],
  ['embouts-van', ['Van · Sous le pare-chocs', 'Deux conduits ronds rejoignent le soubassement. Compare le bord roulé et le fond sombre de chaque sortie.']],
  ['poussee', ['Miami · Poussée de nuit', 'Le banc fige les jets du NOS à la même puissance et au même instant pour vérifier leur alignement avec les embouts.']],
  ['fourche', ['Bobber · Roue braquée', 'Regarde le bas du pneu avant. Les deux anneaux turquoise pivotent autour du moyeu avec la fourche. Même angle de guidon dans les deux vues.']],
  ['saison', ['Carrière · Saison 1', 'Le bilan rassemble les meilleures médailles de chaque épreuve. Le bouton rouge lance la saison suivante. Résultats de démonstration.']],
  ['finale', ['Carrière · Dernière finale', 'Les douze médailles de la saison 2 apparaissent avant les récompenses. Les chronos et les gains proviennent d’une sauvegarde de démonstration.']],
  ['miroir', ['Monaco · Chaussée mouillée', 'À la poursuite du coupé, le reflet passe de 77 à 41 appels de dessin. Les feux, la carrosserie et les enseignes continuent de se refléter. Les deux prises figent la pluie pour comparer la route.']],
  ['miroir-roues', ['Monaco · Détail des roues', 'La caméra tourne autour du coupé. Regarde les branches de la jante et le disque de frein. Le gros plan conserve toutes les pièces du reflet.']],
  ['miroir-van', ['Monaco · Chromes du van', 'Sous la pluie de jour, le reflet de la jante chromée reste visible au pied de la roue. Les vues rapprochées conservent le modèle complet.']],
  ['reseau', ['Garage · Modèle indisponible', 'Le van ne se charge pas. Avec le texte en très grand, le message et le bouton Réessayer laissent la radio et l’état du cache accessibles.']],
  ['tunnel-grille', ['Monaco · Départ du tunnel', 'Avant, la trajectoire de course plaçait le coupé à 3,29 m du centre. La grille de campagne le place désormais au centre de la voie.']],
  ['pouce', ['Manette · Un seul pouce à droite', 'Depuis Gaz, glisse à gauche pour freiner, en diagonale pour drifter ou vers le haut pour déclencher le NOS. Reviens sur Gaz sans lever le pouce.']],
  ['chargement-garage', ['Chargement · Garage', 'Le titre passe à gauche en paysage. Le cadrage laisse voir le véhicule et les lumières de l’atelier.']],
  ['chargement-plateau', ['Chargement · Plateau matheysin', 'La sportive passe devant les lacs en plein jour. On retrouve les glissières et le relief de la route actuelle.']],
  ['chargement-port', ['Chargement · Monaco en ville', 'La Cox longe le port à l’aurore, devant les bateaux et les jardinières du quai.']],
  ['chargement-circuit', ['Chargement · Circuit de Monaco', 'Le Concept entre dans la courbe du tunnel. Les chevrons et les reflets des plafonniers indiquent le tracé.']],
  ['chargement-miami', ['Chargement · Miami Beach', 'Sur le front de mer, les palmiers se découpent sur le ciel de nuit. Les phares se reflètent sur la route mouillée.']],
  ['radio-integree', ['Radio · Écouter sans pack', 'Sur ce navigateur, le stockage des packs est bloqué. Atelier FM propose quand même ses quatre morceaux. Touche l’écran pour lancer la musique.']],
  ['moteur-pieces', ['Moteur · Choisir une pièce', 'Sur le V8 éclaté, le bloc peut gagner 4 % de puissance et le carter perdre 5 kg. Les jauges comparent le montage au véhicule de série.']],
  ['moteur-boost', ['Moteur · Booster le collecteur', 'Le V8 a déjà des conduits polis. Avec le gros diamètre, la puissance passe de 490 à 494 ch. Les jauges montrent la différence avant de payer.']],
  ['prepa-choix', ['Garage · Essai avant achat', 'Avant de dépenser 350 $, compare le van de série au Stage 3 sur la même piste sèche. La pièce reste à essayer tant que tu ne confirmes pas.']],
  ['prepa-banc', ['Garage · Chronos et moteurs', 'Le van préparé gagne 5,68 s sur le kilomètre. Pour le son, choisis un moteur puis alterne les deux prises au même instant. Passage à 3,5 s et lever de pied à 5,5 s.']],
  ['prepa-parc', ['Garage · Véhicules préparés', 'Même van au Stage 3. La vignette affiche les chevaux gagnés et la limite hors NOS. La fiche compare le montage aux 102 ch de série.']],
  ['prepa-tuto', ['Garage · Aide sur Xiaomi', 'En portrait, le tutoriel visait une commande audio hors champ et les deux boutons disparaissaient. La fiche montre les chevaux et laisse la suite à portée du pouce.']],
  ['retour-manette', ['Manette · Retour au garage', 'Xiaomi tenu droit après la course. Avant, la fiche restait bloquée de côté. Maintenant le jeu libère la rotation et rend le plein écran au navigateur. Les marges masquent les barres de Chrome.']],
  ['tunnel-virage', ['Monaco · Premier virage sur Xiaomi', 'Même coupé, même point de la piste, sous la pluie. Plein gaz sans braquer, le départ assisté dose la poussée dans le virage puis relance à la sortie. La mission reste en jeu.']],
  ['tunnel-alerte', ['Campagne · Bord touché', 'Après un contact à Monaco, le motif apparaît pendant la course. Retenter relance les feux et remet les compteurs à zéro.']],
  ['tunnel-drift', ['Conduite · Virage ou drift', 'Même braquage, avec DRIFT à droite. Écoute le V8 sur banc, en courbe à 2 s, en virage serré à 5 s, en drift à 7 s puis au freinage à 11 s.']],
  ['sonde-port', ['Monaco · Reflets en poursuite', 'Le port garde ses reflets. Selon le chargement, le pic atteignait 255 ou 296 appels de dessin. Les deux nouveaux passages culminent à 226.']],
  ['sonde-ville', ['Monaco · Lumières sur la caisse', 'Le reflet des façades garde les six faces de la sonde. Son filtrage se fait pendant le rendu du ciel, quand la chaussée ne recalcule pas son miroir.']],
  ['approche', ['Plateau · Entrée du pont', 'Suis le bord droit depuis le trottoir. Le muret commence avant le vide et suit la courbe. Même trajectoire à 230 m, en poursuite.']],
  ['parapet', ['Plateau · Pierre au soleil levant', 'Le soleil rasant souligne le couronnement du mur et le chanfrein au-dessus des joints de pierre.']],
  ['arches', ['Plateau · Traversée du pont', 'Au-delà du van, regarde le relief des versants et le raccord du pont à la pente.']],
  ['balises', ['Plateau · Repères sous la pluie', 'À droite du coupé, les réflecteurs ambrés jalonnent le parapet tous les dix mètres.']],
  ['passerelle', ['Monaco · Pont de la corniche', 'Le même profil de parapet suit le trottoir au-dessus de la mer. Compare le scintillement de l’eau à l’horizon.']],
  ['cretes', ['Plateau · Crêtes de calcaire', 'Derrière la sportive, la pente fait apparaître les barres rocheuses et les masses boisées.']],
  ['alpages', ['Plateau · Lisière', 'Observe les prés derrière les buissons et la courbe du talus au bord du trottoir.']],
  ['bassin', ['Monaco · Les amarres', 'Entre les balustrades, repère la maçonnerie du quai, les pontons et les défenses blanches contre les coques.']],
  ['digue', ['Monaco · Soleil sur le bassin', 'Compare les reflets des voiliers et les rides à la surface de l’eau au lever du jour.']],
  ['jantes', ['Monaco · Passage à l’ombre', 'La jante et le flanc du pneu arrière passent dans la même ombre que le panneau de carrosserie.']],
  ['chromes', ['Monaco · Métal et gomme', 'Observe la lumière sur les roues de la Cox au sortir de l’ombre des bâtiments.']],
  ['glisse', ['Drift · Les premiers gestes', 'Sur téléphone, la consigne de freinage et le score laissent la carte du parcours dégagée.']],
  ['contrat', ['Carrière · Sans NOS', 'Dans une course sans NOS, seule la commande autorisée reste à portée du pouce. Essaie les deux orientations.']],
  ['epingle', ['Drift · Épingle du Casino', 'Monaco Ville propose de partir juste avant les lacets. Le record affiché est une donnée de démonstration.']],
  ['lacs', ['Drift · Lacets des lacs', 'Le plateau propose une mise en route à 6 050 m du début du tracé. Le score de démonstration est propre à ce départ.']],
  ['palmares', ['Drift · Record du départ', 'Bilan de démonstration à Miami. Avec 1 320 points contre 940 au précédent passage, le pilote améliore son record de 380 points.']],
  ['corde', ['Plateau · Direction assistée', 'À 40 km/h au départ, sans toucher au manche, la voiture frottait le bord intérieur du virage. Vidéo compare les contacts à accélération identique.']],
  ['asphalte', ['Plateau · En entrée de virage', 'Regarde la ligne discontinue au-dessus du toit et le grain de la chaussée derrière le coupé. Vidéo rejoue le virage puis le passage de nuit sous la pluie.']],
  ['averse', ['Monaco · Sous l’averse', 'Suis les deux traces plus mates dans la lumière, à droite du passage piéton. Les pointillés se prolongent dans la montée.']],
  ['ruban', ['Plateau · Reflets de nuit', 'Les traces de roulement interrompent le reflet des lampadaires. Suis la ligne centrale vers le virage.']],
  ['chaussees', ['Miami · À l’aube', 'La ligne de rive longe les petits plots au bord du trottoir. Regarde aussi les nuances du bitume derrière la Cox.']],
  ['zebres', ['Monaco · Grain du bitume', 'Observe les stries dans le sens de la marche et la fissure près du coupé, puis la ligne discontinue en haut à droite.']],
  ['ombrage', ['Monaco · À l’ombre des pins', 'Compare la peinture turquoise sous les branches. L’arrière du coupé entre dans l’ombre et le toit reflète encore le ciel. Le bouton Vidéo rejoue le passage de jour puis de nuit.']],
  ['soleil', ['Monaco · La Cox au soleil', 'Le toit et l’aile avant restent éclairés. Regarde la limite de l’ombre depuis la chaussée jusqu’à la porte et à la vitre latérale.']],
  ['passage', ['Monaco · En poursuite', 'À la sortie de l’ombre, regarde le hayon du coupé. En portrait, le même virage est rendu en qualité standard.']],
  ['tubes', ['Monaco · Tubes violets', 'Le reflet violet de l’enseigne traverse la portière et souligne la courbe au-dessus de la roue arrière.']],
  ['enseigne', ['Monaco · Sous la pluie', 'Sur le capot et le flanc du coupé, les reflets des enseignes se mêlent à ceux des lampadaires et aux gouttes de pluie.']],
  ['reflets', ['Monaco · Le van de nuit', 'Le van passe à distance des enseignes. Sur les panneaux et les vitres, la teinte bleue des reflets reste discrète.']],
  ['corniche', ['Monaco · La promenade du port', 'Au lever du soleil, suis les dalles du trottoir à la balustrade. Les bancs et les jardinières projettent une ombre à leurs pieds.']],
  ['jardin', ['Monaco · Jardinières en fleurs', 'Le panneau au premier plan s’efface en orbite. Regarde les lauriers roses et les voiliers derrière le coupé.']],
  ['lanternes', ['Monaco · Les lanternes du quai', 'De nuit, les lanternes éclairent la pierre et se reflètent sur le bitume mouillé.']],
  ['pineraie', ['Monaco · Au bord du circuit', 'Derrière la glissière, regarde les massifs bas et les branches des pins au-dessus des bâtiments.']],
  ['balade', ['Monaco · Sous les pins', 'En conduite, compare la silhouette du pin à droite et les grilles au pied des arbres. La vue portrait utilise le profil Standard.']],
  ['marquises', ['Miami · Marquises de nuit', 'Regarde le turquoise et le rose descendre des enseignes sur les portes en laiton et les dalles, puis se refléter dans la rue.']],
  ['galerie', ['Miami · Hall à l’aurore', 'Les vantaux, les impostes et le métal du portique prennent la lumière du matin.']],
  ['arcades', ['Monaco · Vitrines de nuit', 'Derrière les vitres éclairées, repère les rayonnages et les comptoirs. La couleur des bandeaux se prolonge au pied des immeubles.']],
  ['vitrines', ['Monaco · Vue dégagée', 'En orbite, le lampadaire au premier plan s’efface. Observe la façade et les montants des fenêtres derrière le van.']],
  ['pavage', ['Monaco · Sortie du virage', 'Suis la glissière à droite du coupé sous les phares et les vitrines à gauche. La version portrait utilise le profil Standard.']],
  ['contact-concept', ['Monaco · Contact de nuit', 'Le coupé frôle le bord gauche. Regarde les étincelles, puis lance la vidéo pour comparer les vitesses au fil du virage.']],
  ['contact-van', ['Monaco · Contact de jour', 'Même geste sur le van, du côté droit. Les gerbes suivent le point de contact et s’éteignent après le virage.']],
  ['poursuite', ['Monaco · Caméra en virage', 'À 1 470 m, la caméra de poursuite rencontrait une façade. Compare la hauteur du regard et la portion de route visible derrière le coupé.']],
  ['quai', ['Monaco · Les quais', 'Entre les bâtiments bas à gauche du van, la pelouse rejoint maintenant la rue voisine. Regarde aussi les plis de la glissière.']],
  ['versants', ['Plateau · Les versants', 'Au-dessus des panneaux à chevrons, les deux versants se rejoignent. Le relief et les bois se détachent dans la vallée.']],
  ['promenade', ['Miami · La promenade', 'Sous les palmiers, des massifs bordent la promenade. Au premier plan, repère les joints de la bordure et la grille près du caniveau.']],
  ['avenue', ['Monaco · Les trottoirs', 'Suis la bordure au premier plan puis les abords de la chaussée derrière la Cox rouge.']],
  ['lagune', ['Miami · Premiers rayons', 'Du jour à l’aurore, à cadrage identique. Regarde le disque solaire entre les palmes, le liseré du toit et la plage derrière le coupé.']],
  ['ocean', ['Miami · Sur le front de mer', 'Le même coupé passe de Jour à Aurore. Les postes sur pilotis et les parasols longent le chemin vers la plage.']],
  ['embruns', ['Miami · Sous la pluie', 'Même nuit pluvieuse. Les petits pavillons éclairés donnent de la profondeur à la promenade, à gauche.']],
  ['sillage', ['Miami · Dans le sillage', 'Sous la pluie, les pneus soulèvent un voile d’eau. Les feux rouges éclairent les gouttes près des roues arrière.']],
  ['terrasses', ['Monaco · Les terrasses', 'De jour, repère les stores du premier plan, les dalles en saillie et les garde-corps vitrés des étages.']],
  ['boulevard', ['Monaco · Le boulevard', 'De nuit, les éclairages des façades se prolongent sur la chaussée mouillée. Regarde au-dessus des vitrines.']],
  ['aurore', ['Choisir l’aurore', 'Dans le panneau de départ, ouvre le réglage de la météo. Aurore et Sec donnent la lumière des deux premières vues de Miami.']],
  ['belvedere', ['Monaco · Vue sur le port', 'Derrière la Cox, suis la balustrade du jardin puis les mâts des voiliers sur le bassin. Les deux vues sont prises à l’aurore.']],
  ['perles', ['Monaco · Les gouttes', 'Regarde le toit de la Cox, le verre et les ailes éclairées. Le film d’eau et les gouttes modifient la façon dont les surfaces renvoient la lumière.']],
  ['vernis', ['Miami · Vernis sous la pluie', 'À la même heure et sous la même pluie, compare les reflets sur le capot et le pare-brise du coupé.']],
  ['pilote', ['Miami · Le pilote', 'Regarde la visière, les tatouages des bras et les plis du jean. Les motifs suivent les articulations du pilote.']],
  ['canopee', ['Miami · À l’ombre des palmes', 'Les jeunes palmes se dressent au cœur du bouquet. La lumière passe au travers des pointes.']],
  ['phares', ['Cox · Projecteurs', 'Compare la lentille centrale, le reflet de la parabole et le cercle lumineux. Le jonc chromé suit la nervure du capot.']],
  ['poupe', ['Cox · Capot moteur', 'Regarde le contour des feux, les cinq barrettes rouges, les ouïes du capot et le relief de la plaque fantaisie.']],
  ['joncs', ['Cox · Baguettes', 'La moulure au-dessous des vitres suit le galbe de la caisse. Ses trois parties s’arrêtent aux joints de la porte.']],
  ['atelier-cox', ['Cox · Au garage', 'La même finition de série dans le garage, avec ses jantes et ses pneus montés.']],
  ['calandre', ['Van · Calandre', 'Regarde les anneaux autour des lentilles et le trait lumineux qui suit le bas du phare. Les lames de la calandre passent devant les montants verticaux.']],
  ['hayon', ['Van · Hayon', 'Les barrettes rouges se prolongent sur les ailes. Sous la lunette, repère le bras de l’essuie-glace, la poignée et le cadre satiné de la plaque.']],
  ['fourgon', ['Van · Flanc tôlé', 'Suis le reflet du ciel sur le bord du panneau embouti. La protection de porte se termine au joint de la carrosserie.']],
  ['atelier-van', ['Van · Au garage', 'Le van blanc de série sous les éclairages du garage. Compare le flanc, le raccord du bouclier et le retour des clignotants.']],
  ['spots', ['Garage · Sous les spots', 'Suis les faisceaux au-dessus de l’établi, puis le reflet des roues du coupé dans les joints du carrelage.']],
  ['ambiance-neon', ['Garage · Néon', 'Les spots roses et bleus éclairent les panneaux du fond. À droite, regarde la lumière du bandeau sur le mur.']],
  ['ambiance-atelier', ['Garage · Blanc neutre', 'La lumière blanche révèle le grain des panneaux et les ombres derrière les meubles. Observe le reflet de la Cox au sol.']],
  ['deco', ['Miami · Ocean Drive', 'Regarde les entrées en retrait, les marquises arrondies et les éventails au sommet des portes. Les deux vues conservent le même soleil levant.']],
  ['neons', ['Miami · Néons sous la pluie', 'Suis les tubes des façades et leurs reflets sur la route mouillée, derrière la Cox.']],
  ['bitume', ['Miami · Au volant', 'Même trajectoire en poursuite. Compare le grain de la chaussée, les lignes de rive et les trottoirs au pied des hôtels.']],
  ['dunes', ['Miami · La piste cyclable', 'Côté plage, observe la végétation basse puis la promenade derrière la clôture. Les cyclistes roulent dans les deux sens dans le jeu.']],
  ['palmes', ['Miami · À contre-jour', 'À la même heure, la lumière du soleil traverse les feuilles et souligne les différentes hauteurs des palmes.']],
  ['large', ['Garage en paysage', 'Les lumières de l’atelier se reflètent sur le capot et les ailes. Le sol diffuse davantage les reflets.']],
  ['garage', ['Garage en portrait', 'Le nouveau cadrage rapproche la voiture. Les rampes du plafond se reflètent dans le carrelage.']],
  ['vehicules', ['Les cinq véhicules', 'Les cinq silhouettes se voient ensemble. La fiche du modèle sélectionné indique sa masse et sa transmission.']],
  ['modes', ['Choix du mode', 'Le prochain rendez-vous de carrière se lit sur son décor. Les quatre modes libres ont chacun leur couleur.']],
  ['carriere', ['Carrière · Première course', 'Le décor et le tracé situent le départ. La fiche réunit les conditions, l’objectif et la prime avant de jouer.']],
  ['carriere-moto', ['Carrière · À moto', 'En saison 2, le coupé ne peut pas valider cette épreuve. Choisis une des deux motos sur la fiche pour obtenir le temps à battre.']],
  ['lieux', ['Les trois destinations', 'Le plateau, Monaco et Miami se choisissent sans balayage horizontal. Chaque décor est accompagné de son tracé.']],
  ['circuits', ['Monaco', 'Le trajet en ville et le circuit du port ont chacun une vue du jeu et un plan.']],
  [
    'grille-course',
    ['Départ sur le circuit', 'Le point vert marque le départ choisi. Sur une boucle, la distance et l’objectif or suivent le nombre de tours.'],
  ],
  ['miami', ['Miami · Ocean Drive', 'Depuis Ocean Drive, il reste 4,7 km jusqu’à l’arrivée. Le chrono à battre tient compte du véhicule et de la météo.']],
  ['sprint', ['Miami · Sprint nord', 'En partant près de la 41ᵉ rue, il reste 1,2 km. Le tronçon en gris est écarté et le temps à battre change.']],
  ['portrait', ['En course', 'Le relief et le bord de la chaussée restent visibles au-delà des phares. Les prises en mouvement ne sont pas synchronisées.']],
  ['pause', ['Pause', 'Reprendre, recommencer, régler le jeu ou rentrer au garage. Les prises montrent deux endroits différents du parcours.']],
  ['recul', ['Marche arrière', 'Maintiens le frein à l’arrêt pour reculer. La caméra se relève et le cadran affiche R. Vitesse limitée à 12 km/h.']],
]);
/** @type {Map<string, Array<{avant?:string, apres:string, appareil?:string | undefined}>>} */
const images = new Map();
for (const fichier of noms) {
  const match = /^apres-([a-z0-9-]+?)(?:-(portrait|paysage|pc))?\.png$/.exec(fichier);
  if (!match?.[1]) continue;
  const [, cle, appareil] = match;
  const avant = fichier.replace(/^apres-/, 'avant-');
  if (!noms.includes(avant)) throw Error('Capture de référence manquante pour ' + fichier);
  const vues = images.get(cle) ?? [];
  vues.push({ avant, apres: fichier, appareil });
  images.set(cle, vues);
  if (!sujets.has(cle)) sujets.set(cle, [cle.replaceAll('-', ' '), '']);
}
if (!images.has('recul')) images.set('recul', [{ apres: 'recul.png' }]);
const formats = ['portrait', 'paysage', 'pc'];
/** @param {string} nom */
const lire = (nom) => readFileSync(join(dossier, nom));
/** @param {Buffer} data */
const encoder = async (data) => {
  if (!leger) return 'data:image/png;base64,' + data.toString('base64');
  const webp = await sharp(data).webp({quality: 90, smartSubsample: true}).toBuffer();
  return 'data:image/webp;base64,' + webp.toString('base64');
};
/** @type {Array<{cle:string, titre:string, legende:string, prises:Array<{largeur:number, hauteur:number, appareil:string, avant:string | undefined, apres:string}>}>} */
const album = [];
/** @type {string[]} */
const references = [];
for (const [cle, [titre, legende]] of sujets) {
  if (leger && !nouveautes.has(cle)) continue;
  const vues = images.get(cle);
  if (!vues) throw Error('Écran incomplet ou absent du comparatif : ' + cle);
  const prises = [];
  for (const { avant, apres, appareil } of vues) {
    const b = lire(apres);
    const a = avant && lire(avant);
    const largeur = b.readUInt32BE(16);
    const hauteur = b.readUInt32BE(20);
    if (a && (a.readUInt32BE(16) !== largeur || a.readUInt32BE(20) !== hauteur)) throw Error('Tailles différentes : ' + apres);
    references.push(apres);
    prises.push({ largeur, hauteur, appareil: appareil || (largeur > hauteur ? 'paysage' : 'portrait'), avant: a && await encoder(a), apres: await encoder(b) });
  }
  prises.sort((a, b) => formats.indexOf(a.appareil) - formats.indexOf(b.appareil));
  album.push({ cle, titre, legende, prises });
}
const modele = readFileSync(new URL('modele.html', import.meta.url), 'utf8');
const cible = join(dossier, leger ? 'Nouveautes.html' : 'Comparatif.html');
// Refuser de perdre une vue déjà présentée, même pour les prochains lots.
if (!leger && existsSync(cible)) {
  const index = lire('Comparatif.html')
    .toString('utf8', 0, 16384)
    .match(/<!--prises:(.*?)-->/);
  if (index?.[1]) {
    for (const nom of JSON.parse(index[1])) if (!references.includes(nom)) throw Error('Vue précédente manquante : ' + nom);
  }
}
const police = readFileSync('node_modules/@fontsource/russo-one/files/russo-one-latin-400-normal.woff2');
const licence = readFileSync('node_modules/@fontsource/russo-one/LICENSE', 'utf8');
const sons = ['virages', 'moteur-diesel-turbo', 'moteur-v8', 'moteur-quatre-a-plat', 'moteur-bicylindre-v', 'moteur-quatre-en-ligne-moto']
  .map(nom => ['avant', 'apres'].map(phase => lire(phase + '-' + nom + '.mp3').toString('base64')));
const html = (leger ? modele.replaceAll(/ src="data:video[^"]+"/g, '').replace('<html lang="fr">','<html lang="fr" data-leger>') : modele)
  .replace('/*LICENCE*/', licence)
  .replace('/*SONS*/', () => JSON.stringify(sons))
  .replace('/*FILM*/', () => lire('conduite.mp4').toString('base64'))
  .replace('/*SOURIS*/', () => lire('monaco-souris.mp4').toString('base64'))
  .replace('/*CORDE*/', () => lire('plateau-corde.mp4').toString('base64'))
  .replace('/*ASPHALTE*/', () => lire('plateau-asphalte.mp4').toString('base64'))
  .replace('/*OMBRES*/', () => lire('monaco-ombres.mp4').toString('base64'))
  .replace('/*IMMERSION*/', () => lire('monaco-immersion.mp4').toString('base64'))
  .replace('/*INDEX*/', JSON.stringify(references))
  .replace('/*POLICE*/', police.toString('base64'))
  .replace('/*ALBUM*/', () => JSON.stringify(album).replaceAll('<', '\\u003c'));
writeFileSync(cible + '.tmp', html);
renameSync(cible + '.tmp', cible);
console.log(cible, album.length, 'chapitres,', references.length, 'vues,', (Buffer.byteLength(html) / 1e6).toFixed(1), 'Mo');
