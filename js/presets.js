/**
 * QuiGagne — feuilles prêtes à l'emploi.
 *
 * Elles ne sont pas modifiables telles quelles : on les duplique pour les adapter
 * (règles maison, variantes). Les identifiants commencent par « p- » et ne changent
 * jamais, l'historique s'y réfère.
 */

const cats = (...labels) => labels.map((label, i) => ({ id: `c${i + 1}`, label }));

export const PRESETS = Object.freeze([
  {
    id: "p-libre",
    name: "Partie libre",
    note: "Pour n’importe quel jeu : une ligne par manche, on arrête quand on veut.",
    mode: "rounds",
    winner: "high",
    end: { type: "free", value: 0 },
  },
  {
    id: "p-libre-bas",
    name: "Partie libre, score bas",
    note: "Comme la partie libre, mais les points sont des pénalités.",
    mode: "rounds",
    winner: "low",
    end: { type: "free", value: 0 },
  },
  {
    id: "p-skyjo",
    name: "Skyjo",
    note: "La partie s’arrête quand un joueur atteint 100 points.",
    mode: "rounds",
    winner: "low",
    end: { type: "target", value: 100 },
  },
  {
    id: "p-6quiprend",
    name: "6 qui prend !",
    note: "Têtes de bœuf ramassées ; la partie s’arrête à 66.",
    mode: "rounds",
    winner: "low",
    end: { type: "target", value: 66 },
  },
  {
    id: "p-uno",
    name: "Uno",
    note: "Le gagnant de la manche marque les cartes des autres ; premier à 500.",
    mode: "rounds",
    winner: "high",
    end: { type: "target", value: 500 },
  },
  {
    id: "p-flip7",
    name: "Flip 7",
    note: "Premier à 200 points.",
    mode: "rounds",
    winner: "high",
    end: { type: "target", value: 200 },
  },
  {
    id: "p-belote",
    name: "Belote",
    note: "Une colonne par équipe ; première équipe à 1 000.",
    mode: "rounds",
    winner: "high",
    end: { type: "target", value: 1000 },
  },
  {
    id: "p-scrabble",
    name: "Scrabble",
    note: "Une ligne par tour de jeu.",
    mode: "rounds",
    winner: "high",
    end: { type: "free", value: 0 },
  },
  {
    id: "p-yams",
    name: "Yams",
    note: "Bonus de 35 si les six premières lignes font au moins 63.",
    mode: "categories",
    winner: "high",
    end: { type: "free", value: 0 },
    categories: cats("As", "Deux", "Trois", "Quatre", "Cinq", "Six",
      "Brelan", "Carré", "Full", "Petite suite", "Grande suite", "Yams", "Chance"),
    bonus: { count: 6, threshold: 63, points: 35 },
  },
  {
    id: "p-7wonders",
    name: "7 Wonders",
    note: "Le décompte de fin de partie, une ligne par famille.",
    mode: "categories",
    winner: "high",
    end: { type: "free", value: 0 },
    categories: cats("Conflits militaires", "Trésor", "Merveille", "Bâtiments civils",
      "Bâtiments commerciaux", "Guildes", "Bâtiments scientifiques"),
    bonus: null,
  },
  {
    id: "p-wingspan",
    name: "Wingspan",
    note: "Le carnet de score de fin de partie.",
    mode: "categories",
    winner: "high",
    end: { type: "free", value: 0 },
    categories: cats("Oiseaux", "Cartes bonus", "Objectifs de manche", "Œufs",
      "Nourriture sur les cartes", "Cartes glissées"),
    bonus: null,
  },
].map((p) => ({ categories: [], bonus: null, ...p, builtin: true })));

export const DEFAULT_SHEET_ID = "p-libre";
