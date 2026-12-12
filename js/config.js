/* Valeurs d'origine (en mm). L'onglet Réglages peut les remplacer sur chaque ordinateur. */
(function (root) {
  const CONFIG = {
    // Épaisseurs proposées dans la liste (« Autre » est ajouté automatiquement)
    epaisseurs: [2, 4, 6, 10, 15, 19, 20, 24, 28, 32],

    // Largeurs de panneaux proposées ; la palette bois prend la largeur du panneau le plus large
    largeursPanneaux: [900, 1150, 1300],
    largeurDefaut: 1150,

    // Règles de chargement des palettes de panneaux
    hauteurMaxPanneaux: 1120, // hauteur de panneaux par palette, hors bois
    hauteurPaletteBois: 150,
    hauteurMaxChargement: 2540, // hauteur totale d'une pile posée au plancher, palettes bois comprises
    // Piles en long : 2 côte à côte (gauche, droite), 1 seule en profondeur, dans la largeur du camion
    // (1300 + 1300 ne passe pas, 1300 + 1150 passe). Nombre de palettes libre.
    // Piles en travers (entre les fers) : panneaux plus courts que la largeur du camion,
    // autant de piles que la place le permet dans la longueur libre.
    // Piles posées sur les fers arrière : jusqu'à la hauteur intérieure du camion.

    // Dimensions de chargement intérieures
    camions: {
      semi: { nom: "Semi", longueur: 13400, largeur: 2450, hauteur: 2700 },
      porteur: { nom: "Porteur", longueur: 7820, largeur: 2450, hauteur: 2700 }
    },
    fer: { longueur: 6000, largeur: 800, hauteur: 750, enLargeur: 3 },
    paletteBois: { longueur: 3000 },

    // Chargements possibles : niveaux de 3 palettes fer à l'avant et à l'arrière
    chargements: {
      "semi-9": { camion: "semi", nom: "Semi, 9 fers", fersAvant: 3, fersArriere: 0 },
      "semi-18": { camion: "semi", nom: "Semi, 18 fers (9 avant, 9 arrière)", fersAvant: 3, fersArriere: 3 },
      "semi-12": { camion: "semi", nom: "Semi, 9 fers avant + 3 fers arrière", fersAvant: 3, fersArriere: 1, surFers: true },
      "porteur": { camion: "porteur", nom: "Porteur, 9 fers", fersAvant: 3, fersArriere: 0 }
    },
    chargementDefaut: "semi-9",

    // Décimales des m² à saisir dans le logiciel, et de la surface d'un panneau
    // (arrondie au supérieur avant d'être multipliée par le nombre de panneaux)
    decimalesM2: 3,
    decimalesSurface: 2,

    // Écart toléré (en panneaux) quand une surface en m² est arrondie dans le logiciel
    toleranceM2: 0.05
  };
  if (typeof module === "object" && module.exports) module.exports = CONFIG;
  else root.CONFIG = CONFIG;
})(typeof self !== "undefined" ? self : this);
