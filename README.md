# Chargement panneaux PVC

Deux petits outils pour préparer les camions de panneaux PVC.

- **Chargement** : saisir les commandes (en unités ou en m²), les répartir sur les palettes et voir le camion en 3D.
- **Panneaux vers m²** : convertir un nombre de panneaux en surface à saisir dans le logiciel (3 décimales).

## Utilisation

Ouvrir `index.html` dans un navigateur. Aucune installation, aucune connexion nécessaire.
Les saisies restent dans le navigateur de l'utilisateur, rien n'est envoyé.

## Règles de chargement

- 9 palettes fer à l'avant (6 m x 0,80 m x 0,75 m, 3 en largeur, 3 en hauteur), toujours présentes.
- 4 palettes de panneaux au maximum à l'arrière : 2 en largeur, 2 en hauteur.
- 1120 mm de panneaux au maximum par palette, plus 150 mm de palette bois.
- Une commande reste toujours entière sur une seule palette.
- Les panneaux sont empilés un par un : hauteur = nombre x épaisseur.
- En m², une surface qui ne tombe pas juste est arrondie au panneau supérieur, avec un avertissement.

La répartition automatique charge le plus de commandes possible, puis utilise le moins de palettes possible.
Une commande peut aussi être imposée sur une palette.

L'ordre de livraison n'est pas géré : il reste du ressort du service logistique.

L'onglet **Réglages** permet de changer les dimensions du camion et des palettes. Ces changements restent sur l'ordinateur où ils sont faits.
Les valeurs d'origine, pour tout le monde, ainsi que les épaisseurs, sont dans `js/config.js`.
Les tests des calculs se lancent en ouvrant `tests/index.html`.
