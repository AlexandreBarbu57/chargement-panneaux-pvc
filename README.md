# Chargement panneaux PVC

Trois petits outils pour préparer les camions de panneaux PVC.

- **Hauteur totale** : additionner des hauteurs de panneaux (épaisseur x nombre, ligne par ligne). Le bouton « + palette » ajoute une palette bois de 150 mm sous une ligne, et le total indique le nombre de palettes et leur hauteur. Une alerte s'affiche au-delà du maximum du camion choisi dans l'onglet Chargement (4480 mm de panneaux pour un semi 9 fers), sans bloquer la saisie.
- **Panneaux ⇄ m²** : convertir un nombre de panneaux en surface à saisir dans le logiciel (3 décimales), ou une surface en nombre de panneaux. La surface d'un panneau est arrondie à 2 décimales au centième supérieur (6,2525 m² donne 6,26 m²), puis multipliée par le nombre de panneaux.
- **Chargement** : choisir le camion, saisir les commandes (en unités ou en m²), les répartir sur les palettes et voir le camion en 3D. On peut aussi déplacer une palette ou une commande à la main, en la glissant dans la vue 3D.

## Utilisation

Ouvrir `index.html` dans un navigateur. Aucune installation, aucune connexion nécessaire.
Les saisies restent dans le navigateur de l'utilisateur, rien n'est envoyé.

## Camions

| Camion | Dimensions de chargement | Palettes fer (6 m x 0,80 m x 0,75 m, 3 en largeur) | Palettes de panneaux |
|---|---|---|---|
| Semi, 9 fers | 13,40 x 2,45 x 2,70 m | 9 à l'avant | 2 piles côte à côte à l'arrière, en long |
| Semi, 18 fers | 13,40 x 2,45 x 2,70 m | 9 à l'avant, 9 à l'arrière | en travers, entre les fers (1,40 m) |
| Semi, 9 + 3 fers | 13,40 x 2,45 x 2,70 m | 9 à l'avant, 3 à l'arrière | en travers entre les fers, et 2 piles posées sur les 3 fers arrière, jusqu'à 2,70 m du plancher |
| Porteur, 9 fers | 7,82 x 2,45 x 2,70 m | 9 à l'avant | en travers, derrière les fers (1,82 m) |

## Règles de chargement

- Piles en long : 2 piles côte à côte (gauche et droite), une seule en profondeur.
- Piles en travers : la palette est tournée, les panneaux doivent faire au plus 2450 mm de long (la longueur se saisit sur chaque ligne). Autant de piles que la longueur libre le permet (1,82 m : 2 piles de 900, ou une seule plus large).
- Le nombre de palettes par pile est libre : seule compte la hauteur totale, 2540 mm au maximum au plancher, palettes bois comprises, 2700 mm depuis le plancher sur les fers.
- Chaque ligne a une largeur de panneau : 900, 1150 ou 1300 mm. La palette bois prend la largeur du panneau le plus large.
- Deux piles côte à côte doivent tenir dans la largeur du camion (2450 mm) : deux piles de 1300 ne passent pas, une pile de 1300 et une de 1150 ou 900 passent.
- Dans une pile, les palettes les plus larges sont en bas.
- 1120 mm de panneaux au maximum par palette, plus 150 mm de palette bois.
- Une commande reste entière sur une palette si elle y tient. Au-delà de 1120 mm, elle est scindée par panneaux entiers sur plusieurs palettes, et chargée en totalité ou pas du tout.
- Les panneaux sont empilés un par un : hauteur = nombre x épaisseur.
- En m², une surface qui ne tombe pas juste est arrondie au panneau supérieur, avec un avertissement. La surface d'un panneau est arrondie à 2 décimales au supérieur, comme dans l'onglet Panneaux ⇄ m².

Les commandes sont chargées dans l'ordre de saisie. Si une commande ne tient pas, elle est refusée avec une alerte : elle ne fait jamais sortir une commande saisie avant elle.
Les palettes peuvent en revanche être réorganisées pour lui faire de la place, en utilisant le moins de palettes possible.
Deux indications donnent la hauteur totale des panneaux et celle des panneaux avec les palettes bois.
Une commande peut aussi être imposée sur un emplacement : avec la liste « Emplacement » de la commande, ou en la glissant dans la vue 3D (glisser la palette bois déplace toutes ses commandes). Si elle n'y tient pas, le déplacement est refusé avec un message. « Tout replacer automatiquement » annule ces choix.

L'ordre de livraison n'est pas géré : il reste du ressort du service logistique.

L'onglet **Réglages** permet de changer les dimensions des camions et des palettes. Ces changements restent sur l'ordinateur où ils sont faits.
Les valeurs d'origine, pour tout le monde, ainsi que les épaisseurs et les chargements possibles, sont dans `js/config.js`.
Les tests des calculs se lancent en ouvrant `tests/index.html`.
