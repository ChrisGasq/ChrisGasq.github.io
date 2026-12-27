/* ==========================================================================
   DATA - contenus du portfolio
   Les palettes « layers » ont été extraites des fichiers originaux du dossier
   Vectoriel (k-means sur les pixels), chaque couleur exportée en calque PNG
   dans assets/img/vectoriel/layers/<slug>-<n>.png (ordre : clair -> foncé,
   comme une sérigraphie).
   pal = [aplat principal, clair, encre, accent] -> utilisé par le fond liquide.
   ========================================================================== */
window.PORTFOLIO = {
  defaultPalette: ['#f20202', '#fee7e7', '#0b0203', '#8f0a0c'],

  sections: {
    hero:      { pal: ['#f20202', '#fee7e7', '#0b0203', '#8f0a0c'] },
    profil:    { pal: ['#f20202', '#fee7e7', '#0b0203', '#8f0a0c'] },
    parcours:  { pal: ['#d8d0cc', '#f6efe9', '#0b0203', '#f20202'], vein: 1.6 },
    projets:   { pal: ['#2a3f9e', '#dfe8ff', '#050816', '#35c6e0'] },
    master:    { pal: ['#c1121f', '#efe1bf', '#070204', '#2f5bff'], vein: 2.2 },
    please:    { pal: ['#14130f', '#e9dd96', '#040404', '#8a7f45'], vein: 1.2 },
    vectoriel: { pal: ['#f20202', '#fee7e7', '#0b0203', '#8f0a0c'] },
    atelier:   { pal: ['#c8501e', '#f3e3c3', '#1a0f0a', '#2f6f7a'] },
    photo:     { pal: ['#6d2bd9', '#f1dcff', '#07030c', '#ff2e88'] },
    presse:    { pal: ['#ece6dc', '#ffffff', '#141414', '#f20202'], vein: 1.4 },
    outils:    { pal: ['#2b2b2b', '#e9e4dc', '#000000', '#f20202'] },
    contact:   { pal: ['#f20202', '#fee7e7', '#0b0203', '#8f0a0c'] }
  },

  /* ------------------------------------------------------------------
     MASTER - jeu de société (dossier plein écran, js/master.js)
     Images : assets/img/master/<slug>.webp (+ -sm.jpg)
     Musiques : assets/audio/master/*.m4a (lecture aléatoire)
     Le détail des règles n'est volontairement pas publié : seuls les dés
     de la version numérique sont montrés.
     ------------------------------------------------------------------ */
  master: {
    tracks: [
      { src: 'assets/audio/master/menu.m4a', title: 'Menu', sub: 'Thème du menu' },
      { src: 'assets/audio/master/pvb.m4a', title: 'PvB', sub: 'Héros contre le boss' },
      { src: 'assets/audio/master/pvp.m4a', title: 'PvP', sub: 'Héros contre héros' }
    ],
    characters: [
      { slug: 'tane', name: 'Tane', classe: 'Tireur', color: '#d0247f',
        pal: ['#c2187a', '#f7d9ea', '#14040c', '#f2c94c'], arme: 'La Flèche d’or' },
      { slug: 'albeorth', name: 'Albéorth', classe: 'Guerrier', color: '#2d62d6',
        pal: ['#1f4fb5', '#dfe9ff', '#050a1c', '#f2d43a'], arme: 'Épée des Dieux' },
      { slug: 'darbur', name: 'Darbur', classe: 'Tank', color: '#c97424',
        pal: ['#b8611c', '#f3e1c8', '#160b04', '#6f8f3c'], arme: 'Le Marteau des Grottes' },
      { slug: 'anna', name: 'Anna', color: '#8a3ae0',
        pal: ['#7a2fd0', '#efe0ff', '#0d0518', '#e0a020'], arme: 'Tous avec moi !' },
      { slug: 'ulgor', name: 'Ulgor', color: '#d4141f', boss: true,
        pal: ['#b3001b', '#f1e3c6', '#050102', '#e8c22a'], arme: 'Balayage' }
    ],
    /* Textes du dossier, rédigés d'après les fiches des personnages du
       jeu puis vérifiés phrase par phrase. */
    copy: {
      pitch: 'Né d’une nuit blanche en juin 2020 : un jeu de plateau où des héros s’unissent contre Ulgor, le Maître Corrompu',
      univers: 'Sur Terre, Ulgor, demi-frère de Lucifer, a sombré dans la folie et veut « supprimer toute vie sur Terre ». Face à lui : un guerrier élu « HEROS » de son royaume, un forgeron dont il a tué le père, une elfe du ciel élue par les dieux et une villageoise au bras mi-mécanique, mi-magique.',
      personnages: {
        albeorth: { titre: 'Guerrier au cœur d’or', lore: 'Élu « HEROS » de son royaume, il a vaincu toutes les menaces trouvées sur son passage. Son but : éradiquer le plus grand mal sur cette terre.' },
        darbur: { titre: 'Le meilleur forgeron de tous les temps', lore: 'C’est lui qui a créé l’épée de légende. Lors d’une expédition, Ulgor a tué son père : Darbur veut se venger.' },
        tane: { titre: 'Elfe du ciel', lore: 'Ses yeux du Phoenix lui permettent de ne jamais rater sa cible. Élue par les dieux, elle ne se souvient, en arrivant sur Terre, que d’une chose : « tuer Ulgor ».' },
        ulgor: { titre: 'Le Maître Corrompu', lore: 'Demi-frère de Lucifer, il s’est moqué de lui pendant sa chute, jusqu’à ce que la folie s’empare de lui. Une idée lui vint alors : « supprimer toute vie sur Terre ».' },
        anna: { titre: 'La nouvelle venue de la version numérique', lore: 'Son village, riche en magie, est souvent attaqué par des monstres : elle y a perdu un bras. Avec l’aide d’un nain forgeron, elle crée un bras mi-mécanique, mi-magique pour prouver qu’il peut se défendre.' }
      },
      regles: {
        principe: 'Des héros s’unissent contre Ulgor ou s’affrontent entre eux',
        modes: [
          { name: 'Tous contre un', text: 'Les héros s’unissent contre Ulgor, le boss.' },
          { name: 'Arène', text: 'Les héros s’affrontent entre eux.' }
        ],
        secret: 'Le détail des règles reste secret pour l’instant.'
      }
    },
    dice: [
      { name: 'Dé classique', faces: ['Attaque', '−5 PV', 'Pioche une carte', 'Attaque', 'Pioche une pièce', 'Arme ou casino'] },
      { name: 'Casino', faces: ['Pioche une pièce', '−10 PV', 'Carte + pièce', 'Pioche une carte', 'Rien', '2000 + carte'] },
      { name: 'Ulgor', boss: true, faces: ['Attaque', '−10 PV à Ulgor', 'Dégâts de zone', 'Vulnérable', 'Retire une carte', 'Saute un tour'] }
    ],
    // plateaux de la version numérique : mode -> nombre de héros -> image + héros présents
    boards: {
      arene: { 2: ['arene-2', ['Tane', 'Anna']], 3: ['arene-3', ['Albéorth', 'Darbur', 'Anna']], 4: ['arene-4', ['Tane', 'Albéorth', 'Darbur', 'Anna']], 0: ['carte-arene', []] },
      boss:  { 2: ['boss-2', ['Tane', 'Darbur']], 3: ['boss-3', ['Tane', 'Albéorth', 'Darbur']], 4: ['boss-4', ['Tane', 'Albéorth', 'Darbur', 'Anna']], 0: ['carte-boss', []] }
    }
  },

  vectoriel: [
    { slug: 'nekokoi-rouge', title: 'Nekokoi rouge', sub: 'Marbrure & encre', w: 1000, h: 698, wide: true,
      pal: ['#f60102', '#fde7e6', '#050204', '#6a1c20'],
      layers: [['#fde7e6', 40], ['#b4898a', 2.3], ['#f60102', 43.7], ['#6a1c20', 2.4], ['#050204', 11.6]] },
    { slug: 'cloud', title: 'Cloud', sub: 'Fan art - Final Fantasy VII', w: 707, h: 1000,
      pal: ['#0ae0ea', '#e7edf4', '#000505', '#d72764'],
      layers: [['#e7edf4', 3.9], ['#0ae0ea', 29.6], ['#d72764', 5.6], ['#084253', 12.2], ['#000505', 48.7]] },
    { slug: 'sephiroth', title: 'Sephiroth', sub: 'Fan art - Final Fantasy VII', w: 707, h: 1000,
      pal: ['#fe9b02', '#fefd16', '#000000', '#822103'],
      layers: [['#fefea2', 7.2], ['#fefd16', 8.5], ['#fe9b02', 20.7], ['#822103', 11.6], ['#000000', 52]] },
    { slug: 'god-of-war', title: 'God of War', sub: 'Fan art - God of War', w: 707, h: 1000,
      pal: ['#6c789a', '#eeeff6', '#121217', '#fb0500'],
      layers: [['#eeeff6', 25.7], ['#6c789a', 11.6], ['#fb0500', 5.7], ['#1b2c4c', 9.6], ['#121217', 47.5]] },
    { slug: 'zelda-tp', title: 'Twilight Princess', sub: 'Fan art - Zelda', w: 707, h: 1000,
      pal: ['#318f32', '#b9cf9a', '#000000', '#114122'],
      layers: [['#eb9e22', 0.3], ['#79926e', 15.5], ['#318f32', 13.1], ['#516332', 20.4], ['#114122', 17.4], ['#000000', 33.3]] },
    { slug: 'carnet-de-l-apothicaire', title: "Carnets de l'apothicaire", sub: 'Fan art - anime', w: 707, h: 1000,
      pal: ['#363066', '#c68db5', '#121217', '#a4183e'],
      layers: [['#c68db5', 11.8], ['#af7864', 8.7], ['#63639f', 13.2], ['#a4183e', 18], ['#363066', 28.5], ['#121217', 19.8]] },
    { slug: 'vinland-saga', title: 'Vinland Saga', sub: 'Fan art - manga', w: 707, h: 1000,
      pal: ['#d60004', '#e2d298', '#010000', '#760609'],
      layers: [['#e2d298', 1.7], ['#a08959', 1.2], ['#d60004', 14.5], ['#760609', 49.1], ['#010000', 33.5]] },
    { slug: 'stanger-things', title: 'Stranger Things', sub: 'Fan art - série', w: 707, h: 1000,
      pal: ['#e20407', '#f0b4b4', '#070101', '#9f3141'],
      layers: [['#db8c8c', 2.7], ['#f93645', 8.1], ['#9f3141', 20.6], ['#e20407', 14.9], ['#070101', 53.6]] },
    { slug: 'undertale', title: 'Undertale', sub: 'Fan art - jeu vidéo', w: 707, h: 1000,
      pal: ['#462479', '#9091d5', '#060617', '#1b1253'],
      layers: [['#f4f4fa', 1.2], ['#9091d5', 6.3], ['#462479', 18.7], ['#1b1253', 14.7], ['#060617', 59]] },
    { slug: 'guts-1', title: 'Guts I', sub: 'Fan art - Berserk', w: 1000, h: 707, wide: true,
      pal: ['#6e6d6d', '#cfcfcf', '#070606', '#a10000'],
      layers: [['#bdbdbd', 15.8], ['#6e6d6d', 17.9], ['#383737', 26.6], ['#070606', 39.7]] },
    { slug: 'trunks', title: 'Trunks', sub: 'Fan art - Dragon Ball', w: 707, h: 1000,
      pal: ['#8471a0', '#f6f3e8', '#080709', '#4e4389'],
      layers: [['#f6f3e8', 13.6], ['#c47950', 4.7], ['#8471a0', 33], ['#4e4389', 8.9], ['#392d37', 14.3], ['#080709', 25.5]] },
    { slug: 'guts-2', title: 'Guts II', sub: 'Fan art - Berserk', w: 707, h: 1000,
      pal: ['#1c1c1c', '#f7f7f7', '#000000', '#737373'], vein: 4,
      layers: [['#f7f7f7', 20.6], ['#737373', 6.5], ['#020202', 72.9]] },
    { slug: 'projet-tatoo', title: 'Projet tatouage', sub: 'Flash - crâne miroir', w: 707, h: 1000,
      pal: ['#d9d9d9', '#fcfcfc', '#101010', '#b10000'],
      layers: [['#fcfcfc', 75.4], ['#8d8d8d', 8.8], ['#b10000', 0.8], ['#101010', 14.9]] },
    { slug: 'bettercup', title: 'My Little Buttercup', sub: 'Affiche pop', w: 712, h: 1000,
      pal: ['#ef95a1', '#f2de31', '#2e2c40', '#38bdc1'],
      layers: [['#f2de31', 21.1], ['#b7d779', 13.2], ['#ef95a1', 36.3], ['#38bdc1', 9], ['#917eb8', 17.4], ['#2e2c40', 2.9]] }
  ],

  atelier: [
    { src: 'elden-ring', alt: 'elden-ring-2', title: 'Elden Ring', tech: 'Peinture sur toile', ratio: 0.82 },
    { src: 'luffy-bois', title: 'Gear 5', tech: 'Peinture sur bois', ratio: 1.778 },
    { src: 'gojo-bois', title: 'Gojo', tech: 'Peinture sur bois', ratio: 0.562 },
    { src: 'dessous-de-verre', title: 'Dessous de verre', tech: 'Série de 8, peints à la main', ratio: 1.778 },
    { src: 'gorillaz', title: 'Gorillaz', tech: 'Peinture & collage', ratio: 0.73 },
    { src: 'giratina', title: 'Giratina', tech: 'Coque peinte à la main', ratio: 0.75 },
    { src: 'gravure', title: 'Gravure', tech: 'Taille de la plaque', ratio: 0.75 },
    { src: 'impressions', title: 'Impressions', tech: 'Tirages de la gravure', ratio: 0.75 },
    { src: 'dark-vador-pete', title: 'Dark Vador pété', tech: 'Pièce peinte, en situation', ratio: 0.562 },
    { src: 'test-crane', title: 'Étude de crâne', tech: 'Crayon graphite, 2022', ratio: 0.724 }
  ],

  scandal: [
    { src: 'scandal-1', label: 'Prise 01', pal: ['#c9b8a0', '#fbf6ee', '#0a0806', '#e0a050'] },
    { src: 'scandal-2', label: 'Prise 02', pal: ['#e7a54a', '#fff6e6', '#0a0806', '#8a5a1a'] },
    { src: 'scandal-3', label: 'Prise 03', pal: ['#9b5cff', '#ffd6f2', '#07030c', '#ff3fa4'] },
    { src: 'demo', label: 'Making-of', pal: ['#6d2bd9', '#f1dcff', '#07030c', '#ff2e88'] }
  ]
};
