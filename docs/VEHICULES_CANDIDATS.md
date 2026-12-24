# Modèles à essayer pour le garage

**25 décembre 2026 : le buggy et le 4x4 sont retenus par le commanditaire.** Fichiers téléchargés, CC0 1.0 confirmée par la licence du site et par le `LICENSE.txt` de chaque modèle (géométrie fabriquée par des scripts, sans marque), importés par `tools/vehicles/origine.mjs`.

Repérage du 19 décembre 2026 à partir des fiches des éditeurs. Aucun fichier de modèle téléchargé, aucune modification du catalogue ni des crédits du jeu. Les tailles, licences et nombres de triangles sont ceux annoncés sur les fiches. Le découpage réel des modèles, l’absence de logos et leur comportement dans le moteur restent à contrôler sur les fichiers après le choix du modèle.

| Priorité d’essai | Modèle et fiche de l’éditeur | Licence annoncée | Usage envisagé et vérifications |
| --- | --- | --- | --- |
| 1 | [Dune Buggy de Grab3D](https://grab3d.com/models/vehicles/dune-buggy/) | CC0 | 13 945 triangles, GLB de 1,1 Mo, textures 2K. L’habitacle ouvert et le moteur arrière permettront de contrôler les mains du pilote, les points d’ancrage des sièges et le départ des flammes. Vérifier la séparation des roues et des ailes. |
| 2 | [Off-Road 4x4 de Grab3D](https://grab3d.com/models/vehicles/off-road-4x4/) | CC0 | 19 882 triangles, GLB de 1,2 Mo. Le hayon et sa roue de secours forment une pièce mobile. Hauteur annoncée de 2,53 m. Tester la visibilité du point de corde en poursuite et le passage dans les tunnels. |
| 3 | [Camion caisse de 7 m d’Innerscene](https://www.innerscene.com/tools/library/3d-parts/box-truck-7-m-with-roll-up-door-8cb17529) | CC0 | GLB de 1,8 Mo. La cabine et la caisse peuvent servir de zones de peinture si le maillage le permet. Revoir la grille de départ, le porte-à-faux et les dépassements avant un duel. |
| 4 | [Low Poly Hot Rod de Mint](https://mint.gg/free-3d-models/low-poly-hot-rod) | CC0 indiquée sur la fiche indexée | 18 662 triangles annoncés. **Écarté en l’état** (fiche relue le 23 décembre) : CC0 confirmée, mais un seul maillage et une seule matière, statique, généré par IA. Ni zones de peinture ni roues séparées. |
| Référence de gabarit | [Monospace générique d’Innerscene](https://www.innerscene.com/tools/library/3d-parts/generic-minivan-mpv-ef315aef) | CC0 | GLB de 4,6 Mo. Silhouette moderne, à écarter pour un remplacement direct du combi rétro. |
| Référence pour le trafic | [Cars Pack de Quaternius](https://quaternius.com/packs/cars.html) | CC0 | Huit voitures en FBX, OBJ et Blender. Vérifier d’abord la silhouette à 30 et 80 m. |

## Première intégration proposée

Commencer par le buggy, qui apporte un type de véhicule inédit. Les modèles stylisés ont peu de triangles, mais sur mobile la taille des textures décodées et le nombre de matériaux comptent aussi. Comparer les versions 1K et 2K sur le même trajet avant d’en conserver une. Garder la Cox et le van actuels tant qu’un modèle de meilleure qualité n’a pas été vérifié en gros plan.

1. Conserver la fiche, l’auteur, la licence et sa date dans la provenance du fichier sélectionné. Exclure les marques et les pièces sous licence différente.
2. Contrôler l’échelle réelle, les quatre pivots de roue, les ancrages de personnalisation, le conducteur et les optiques. Vérifier aussi la vue intérieure, la silhouette du véhicule opposé et les ombres sur les jantes.
3. Mesurer le poids en mémoire, les appels de dessin et la cadence sur téléphone en économie et en standard. Refaire le trajet avec deux véhicules de nuit sous la pluie.
4. Recalculer les références de temps et de drift, vérifier la carrière et ajouter les vues du garage et de la course au comparatif.
