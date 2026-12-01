# Chargement panneaux PVC

Trois petits outils pour préparer les camions de panneaux PVC.

- **Hauteur totale** : additionner des hauteurs de panneaux (épaisseur x nombre, ligne par ligne), avec une alerte au-delà de 4480 mm, sans bloquer la saisie.
- **Panneaux vers m²** : convertir un nombre de panneaux en surface à saisir dans le logiciel (3 décimales).
- **Chargement** : saisir les commandes (en unités ou en m²), les répartir sur les palettes et voir le camion en 3D.

## Utilisation

Ouvrir `index.html` dans un navigateur. Aucune installation, aucune connexion nécessaire.
Les saisies restent dans le navigateur de l'utilisateur, rien n'est envoyé.

## Règles de chargement

- 9 palettes fer à l'avant (6 m x 0,80 m x 0,75 m, 3 en largeur, 3 en hauteur), toujours présentes.
- Les palettes de panneaux forment 2 piles à l'arrière : gauche et droite, une seule en profondeur.
- Le nombre de palettes par pile est libre : seule compte la hauteur totale, 2540 mm au maximum, palettes bois comprises.
- Chaque ligne a une largeur de panneau : 900, 1150 ou 1300 mm. La palette bois prend la largeur du panneau le plus large.
- Les deux piles doivent tenir côte à côte dans la remorque (2480 mm par défaut) : deux piles de 1300 ne passent pas, une pile de 1300 et une de 1150 ou 900 passent.
- Dans une pile, les palettes les plus larges sont en bas.
- 1120 mm de panneaux au maximum par palette, plus 150 mm de palette bois.
- Une commande reste entière sur une palette si elle y tient. Au-delà de 1120 mm, elle est scindée par panneaux entiers sur plusieurs palettes, et chargée en totalité ou pas du tout.
- Les panneaux sont empilés un par un : hauteur = nombre x épaisseur.
- En m², une surface qui ne tombe pas juste est arrondie au panneau supérieur, avec un avertissement.

Les commandes sont chargées dans l'ordre de saisie. Si une commande ne tient pas, elle est refusée avec une alerte : elle ne fait jamais sortir une commande saisie avant elle.
Les palettes peuvent en revanche être réorganisées pour lui faire de la place, en utilisant le moins de palettes possible.
Deux indications donnent la hauteur totale des panneaux et celle des panneaux avec les palettes bois.
Une commande peut aussi être imposée à gauche ou à droite.

L'ordre de livraison n'est pas géré : il reste du ressort du service logistique.

L'onglet **Réglages** permet de changer les dimensions du camion et des palettes. Ces changements restent sur l'ordinateur où ils sont faits.
Les valeurs d'origine, pour tout le monde, ainsi que les épaisseurs, sont dans `js/config.js`.
Les tests des calculs se lancent en ouvrant `tests/index.html`.
