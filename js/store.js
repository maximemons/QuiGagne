/**
 * QuiGagne — stockage local.
 *
 * Tout reste dans ce navigateur (localStorage) : réglages, feuilles personnalisées,
 * partie en cours et historique. Rien n'est envoyé à un serveur.
 * Les noms des joueurs sont des données personnelles : ils ne sortent de l'appareil
 * que si l'on exporte soi-même une sauvegarde.
 */
import { PRESETS } from "./presets.js";
import { normalizeSheet } from "./score-core.js";

const LS = {
  prefs: "qg:prefs",
  sheets: "qg:sheets",
  current: "qg:current",
  history: "qg:history",
};

export const HISTORY_MAX = 300;
const BACKUP_FORMAT = "quigagne-sauvegarde";
const BACKUP_VERSION = 1;

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn("Stockage local plein ou bloqué.", err);
    return false;
  }
}

export const DEFAULT_PREFS = Object.freeze({
  sound: false,
  keepAwake: true, // garder l'écran allumé pendant une partie
  lastSheetId: "p-libre",
});

export class Store {
  /* ---------- Réglages ---------- */

  prefs() {
    return { ...DEFAULT_PREFS, ...readJSON(LS.prefs, {}) };
  }

  setPrefs(patch) {
    writeJSON(LS.prefs, { ...this.prefs(), ...patch });
  }

  /* ---------- Feuilles ---------- */

  customSheets() {
    return readJSON(LS.sheets, []);
  }

  /** Feuilles prêtes à l'emploi, puis feuilles personnalisées. */
  sheets() {
    return [...PRESETS, ...this.customSheets()];
  }

  sheet(id) {
    return this.sheets().find((s) => s.id === id) ?? null;
  }

  saveSheet(sheet) {
    const list = this.customSheets();
    const i = list.findIndex((s) => s.id === sheet.id);
    if (i >= 0) list[i] = sheet;
    else list.push(sheet);
    writeJSON(LS.sheets, list);
  }

  deleteSheet(id) {
    writeJSON(LS.sheets, this.customSheets().filter((s) => s.id !== id));
  }

  /* ---------- Partie en cours ---------- */

  current() {
    return readJSON(LS.current, null);
  }

  setCurrent(game) {
    if (game) writeJSON(LS.current, game);
    else localStorage.removeItem(LS.current);
  }

  /* ---------- Historique ---------- */

  history() {
    return readJSON(LS.history, []);
  }

  /** Ajoute une partie terminée en tête de l'historique (les plus anciennes partent au-delà de HISTORY_MAX). */
  archive(game) {
    const list = this.history().filter((g) => g.id !== game.id);
    list.unshift(game);
    return writeJSON(LS.history, list.slice(0, HISTORY_MAX));
  }

  deleteGame(id) {
    writeJSON(LS.history, this.history().filter((g) => g.id !== id));
  }

  clearHistory() {
    localStorage.removeItem(LS.history);
  }

  /* ---------- Sauvegarde ---------- */

  /** Tout ce qu'il faut pour retrouver ses feuilles et son historique sur un autre appareil. */
  exportBackup() {
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      sheets: this.customSheets(),
      history: this.history(),
    };
  }

  /**
   * Fusionne une sauvegarde avec les données de l'appareil : rien n'est écrasé,
   * les parties et feuilles déjà présentes (même identifiant) sont ignorées.
   * Renvoie { sheets, games } : le nombre d'éléments ajoutés.
   */
  importBackup(data) {
    if (data?.format !== BACKUP_FORMAT || !Array.isArray(data.history) || !Array.isArray(data.sheets)) {
      throw new Error("Ce fichier n’est pas une sauvegarde QuiGagne.");
    }
    const sheets = this.customSheets();
    const sheetIds = new Set(sheets.map((s) => s.id));
    let addedSheets = 0;
    for (const raw of data.sheets) {
      try {
        const s = normalizeSheet(raw);
        if (sheetIds.has(s.id) || s.id.startsWith("p-")) continue;
        sheets.push(s);
        sheetIds.add(s.id);
        addedSheets++;
      } catch {
        /* feuille illisible : on passe */
      }
    }

    const history = this.history();
    const gameIds = new Set(history.map((g) => g.id));
    let addedGames = 0;
    for (const g of data.history) {
      if (!isGame(g) || gameIds.has(g.id)) continue;
      history.push(g);
      gameIds.add(g.id);
      addedGames++;
    }
    history.sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0));

    writeJSON(LS.sheets, sheets);
    writeJSON(LS.history, history.slice(0, HISTORY_MAX));
    return { sheets: addedSheets, games: addedGames };
  }

  /** Efface tout ce que l'appli a rangé dans ce navigateur. */
  wipe() {
    Object.values(LS).forEach((k) => localStorage.removeItem(k));
  }
}

function isGame(g) {
  return (
    g && typeof g.id === "string" && g.status === "done" &&
    g.sheet && typeof g.sheet.name === "string" &&
    Array.isArray(g.players) && g.players.every((p) => typeof p?.name === "string") &&
    (Array.isArray(g.rounds) || typeof g.cells === "object")
  );
}
