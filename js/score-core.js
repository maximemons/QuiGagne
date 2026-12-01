/**
 * QuiGagne — calcul des scores.
 *
 * Fonctions pures, sans accès au DOM ni au stockage : totaux, bonus, classement
 * (avec ex aequo), fin de partie et statistiques de l'historique.
 *
 * Une partie :
 *   { id, sheet, players: [{ id, name, color }], rounds: [[n, n…]], cells: { catId: [n|null…] },
 *     startedAt, endedAt, status: "playing" | "done" }
 * Une feuille :
 *   { id, name, mode: "rounds" | "categories", winner: "high" | "low",
 *     end: { type: "free" | "target" | "rounds", value },
 *     categories: [{ id, label }], bonus: { count, threshold, points } | null }
 */

export const PLAYERS_MIN = 1;
export const PLAYERS_MAX = 12;
export const SCORE_LIMIT = 1_000_000;

/** Couleurs des pions, dans l'ordre d'attribution. */
export const PAWN_COLORS = Object.freeze([
  { id: "rouge", label: "Rouge" },
  { id: "bleu", label: "Bleu" },
  { id: "vert", label: "Vert" },
  { id: "jaune", label: "Jaune" },
  { id: "violet", label: "Violet" },
  { id: "orange", label: "Orange" },
  { id: "turquoise", label: "Turquoise" },
  { id: "rose", label: "Rose" },
]);

export const uid = () =>
  (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

/* ---------- Saisie ---------- */

/**
 * Lit un score tapé à la main : « 12 », « -5 », « −5 », « +3 », « 2,5 ».
 * Renvoie null pour un champ vide, NaN pour une saisie illisible.
 */
export function parseScore(raw) {
  const s = String(raw ?? "").trim().replace(/\u2212/g, "-").replace(/\s/g, "").replace(",", ".");
  if (s === "" || s === "-" || s === "+") return null;
  if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return NaN;
  const n = Number(s);
  return Math.abs(n) > SCORE_LIMIT ? NaN : n;
}

export const fmtScore = (n) =>
  n == null ? "" : Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 }).replace("-", "\u2212");

/* ---------- Totaux ---------- */

/** Bonus d'une feuille à catégories : somme des `count` premières lignes ≥ seuil. */
export function bonusFor(game, playerIndex) {
  const { sheet } = game;
  if (sheet.mode !== "categories" || !sheet.bonus) return { sub: 0, earned: 0, reached: false };
  const head = sheet.categories.slice(0, sheet.bonus.count);
  const sub = head.reduce((acc, c) => acc + (game.cells[c.id]?.[playerIndex] ?? 0), 0);
  const reached = sub >= sheet.bonus.threshold;
  return { sub, earned: reached ? sheet.bonus.points : 0, reached };
}

/** Total de chaque joueur, dans l'ordre des joueurs. */
export function totals(game) {
  return game.players.map((_, i) => {
    if (game.sheet.mode === "categories") {
      const base = game.sheet.categories.reduce((acc, c) => acc + (game.cells[c.id]?.[i] ?? 0), 0);
      return round2(base + bonusFor(game, i).earned);
    }
    return round2(game.rounds.reduce((acc, r) => acc + (r[i] ?? 0), 0));
  });
}

const round2 = (n) => Math.round(n * 100) / 100;

/** Nombre de cases encore vides (feuille à catégories). */
export function emptyCells(game) {
  if (game.sheet.mode !== "categories") return 0;
  let n = 0;
  for (const c of game.sheet.categories) {
    for (let i = 0; i < game.players.length; i++) if (game.cells[c.id]?.[i] == null) n++;
  }
  return n;
}

/* ---------- Classement ---------- */

/**
 * Classement « olympique » : deux joueurs à égalité ont le même rang,
 * le suivant prend le rang d'après (1, 1, 3).
 * Renvoie [{ index, player, total, rank }] trié du premier au dernier.
 */
export function ranking(game) {
  const t = totals(game);
  const dir = game.sheet.winner === "low" ? 1 : -1;
  const rows = game.players
    .map((player, index) => ({ index, player, total: t[index] }))
    .sort((a, b) => dir * (a.total - b.total) || a.index - b.index);
  rows.forEach((r, k) => {
    r.rank = k > 0 && r.total === rows[k - 1].total ? rows[k - 1].rank : k + 1;
  });
  return rows;
}

export const leaders = (game) => ranking(game).filter((r) => r.rank === 1);

/* ---------- Fin de partie ---------- */

/**
 * La partie est-elle finie d'après les règles de la feuille ?
 * Une partie « libre » ne finit que quand on le décide.
 */
export function isOver(game) {
  const { sheet } = game;
  if (sheet.mode === "categories") return emptyCells(game) === 0;
  if (sheet.end.type === "rounds") return game.rounds.length >= sheet.end.value;
  if (sheet.end.type === "target" && game.rounds.length > 0) {
    return totals(game).some((t) => t >= sheet.end.value);
  }
  return false;
}

/** Où en est la partie, en une phrase. */
export function progressText(game) {
  const { sheet } = game;
  if (sheet.mode === "categories") {
    const n = emptyCells(game);
    return n === 0 ? "Feuille complète" : `${n} case${n > 1 ? "s" : ""} à remplir`;
  }
  const r = game.rounds.length;
  if (sheet.end.type === "rounds") return `Manche ${Math.min(r + 1, sheet.end.value)} sur ${sheet.end.value}`;
  if (sheet.end.type === "target") return `Manche ${r + 1}, fin à ${fmtScore(sheet.end.value)} points`;
  return `Manche ${r + 1}`;
}

/**
 * Position de chaque pion sur la piste, entre 0 et 1.
 * Avec un score cible, la piste mène à la cible ; sinon au meilleur score du moment.
 */
export function trackPositions(game) {
  const t = totals(game);
  const { sheet } = game;
  if (sheet.mode === "rounds" && sheet.end.type === "target" && sheet.end.value > 0) {
    return t.map((v) => clamp01(v / sheet.end.value));
  }
  const max = Math.max(...t), min = Math.min(...t, 0);
  if (max === min) return t.map(() => 0);
  return t.map((v) => clamp01((v - min) / (max - min)));
}

const clamp01 = (x) => Math.min(1, Math.max(0, x));

/* ---------- Feuilles ---------- */

/** Décrit les règles d'une feuille en une ligne lisible. */
export function describeSheet(sheet) {
  const who = sheet.winner === "low" ? "le plus petit score gagne" : "le plus grand score gagne";
  if (sheet.mode === "categories") {
    const n = sheet.categories.length;
    const bonus = sheet.bonus ? `, bonus de ${fmtScore(sheet.bonus.points)}` : "";
    return `${n} ligne${n > 1 ? "s" : ""}${bonus}, ${who}`;
  }
  if (sheet.end.type === "target") return `Par manches jusqu’à ${fmtScore(sheet.end.value)}, ${who}`;
  if (sheet.end.type === "rounds") return `${sheet.end.value} manches, ${who}`;
  return `Manches libres, ${who}`;
}

/** Vérifie et nettoie une feuille saisie ou importée. Lève une Error lisible si elle est invalide. */
export function normalizeSheet(raw) {
  const name = String(raw?.name ?? "").trim().slice(0, 40);
  if (!name) throw new Error("Donnez un nom à la feuille.");
  const mode = raw.mode === "categories" ? "categories" : "rounds";
  const winner = raw.winner === "low" ? "low" : "high";
  const sheet = { id: raw.id || uid(), name, mode, winner, end: { type: "free", value: 0 }, categories: [], bonus: null };

  if (mode === "rounds") {
    const type = ["free", "target", "rounds"].includes(raw.end?.type) ? raw.end.type : "free";
    const value = Math.round(Number(raw.end?.value));
    if (type !== "free" && !(value >= 1 && value <= (type === "rounds" ? 99 : SCORE_LIMIT))) {
      throw new Error(type === "rounds" ? "Le nombre de manches va de 1 à 99." : "Le score de fin doit être positif.");
    }
    sheet.end = { type, value: type === "free" ? 0 : value };
  } else {
    sheet.categories = (raw.categories ?? [])
      .map((c) => ({ id: c.id || uid(), label: String(c.label ?? c).trim().slice(0, 40) }))
      .filter((c) => c.label)
      .slice(0, 40);
    if (sheet.categories.length === 0) throw new Error("Ajoutez au moins une ligne à la feuille.");
    if (raw.bonus) {
      const count = Math.round(Number(raw.bonus.count));
      const threshold = Number(raw.bonus.threshold);
      const points = Number(raw.bonus.points);
      if (!(count >= 1 && count <= sheet.categories.length) || !Number.isFinite(threshold) || !Number.isFinite(points)) {
        throw new Error("Le bonus porte sur les premières lignes : vérifiez le nombre de lignes, le seuil et les points.");
      }
      sheet.bonus = { count, threshold, points };
    }
  }
  return sheet;
}

/* ---------- Historique ---------- */

/** Clé d'identité d'un joueur dans l'historique : son nom, sans casse ni espaces superflus. */
export const playerKey = (name) => name.trim().toLocaleLowerCase("fr-FR").replace(/\s+/g, " ");

/**
 * Statistiques par joueur sur les parties terminées.
 * Renvoie [{ name, played, wins, rate }] trié par victoires puis par taux.
 */
export function playerStats(history) {
  const map = new Map();
  for (const game of history) {
    const won = new Set(leaders(game).map((r) => r.index));
    game.players.forEach((p, i) => {
      const key = playerKey(p.name);
      const s = map.get(key) ?? { name: p.name.trim(), played: 0, wins: 0 };
      s.played++;
      if (won.has(i)) s.wins++;
      map.set(key, s);
    });
  }
  return [...map.values()]
    .map((s) => ({ ...s, rate: s.played ? s.wins / s.played : 0 }))
    .sort((a, b) => b.wins - a.wins || b.rate - a.rate || a.name.localeCompare(b.name, "fr"));
}

/** Noms déjà rencontrés, du plus joué au moins joué : pour ajouter un joueur d'un geste. */
export function knownPlayers(history, limit = 12) {
  return playerStats(history)
    .sort((a, b) => b.played - a.played)
    .slice(0, limit)
    .map((s) => s.name);
}
