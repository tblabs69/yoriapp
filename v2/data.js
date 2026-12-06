// Catalogue des visuels du prototype.
// Chances de l'enveloppe quotidienne : affichées telles quelles dans l'app.
window.YORI_DATA = {
  chances: { commun: 75, rare: 20, legendaire: 5 },
  cartesParEnveloppe: 3,
  petalesParDoublon: { commun: 5, rare: 15, legendaire: 40 },
  coutEchange: { commun: 25, rare: 80, legendaire: 250 },

  collections: [
    { id: 'japan', nom: 'Japan lofi', sousTitre: 'Tokyo, un soir de pluie' },
    { id: 'emotions', nom: 'Émotions', sousTitre: 'Quand une image dit tout' },
  ],

  stickers: [
    { id: 'sakura', nom: 'Sakura', collection: 'japan', rarete: 'commun' },
    { id: 'onigiri', nom: 'Onigiri', collection: 'japan', rarete: 'commun' },
    { id: 'parapluie', nom: 'Parapluie', collection: 'japan', rarete: 'commun' },
    { id: 'brique_de_lait', nom: 'Brique de lait', collection: 'japan', rarete: 'commun' },
    { id: 'lanterne_de_rue', nom: 'Lanterne', collection: 'japan', rarete: 'commun' },
    { id: 'bureau', nom: 'Bureau du soir', collection: 'japan', rarete: 'rare' },
    { id: 'food', nom: 'Ramen & co', collection: 'japan', rarete: 'rare' },
    { id: 'cozy_bedroom', nom: 'Chambre cosy', collection: 'japan', rarete: 'legendaire' },
    { id: 'porte_torii', nom: 'Porte torii', collection: 'japan', rarete: 'legendaire' },
    { id: 'rue_de_tokyo', nom: 'Ruelle de Tokyo', collection: 'japan', rarete: 'legendaire' },

    { id: 'joie', nom: 'Soleil', collection: 'emotions', rarete: 'commun' },
    { id: 'amour', nom: 'Lettre', collection: 'emotions', rarete: 'commun' },
    { id: 'creativite', nom: 'Idée', collection: 'emotions', rarete: 'commun' },
    { id: 'energie', nom: 'Petite flamme', collection: 'emotions', rarete: 'commun' },
    { id: 'fatigue', nom: 'Batterie à plat', collection: 'emotions', rarete: 'commun' },
    { id: 'sommeil', nom: 'Lune', collection: 'emotions', rarete: 'commun' },
    { id: 'tristesse', nom: 'Petite pluie', collection: 'emotions', rarete: 'commun' },
    { id: 'doute', nom: 'Point d’interrogation', collection: 'emotions', rarete: 'commun' },
    { id: 'douleur', nom: 'Pansement', collection: 'emotions', rarete: 'commun' },
    { id: 'anxiete', nom: 'Tempête dans une tasse', collection: 'emotions', rarete: 'rare' },
    { id: 'protection', nom: 'Cœur sous cloche', collection: 'emotions', rarete: 'rare' },
    { id: 'resilience', nom: 'Fleur du béton', collection: 'emotions', rarete: 'rare' },
    { id: 'guerison', nom: 'Cœur doré', collection: 'emotions', rarete: 'legendaire' },
    { id: 'imagination', nom: 'Livre-galaxie', collection: 'emotions', rarete: 'legendaire' },
    { id: 'liberation', nom: 'Cage ouverte', collection: 'emotions', rarete: 'legendaire' },
  ],

  // sombre : le texte de la page passe en clair
  fonds: [
    { id: 'coton', nom: 'Coton', rarete: 'commun' },
    { id: 'ligne', nom: 'Cahier', rarete: 'commun' },
    { id: 'grid', nom: 'Pointillés', rarete: 'commun' },
    { id: 'matcha', nom: 'Matcha', rarete: 'commun' },
    { id: 'papierfroisse', nom: 'Kraft froissé', rarete: 'commun' },
    { id: 'rainyday', nom: 'Jour de pluie', rarete: 'commun' },
    { id: 'charbon', nom: 'Ardoise', rarete: 'commun', sombre: true },
    { id: 'goldenhour', nom: 'Golden hour', rarete: 'rare' },
    { id: 'tachesdencre', nom: 'Taches d’encre', rarete: 'rare' },
    { id: 'candy', nom: 'Barbe à papa', rarete: 'rare' },
    { id: 'matchalatte', nom: 'Matcha latte', rarete: 'rare' },
    { id: 'midnight', nom: 'Minuit', rarete: 'rare', sombre: true },
    { id: 'gold', nom: 'Feuille d’or', rarete: 'legendaire', sombre: true },
    { id: 'speckle', nom: 'Paillettes', rarete: 'legendaire' },
    { id: 'storm', nom: 'Orage', rarete: 'legendaire', sombre: true },
    { id: 'water', nom: 'Nacre', rarete: 'legendaire' },
  ],

  // Humeur : des mots du quotidien, sans genre, sans vocabulaire de santé.
  humeurs: [
    { id: 'super', nom: 'Au top', couleur: '#F2C46B' },
    { id: 'tranquille', nom: 'Tranquille', couleur: '#9DBF9E' },
    { id: 'bof', nom: 'Entre deux', couleur: '#C9BBA8' },
    { id: 'a_plat', nom: 'Besoin de repos', couleur: '#A9A6C9' },
    { id: 'cafard', nom: 'Un peu gris', couleur: '#7E93AE' },
    { id: 'pression', nom: 'Beaucoup à gérer', couleur: '#E08E7A' },
  ],

  // Écriture de la page
  polices: [
    { id: 'caveat', nom: 'Stylo', famille: "'Caveat', cursive", taille: 1 },
    { id: 'patrick', nom: 'Feutre', famille: "'Patrick Hand', cursive", taille: .86 },
    { id: 'shadows', nom: 'Crayon', famille: "'Shadows Into Light Two', cursive", taille: .84 },
    { id: 'nunito', nom: 'Clavier', famille: "'Nunito', sans-serif", taille: .74 },
  ],
  encres: [
    { id: 'noir', couleur: '#2F2721' },
    { id: 'bleu', couleur: '#2D4F8C' },
    { id: 'terracotta', couleur: '#B5573A' },
    { id: 'vert', couleur: '#4E6B4A' },
    { id: 'violet', couleur: '#6A4F8F' },
    { id: 'blanc', couleur: '#FBF6EE' },
  ],

  // Masking tape : de base, pour tout le monde
  washis: [
    { id: 'rayures', nom: 'Rayures rose' },
    { id: 'pois', nom: 'Pois' },
    { id: 'carreaux', nom: 'Vichy' },
    { id: 'kraft', nom: 'Kraft' },
    { id: 'menthe', nom: 'Menthe' },
    { id: 'nuit', nom: 'Étoiles' },
  ],

  // Offre Yori+ : contenu connu avant de payer, jamais de tirage.
  packs: [
    { id: 'pack_japan', collection: 'japan', nom: 'Japan lofi complet', desc: 'Les 10 stickers de la collection, légendaires compris.' },
    { id: 'pack_emotions', collection: 'emotions', nom: 'Émotions complet', desc: 'Les 15 stickers de la collection, légendaires compris.' },
  ],

  amorces: [
    'Ce qui m’a fait sourire aujourd’hui :',
    'Ma petite victoire du jour :',
    'Un moment que je veux garder :',
    'En ce moment, j’écoute en boucle',
    'Ce que j’ai hâte de faire demain :',
    'Aujourd’hui, j’ai appris',
    'Merci à… pour…',
    'Le meilleur moment de ma journée :',
  ],
};
