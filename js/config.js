/* Valeurs d'origine (en mm). L'onglet Réglages peut les remplacer sur chaque ordinateur. */
(function (root) {
  const CONFIG = {
    // Épaisseurs proposées dans la liste (« Autre » est ajouté automatiquement)
    epaisseurs: [2, 4, 6, 10, 15, 19, 20, 24, 28, 32],

    // Règles de chargement des palettes de panneaux
    hauteurMaxPanneaux: 1120, // hauteur de panneaux par palette, hors bois
    hauteurPaletteBois: 150,
    nombrePalettes: 4, // 2 en largeur x 2 en hauteur

    // Dimensions pour le dessin 3D et les contrôles de l'onglet Réglages
    remorque: { longueur: 13600, largeur: 2480, hauteur: 2700 },
    fer: { longueur: 6000, largeur: 800, hauteur: 750, enLargeur: 3, enHauteur: 3 },
    paletteBois: { longueur: 3000, largeur: 1200 },

    // Décimales des m² à saisir dans le logiciel
    decimalesM2: 3,

    // Écart toléré (en panneaux) quand une surface en m² est arrondie dans le logiciel
    toleranceM2: 0.05
  };
  if (typeof module === "object" && module.exports) module.exports = CONFIG;
  else root.CONFIG = CONFIG;
})(typeof self !== "undefined" ? self : this);
