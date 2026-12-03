/**
 * QuiGagne — application : navigation, préparation, partie en cours, résultat,
 * feuilles, historique, réglages.
 */
import {
  PAWN_COLORS, PLAYERS_MAX, uid, parseScore, fmtScore, totals, bonusFor, ranking, leaders,
  isOver, emptyCells, progressText, trackPositions, describeSheet, normalizeSheet,
  playerKey, playerStats, knownPlayers,
} from "./score-core.js";
import { PRESETS, PRESET_GROUPS, DEFAULT_SHEET_ID } from "./presets.js";
import { feedback, rollNumber, hop } from "./effects.js";
import { Store } from "./store.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const SVG = "http://www.w3.org/2000/svg";

const store = new Store();

const state = {
  setup: { sheetId: store.prefs().lastSheetId, players: [] },
  game: store.current(), // partie en cours, gardée sur l'appareil à chaque saisie
  result: null, // partie qui vient de se terminer, affichée sur l'écran de résultat
  lastInput: null, // dernière case de score touchée (pour le bouton ±)
};

const dateFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });
const plural = (n, one, many) => `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;
const listNames = (names) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} et ${names.at(-1)}`;

/* ==========================================================================
   Petits outils d'affichage
   ========================================================================== */

/** Crée un élément. Les textes passent toujours par des nœuds texte : aucun nom n'est interprété comme du HTML. */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter((c) => c != null && c !== false));
  return el;
}

function icon(id, cls) {
  const s = document.createElementNS(SVG, "svg");
  s.setAttribute("aria-hidden", "true");
  if (cls) s.setAttribute("class", cls);
  const u = document.createElementNS(SVG, "use");
  u.setAttribute("href", `#${id}`);
  s.append(u);
  return s;
}

const pawn = (color, cls = "") => {
  const el = h("span", { class: `pawn ${cls}`.trim(), dataset: { color } });
  el.append(icon("i-pawn-solid"));
  return el;
};

let toastTimer;
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
}

const sound = () => store.prefs().sound;

/* ==========================================================================
   Navigation
   ========================================================================== */

const VIEWS = ["partie", "feuilles", "historique"];
const currentView = () => (VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "partie");

function route() {
  const view = currentView();
  $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === `view-${view}`));
  $$(".tabs a").forEach((a) => {
    if (a.getAttribute("href") === `#${view}`) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  if (view === "partie") renderPartie();
  if (view === "feuilles") renderSheets();
  if (view === "historique") renderHistory();
  updateWakeLock();
}
window.addEventListener("hashchange", () => {
  route();
  window.scrollTo({ top: 0 });
});

function renderPartie() {
  const mode = state.result ? "result" : state.game ? "play" : "setup";
  $("#setup").hidden = mode !== "setup";
  $("#play").hidden = mode !== "play";
  $("#result").hidden = mode !== "result";
  if (mode === "setup") renderSetup();
  if (mode === "play") renderPlay();
  if (mode === "result") renderResult();
}

/* ==========================================================================
   Préparation : feuille et joueurs
   ========================================================================== */

function sheetById(id) {
  return store.sheet(id) ?? store.sheet(DEFAULT_SHEET_ID);
}

function renderSetup() {
  const select = $("#setupSheet");
  const custom = store.customSheets();
  select.replaceChildren(
    custom.length ? h("optgroup", { label: "Vos feuilles" }, custom.map((s) => h("option", { value: s.id }, s.name))) : null,
    ...presetsByGroup().map(({ group, sheets }) =>
      h("optgroup", { label: group.label }, sheets.map((s) => h("option", { value: s.id }, s.name))))
  );
  const sheet = sheetById(state.setup.sheetId);
  state.setup.sheetId = sheet.id;
  select.value = sheet.id;
  $("#setupSheetDesc").textContent = [describeSheet(sheet), sheet.note?.replace(/\.$/, "")].filter(Boolean).join(". ") + ".";
  renderSetupPlayers();
}

$("#setupSheet").addEventListener("change", (e) => {
  state.setup.sheetId = e.target.value;
  renderSetup();
});

function nextColor(players, after) {
  const used = new Set(players.map((p) => p.color));
  const ids = PAWN_COLORS.map((c) => c.id);
  const start = after ? ids.indexOf(after) + 1 : 0;
  for (let k = 0; k < ids.length; k++) {
    const id = ids[(start + k) % ids.length];
    if (!used.has(id)) return id;
  }
  return ids[(start + players.length) % ids.length];
}

function renderSetupPlayers() {
  const { players } = state.setup;
  const list = $("#setupPlayers");
  list.replaceChildren(
    ...players.map((p, i) =>
      h("li", { class: "player" },
        h("button", {
          class: "pawn-btn", type: "button",
          "aria-label": `Changer la couleur du pion de ${p.name} (${PAWN_COLORS.find((c) => c.id === p.color)?.label})`,
          onclick: () => {
            const others = players.filter((q) => q !== p);
            p.color = nextColor(others, p.color);
            feedback(sound(), "tap");
            renderSetupPlayers();
          },
        }, pawn(p.color)),
        h("span", { class: "player-name" }, p.name),
        h("button", {
          class: "icon-btn plain", type: "button", "aria-label": `Monter ${p.name}`, disabled: i === 0,
          onclick: () => { players.splice(i - 1, 0, players.splice(i, 1)[0]); renderSetupPlayers(); },
        }, "↑"),
        h("button", {
          class: "icon-btn plain", type: "button", "aria-label": `Retirer ${p.name}`,
          onclick: () => { players.splice(i, 1); renderSetupPlayers(); },
        }, icon("i-x"))
      )
    )
  );
  list.hidden = players.length === 0;
  $("#playerCount").textContent = players.length ? plural(players.length, "joueur", "joueurs") : "Personne pour l’instant";
  $("#startGame").disabled = players.length === 0;

  // Joueurs déjà rencontrés dans l'historique, pas encore ajoutés
  const inGame = new Set(players.map((p) => playerKey(p.name)));
  const known = knownPlayers(store.history()).filter((n) => !inGame.has(playerKey(n)));
  $("#knownWrap").hidden = known.length === 0 || players.length >= PLAYERS_MAX;
  $("#knownPlayers").replaceChildren(
    ...known.map((name) =>
      h("button", { class: "chip", type: "button", onclick: () => addPlayer(name) }, icon("i-plus", "chip-ico"), name)
    )
  );
}

function addPlayer(raw) {
  const name = raw.trim().replace(/\s+/g, " ").slice(0, 24);
  const { players } = state.setup;
  if (!name) return false;
  if (players.length >= PLAYERS_MAX) {
    toast(`${PLAYERS_MAX} joueurs au plus`);
    return false;
  }
  if (players.some((p) => playerKey(p.name) === playerKey(name))) {
    toast(`${name} est déjà dans la partie`);
    return false;
  }
  players.push({ id: uid(), name, color: nextColor(players) });
  feedback(sound(), "tap");
  renderSetupPlayers();
  return true;
}

$("#addPlayerForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("#newPlayer");
  if (addPlayer(input.value)) input.value = "";
  input.focus();
});

function startGame(sheet, players) {
  const game = {
    id: uid(),
    sheet: structuredClone(sheet),
    players: players.map((p) => ({ id: p.id, name: p.name, color: p.color })),
    rounds: [],
    cells: {},
    draft: players.map(() => ""),
    startedAt: Date.now(),
    endedAt: null,
    status: "playing",
  };
  if (sheet.mode === "categories") {
    sheet.categories.forEach((c) => (game.cells[c.id] = players.map(() => null)));
  }
  store.setPrefs({ lastSheetId: sheet.id });
  state.game = game;
  state.result = null;
  saveGame();
  feedback(sound(), "round");
  renderPartie();
  updateWakeLock();
  window.scrollTo({ top: 0 });
}

$("#startGame").addEventListener("click", () => {
  if ($("#newPlayer").value.trim()) addPlayer($("#newPlayer").value) && ($("#newPlayer").value = "");
  if (state.setup.players.length === 0) {
    toast("Ajoutez au moins un joueur");
    return;
  }
  startGame(sheetById(state.setup.sheetId), state.setup.players);
});

/* ==========================================================================
   Partie en cours
   ========================================================================== */

function saveGame() {
  store.setCurrent(state.game);
}

const inputValue = (n) => (n == null ? "" : String(n).replace(".", ","));

function scoreInput(props) {
  return h("input", {
    class: "score-input", type: "text", inputmode: "decimal", autocomplete: "off",
    enterkeyhint: "next", spellcheck: "false", ...props,
  });
}

function playerHeader(game) {
  return game.players.map((p, i) =>
    h("th", { scope: "col", class: "p-head", dataset: { player: i, color: p.color } },
      icon("i-crown", "crown"),
      h("span", { class: "p-name" }, p.name)
    )
  );
}

function totalsFoot(game) {
  return h("tfoot", {},
    h("tr", {},
      h("th", { scope: "row" }, "Total"),
      game.players.map((_, i) =>
        h("td", {}, h("span", { class: "total", dataset: { player: i } }), h("span", { class: "rank", dataset: { player: i } }))
      )
    )
  );
}

function buildRoundsTable(game) {
  const body = h("tbody", {},
    game.rounds.map((r, ri) =>
      h("tr", {},
        h("th", { scope: "row", class: "r-num" }, String(ri + 1)),
        game.players.map((p, i) =>
          h("td", {}, scoreInput({
            value: inputValue(r[i]), dataset: { round: ri, player: i },
            "aria-label": `Manche ${ri + 1}, ${p.name}`,
          }))
        )
      )
    ),
    h("tr", { class: "entry" },
      h("th", { scope: "row", class: "r-num" }, h("span", { class: "sr-only" }, "Manche "), String(game.rounds.length + 1)),
      game.players.map((p, i) =>
        h("td", {}, scoreInput({
          value: game.draft?.[i] ?? "", placeholder: "0", dataset: { entry: i },
          "aria-label": `Manche ${game.rounds.length + 1}, ${p.name}`,
        }))
      )
    )
  );
  return [h("thead", {}, h("tr", {}, h("th", { scope: "col", class: "corner" }, "Manche"), playerHeader(game))), body, totalsFoot(game)];
}

function buildCategoriesTable(game) {
  const { sheet } = game;
  const rows = [];
  sheet.categories.forEach((c, ci) => {
    rows.push(
      h("tr", {},
        h("th", { scope: "row", class: "c-label" }, c.label),
        game.players.map((p, i) =>
          h("td", {}, scoreInput({
            value: inputValue(game.cells[c.id]?.[i]), dataset: { cat: c.id, player: i },
            "aria-label": `${c.label}, ${p.name}`,
          }))
        )
      )
    );
    if (sheet.bonus && ci === sheet.bonus.count - 1) {
      rows.push(
        h("tr", { class: "sub" },
          h("th", { scope: "row", class: "c-label" }, `Sous-total, bonus à ${fmtScore(sheet.bonus.threshold)}`),
          game.players.map((_, i) => h("td", {}, h("span", { dataset: { sub: i } })))
        ),
        h("tr", { class: "sub" },
          h("th", { scope: "row", class: "c-label" }, "Bonus"),
          game.players.map((_, i) => h("td", {}, h("span", { dataset: { bonus: i } })))
        )
      );
    }
  });
  return [h("thead", {}, h("tr", {}, h("th", { scope: "col", class: "corner" }, ""), playerHeader(game))), h("tbody", {}, rows), totalsFoot(game)];
}

function renderBoard(game) {
  const board = $("#board");
  const target = game.sheet.mode === "rounds" && game.sheet.end.type === "target";
  board.classList.toggle("has-target", target);
  board.replaceChildren(
    ...game.players.map((p, i) =>
      h("div", { class: "lane", dataset: { player: i } },
        h("span", { class: "lane-name" }, p.name),
        h("div", { class: "lane-track" }, pawn(p.color, "on-board"))
      )
    ),
    target ? h("span", { class: "finish-label" }, fmtScore(game.sheet.end.value)) : null
  );
}

function renderPlay() {
  const game = state.game;
  $("#playTitle").textContent = game.sheet.name;
  const table = $("#scoreTable");
  table.className = `scores ${game.sheet.mode}`;
  table.replaceChildren(...(game.sheet.mode === "rounds" ? buildRoundsTable(game) : buildCategoriesTable(game)));
  renderBoard(game);
  $("#commitRound").hidden = game.sheet.mode !== "rounds";
  $("#undoRound").hidden = game.sheet.mode !== "rounds";
  updateScores({ animate: false });
}

/** Met à jour totaux, rangs, couronnes, piste et boutons, sans reconstruire le tableau (la saisie garde le focus). */
function updateScores({ animate = true } = {}) {
  const game = state.game;
  const t = totals(game);
  const rank = ranking(game);
  const rankOf = new Map(rank.map((r) => [r.index, r.rank]));
  const started = game.sheet.mode === "rounds" ? game.rounds.length > 0 : emptyCells(game) < game.players.length * game.sheet.categories.length;
  const lead = new Set(started ? leaders(game).map((r) => r.index) : []);

  $$(".total", $("#scoreTable")).forEach((el) => {
    const i = Number(el.dataset.player);
    if (animate) rollNumber(el, t[i]);
    else {
      el.dataset.value = t[i];
      el.textContent = fmtScore(t[i]);
    }
  });
  $$(".rank", $("#scoreTable")).forEach((el) => {
    const r = rankOf.get(Number(el.dataset.player));
    el.textContent = started ? `${r}${r === 1 ? "er" : "e"}` : "";
  });
  $$(".p-head", $("#scoreTable")).forEach((th) => th.classList.toggle("is-leader", lead.has(Number(th.dataset.player))));

  if (game.sheet.mode === "categories" && game.sheet.bonus) {
    game.players.forEach((_, i) => {
      const b = bonusFor(game, i);
      $(`[data-sub="${i}"]`).textContent = fmtScore(b.sub);
      const bonusEl = $(`[data-bonus="${i}"]`);
      bonusEl.textContent = b.reached ? `+${fmtScore(b.earned)}` : "";
      bonusEl.closest("td").classList.toggle("earned", b.reached);
    });
  }

  // Piste
  const pos = trackPositions(game);
  $$(".lane", $("#board")).forEach((lane) => {
    const i = Number(lane.dataset.player);
    const p = lane.querySelector(".pawn");
    const before = p.style.getPropertyValue("--pos");
    p.style.setProperty("--pos", pos[i].toFixed(4));
    lane.classList.toggle("is-leader", lead.has(i));
    if (animate && before && before !== pos[i].toFixed(4) && lead.has(i)) hop(p);
  });

  $("#playProgress").textContent = progressText(game);
  $("#leaderText").textContent = lead.size
    ? `En tête : ${listNames([...lead].map((i) => game.players[i].name))}, ${fmtScore(t[[...lead][0]])} points.`
    : "";

  $("#undoRound").disabled = game.rounds.length === 0;
  const complete = game.sheet.mode === "categories" && emptyCells(game) === 0;
  $("#finishGame").classList.toggle("primary", complete);
}

/* ---------- Saisie ---------- */

const table = $("#scoreTable");

table.addEventListener("focusin", (e) => {
  if (e.target.matches(".score-input")) {
    state.lastInput = e.target;
    e.target.select();
  }
});

table.addEventListener("input", (e) => {
  const el = e.target;
  el.classList.remove("invalid");
  if (el.dataset.entry != null) {
    state.game.draft[Number(el.dataset.entry)] = el.value;
    saveGame();
  }
});

table.addEventListener("change", (e) => {
  const el = e.target;
  if (!el.matches(".score-input") || el.dataset.entry != null) return;
  const game = state.game;
  const i = Number(el.dataset.player);
  const n = parseScore(el.value);
  if (Number.isNaN(n)) {
    el.classList.add("invalid");
    toast("Score illisible : un nombre, éventuellement négatif");
    return;
  }
  if (el.dataset.round != null) {
    game.rounds[Number(el.dataset.round)][i] = n ?? 0;
    el.value = inputValue(n ?? 0);
  } else {
    game.cells[el.dataset.cat][i] = n;
    if (emptyCells(game) === 0) toast("Feuille complète : terminez la partie pour voir le podium");
  }
  saveGame();
  updateScores();
});

table.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || !e.target.matches(".score-input")) return;
  e.preventDefault();
  const el = e.target;
  if (el.dataset.entry != null) {
    const entries = $$("[data-entry]", table);
    const k = entries.indexOf(el);
    if (k < entries.length - 1) entries[k + 1].focus();
    else commitRound();
    return;
  }
  el.dispatchEvent(new Event("change", { bubbles: true }));
  const all = $$(".score-input", table);
  all[all.indexOf(el) + 1]?.focus();
});

function commitRound() {
  const game = state.game;
  const entries = $$("[data-entry]", table);
  const values = entries.map((el) => parseScore(el.value));
  const bad = values.findIndex((v) => Number.isNaN(v));
  if (bad >= 0) {
    entries[bad].classList.add("invalid");
    entries[bad].focus();
    toast(`Score illisible pour ${game.players[bad].name}`);
    return;
  }
  if (values.every((v) => v == null)) {
    entries[0]?.focus();
    toast("Saisissez au moins un score ; une case vide compte pour 0");
    return;
  }
  const before = leaders(game).map((r) => r.index).join();
  game.rounds.push(values.map((v) => v ?? 0));
  game.draft = game.players.map(() => "");
  saveGame();

  if (isOver(game)) {
    finishGame({ auto: true });
    return;
  }
  feedback(sound(), "round");
  const posBefore = $$(".pawn.on-board").map((p) => p.style.getPropertyValue("--pos"));
  renderPlay();
  // La piste repart de l'ancienne position pour que les pions avancent
  $$(".pawn.on-board").forEach((p, i) => {
    const target = p.style.getPropertyValue("--pos");
    if (!posBefore[i]) return;
    p.style.setProperty("--pos", posBefore[i]);
    requestAnimationFrame(() => requestAnimationFrame(() => p.style.setProperty("--pos", target)));
  });
  if (leaders(game).map((r) => r.index).join() !== before) {
    leaders(game).forEach((r) => hop($$(".pawn.on-board")[r.index]));
  }
  const wrap = $("#tableWrap");
  wrap.scrollTop = wrap.scrollHeight;
  $("[data-entry]", table)?.focus({ preventScroll: true });
  $("#commitRound").scrollIntoView({ block: "nearest", behavior: "smooth" });
}

$("#commitRound").addEventListener("click", commitRound);

$("#undoRound").addEventListener("click", () => {
  const game = state.game;
  if (!game.rounds.length) return;
  const last = game.rounds.pop();
  game.draft = last.map(inputValue);
  saveGame();
  renderPlay();
  toast(`Manche ${game.rounds.length + 1} retirée, ses scores sont revenus dans la saisie`);
});

// ± : change le signe de la dernière case touchée, sans fermer le clavier
$("#signBtn").addEventListener("pointerdown", (e) => e.preventDefault());
$("#signBtn").addEventListener("click", () => {
  const el = document.activeElement?.matches?.(".score-input") ? document.activeElement : state.lastInput;
  if (!el || !el.isConnected) {
    toast("Touchez d’abord une case de score");
    return;
  }
  const v = el.value.trim();
  el.value = /^[-\u2212]/.test(v) ? v.slice(1) : `-${v}`;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  el.focus();
});

$("#finishGame").addEventListener("click", () => {
  const game = state.game;
  if (game.sheet.mode === "rounds" && game.rounds.length === 0) {
    toast("Aucune manche jouée : rien à classer pour l’instant");
    return;
  }
  const empty = emptyCells(game);
  const msg = empty
    ? `${plural(empty, "case est vide", "cases sont vides")} et ${empty > 1 ? "comptent" : "compte"} pour 0. Terminer quand même ?`
    : "Terminer la partie et afficher le classement ?";
  if (!confirm(msg)) return;
  finishGame({ auto: false });
});

function finishGame() {
  const game = state.game;
  if (game.sheet.mode === "categories") {
    for (const c of game.sheet.categories) game.cells[c.id] = game.cells[c.id].map((v) => v ?? 0);
  }
  game.status = "done";
  game.endedAt = Date.now();
  delete game.draft;
  if (!store.archive(game)) toast("Historique plein sur cet appareil : la partie n’a pas pu être gardée");
  store.setCurrent(null);
  state.game = null;
  state.result = game;
  feedback(sound(), "win");
  renderPartie();
  updateWakeLock();
  window.scrollTo({ top: 0 });
}

$("#abandonGame").addEventListener("click", () => {
  if (!confirm("Abandonner la partie ? Les scores ne seront pas gardés.")) return;
  state.setup.players = state.game.players.map((p) => ({ ...p }));
  state.setup.sheetId = state.game.sheet.id;
  state.game = null;
  store.setCurrent(null);
  renderPartie();
  updateWakeLock();
});

/* ==========================================================================
   Résultat
   ========================================================================== */

function renderResult() {
  const game = state.result;
  const rank = ranking(game);
  const top = rank.filter((r) => r.rank === 1);
  const pts = (n) => `${fmtScore(n)} point${Math.abs(n) > 1 ? "s" : ""}`;

  $("#resultLede").textContent =
    top.length === 1
      ? `${top[0].player.name} gagne avec ${pts(top[0].total)}.`
      : `Égalité en tête entre ${listNames(top.map((r) => r.player.name))}, ${pts(top[0].total)} chacun.`;

  // Podium : 2e à gauche, 1er au centre, 3e à droite
  const firstThree = rank.slice(0, 3);
  const order = firstThree.length === 3 ? [1, 0, 2] : firstThree.length === 2 ? [1, 0] : [0];
  $("#podium").replaceChildren(
    ...order.map((k, n) => {
      const r = firstThree[k];
      return h("div", { class: `step step-${Math.min(r.rank, 3)}`, style: `--delay:${n * 140}ms` },
        r.rank === 1 ? icon("i-crown", "crown") : null,
        pawn(r.player.color),
        h("span", { class: "step-name" }, r.player.name),
        h("span", { class: "step-block" }, String(r.rank))
      );
    })
  );

  $("#finalList").replaceChildren(
    ...rank.map((r) =>
      h("li", { class: r.rank === 1 ? "is-winner" : "" },
        h("span", { class: "f-rank" }, `${r.rank}${r.rank === 1 ? "er" : "e"}`),
        pawn(r.player.color),
        h("span", { class: "f-name" }, r.player.name),
        h("span", { class: "f-total" }, fmtScore(r.total))
      )
    )
  );
  $("#reopenGame").hidden = !(game.sheet.mode === "rounds" && game.rounds.length > 0);
}

$("#rematch").addEventListener("click", () => {
  const game = state.result;
  // La feuille d'origine si elle existe encore, sinon celle gardée avec la partie
  startGame(store.sheet(game.sheet.id) ?? game.sheet, game.players);
});

$("#newGame").addEventListener("click", () => {
  const game = state.result;
  state.setup.players = game.players.map((p) => ({ ...p }));
  state.setup.sheetId = game.sheet.id;
  state.result = null;
  renderPartie();
});

$("#reopenGame").addEventListener("click", () => {
  const game = state.result;
  store.deleteGame(game.id);
  const last = game.rounds.pop();
  game.draft = last.map(inputValue);
  game.status = "playing";
  game.endedAt = null;
  state.result = null;
  state.game = game;
  saveGame();
  renderPartie();
  updateWakeLock();
  toast("Partie reprise : corrigez la manche puis validez-la");
});

/* ==========================================================================
   Feuilles
   ========================================================================== */

function sheetCard(sheet) {
  return h("li", { class: "sheet-card" },
    h("div", { class: "sheet-text" },
      h("strong", {}, sheet.name),
      h("span", { class: "muted" }, describeSheet(sheet)),
      sheet.note ? h("span", { class: "note" }, sheet.note) : null
    ),
    h("div", { class: "row sheet-actions" },
      h("button", { class: "btn small primary", type: "button", dataset: { act: "play", id: sheet.id } }, icon("i-play"), "Jouer"),
      h("button", { class: "icon-btn plain", type: "button", dataset: { act: "dup", id: sheet.id }, "aria-label": `Dupliquer ${sheet.name}`, title: "Dupliquer" }, icon("i-copy")),
      sheet.builtin ? null : h("button", { class: "icon-btn plain", type: "button", dataset: { act: "edit", id: sheet.id }, "aria-label": `Modifier ${sheet.name}`, title: "Modifier" }, icon("i-edit"))
    )
  );
}

/** Feuilles prêtes à l'emploi rangées par famille, dans l'ordre de PRESET_GROUPS. */
function presetsByGroup(filter = () => true) {
  return PRESET_GROUPS
    .map((group) => ({ group, sheets: PRESETS.filter((s) => (s.group ?? "libre") === group.id && filter(s)) }))
    .filter((g) => g.sheets.length > 0);
}

/** Texte comparable : sans casse ni accents. */
const fold = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr-FR");

function renderSheets() {
  const q = fold($("#sheetSearch").value.trim());
  const groupLabel = (s) => PRESET_GROUPS.find((g) => g.id === s.group)?.label ?? "";
  const match = (s) => !q || fold(`${s.name} ${s.builtin ? groupLabel(s) : ""}`).includes(q);
  const custom = store.customSheets().filter(match);
  $("#customTitle").hidden = custom.length === 0;
  $("#customSheets").replaceChildren(...custom.map(sheetCard));
  const groups = presetsByGroup(match);
  $("#presetSheets").replaceChildren(...groups.flatMap(({ group, sheets }) => [
    h("h2", { class: "section-title" }, group.label),
    h("ul", { class: "sheets" }, sheets.map(sheetCard)),
  ]));
  $("#sheetSearchEmpty").hidden = custom.length > 0 || groups.length > 0;
}

$("#sheetSearch").addEventListener("input", renderSheets);

$("#view-feuilles").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const sheet = store.sheet(btn.dataset.id);
  if (!sheet) return;
  if (btn.dataset.act === "play") {
    if (state.game) {
      toast("Une partie est en cours : terminez-la ou abandonnez-la d’abord");
    } else {
      state.setup.sheetId = sheet.id;
      state.result = null;
    }
    location.hash = "#partie";
  }
  if (btn.dataset.act === "dup") openSheetEditor({ ...structuredClone(sheet), id: null, builtin: false, name: `${sheet.name} (variante)`.slice(0, 40) });
  if (btn.dataset.act === "edit") openSheetEditor(sheet);
});

/* ---------- Éditeur ---------- */

const sheetDialog = $("#sheetDialog");
let editing = null; // feuille en cours de modification (id null : nouvelle)

const radio = (name) => $(`input[name="${name}"]:checked`)?.value;
const setRadio = (name, value) => $$(`input[name="${name}"]`).forEach((r) => (r.checked = r.value === value));

function syncSheetForm() {
  const mode = radio("shMode");
  const end = radio("shEnd");
  $("#shRoundsOpts").hidden = mode !== "rounds";
  $("#shCatsOpts").hidden = mode !== "categories";
  $("#shEndValueWrap").hidden = end === "free";
  $("#lblEndValue").textContent = end === "rounds" ? "Nombre de manches" : "Score de fin";
  $("#shBonusFields").hidden = !$("#shBonus").checked;
  $("#sheetError").textContent = "";
}

function openSheetEditor(sheet) {
  editing = sheet ?? { id: null, name: "", mode: "rounds", winner: "high", end: { type: "free", value: 0 }, categories: [], bonus: null };
  $("#sheetDlgTitle").textContent = editing.id ? "Modifier la feuille" : "Nouvelle feuille";
  $("#shName").value = editing.name;
  setRadio("shMode", editing.mode);
  setRadio("shWinner", editing.winner);
  setRadio("shEnd", editing.end?.type ?? "free");
  $("#shEndValue").value = editing.end?.value || "";
  $("#shCats").value = (editing.categories ?? []).map((c) => c.label).join("\n");
  $("#shBonus").checked = !!editing.bonus;
  $("#shBonusCount").value = editing.bonus?.count ?? "";
  $("#shBonusThreshold").value = editing.bonus?.threshold ?? "";
  $("#shBonusPoints").value = editing.bonus?.points ?? "";
  $("#sheetDelete").hidden = !editing.id;
  syncSheetForm();
  sheetDialog.showModal();
  if (!editing.id) $("#shName").focus();
}

$("#newSheet").addEventListener("click", () => openSheetEditor(null));
$("#sheetForm").addEventListener("change", syncSheetForm);
sheetDialog.addEventListener("click", (e) => {
  if (e.target === sheetDialog || e.target.closest("[data-close]")) sheetDialog.close();
});

$("#sheetForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const mode = radio("shMode");
  try {
    const sheet = normalizeSheet({
      id: editing.id,
      name: $("#shName").value,
      mode,
      winner: radio("shWinner"),
      end: { type: radio("shEnd"), value: $("#shEndValue").value },
      categories: $("#shCats").value.split("\n").map((label) => ({ label })),
      bonus: mode === "categories" && $("#shBonus").checked
        ? { count: $("#shBonusCount").value, threshold: $("#shBonusThreshold").value, points: $("#shBonusPoints").value }
        : null,
    });
    store.saveSheet(sheet);
    sheetDialog.close();
    renderSheets();
    toast(editing.id ? "Feuille modifiée" : "Feuille créée");
  } catch (err) {
    $("#sheetError").textContent = err.message;
  }
});

$("#sheetDelete").addEventListener("click", () => {
  if (!editing?.id || !confirm(`Supprimer la feuille « ${editing.name} » ? Les parties déjà jouées restent dans l’historique.`)) return;
  store.deleteSheet(editing.id);
  if (state.setup.sheetId === editing.id) state.setup.sheetId = DEFAULT_SHEET_ID;
  sheetDialog.close();
  renderSheets();
  toast("Feuille supprimée");
});

/* ==========================================================================
   Historique
   ========================================================================== */

function renderHistory() {
  const history = store.history();
  $("#histoEmpty").hidden = history.length > 0;
  $("#histoContent").hidden = history.length === 0;
  $("#histoLede").textContent = history.length
    ? `${plural(history.length, "partie terminée", "parties terminées")} sur cet appareil.`
    : "Aucune partie terminée pour l’instant.";
  if (!history.length) return;

  $("#palmares tbody").replaceChildren(
    ...playerStats(history).slice(0, 20).map((s) =>
      h("tr", {},
        h("th", { scope: "row" }, s.name),
        h("td", {}, s.wins.toLocaleString("fr-FR")),
        h("td", {}, s.played.toLocaleString("fr-FR"))
      )
    )
  );

  $("#gamesList").replaceChildren(
    ...history.map((game) => {
      const rank = ranking(game);
      const top = rank.filter((r) => r.rank === 1);
      return h("li", { class: "game" },
        h("div", { class: "game-head" },
          h("div", {},
            h("strong", {}, game.sheet.name),
            h("span", { class: "muted small" }, dateFmt.format(game.endedAt))
          ),
          h("button", {
            class: "icon-btn plain", type: "button", dataset: { del: game.id },
            "aria-label": `Supprimer la partie de ${game.sheet.name} du ${dateFmt.format(game.endedAt)}`,
          }, icon("i-trash"))
        ),
        h("p", { class: "game-winner" },
          icon("i-crown", "crown"),
          `${listNames(top.map((r) => r.player.name))}, ${fmtScore(top[0].total)}`
        ),
        h("details", {},
          h("summary", {}, `Classement des ${plural(game.players.length, "joueur", "joueurs")}`),
          h("ol", { class: "final compact" },
            rank.map((r) =>
              h("li", {},
                h("span", { class: "f-rank" }, `${r.rank}${r.rank === 1 ? "er" : "e"}`),
                pawn(r.player.color),
                h("span", { class: "f-name" }, r.player.name),
                h("span", { class: "f-total" }, fmtScore(r.total))
              )
            )
          )
        )
      );
    })
  );
}

$("#gamesList").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-del]");
  if (!btn || !confirm("Supprimer cette partie de l’historique ?")) return;
  store.deleteGame(btn.dataset.del);
  renderHistory();
  toast("Partie supprimée");
});

$("#clearHistory").addEventListener("click", () => {
  if (!confirm("Effacer tout l’historique et le palmarès de cet appareil ?")) return;
  store.clearHistory();
  renderHistory();
  toast("Historique effacé");
});

/* ==========================================================================
   Écran allumé pendant la partie
   ========================================================================== */

let wakeLock = null;
async function updateWakeLock() {
  const want =
    store.prefs().keepAwake && !!state.game && currentView() === "partie" && document.visibilityState === "visible";
  try {
    if (want && !wakeLock && "wakeLock" in navigator) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => (wakeLock = null));
    } else if (!want && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {
    /* refusé (batterie faible, navigateur) : l'écran s'éteindra comme d'habitude */
  }
}
document.addEventListener("visibilitychange", updateWakeLock);

/* ==========================================================================
   Réglages
   ========================================================================== */

const settings = $("#settingsDialog");
$("#settingsBtn").addEventListener("click", () => {
  const p = store.prefs();
  $("#prefAwake").checked = p.keepAwake;
  $("#prefSound").checked = p.sound;
  settings.showModal();
});
settings.addEventListener("click", (e) => {
  if (e.target === settings || e.target.closest("[data-close]")) settings.close();
});

$("#prefAwake").addEventListener("change", (e) => {
  store.setPrefs({ keepAwake: e.target.checked });
  updateWakeLock();
});
$("#prefSound").addEventListener("change", (e) => {
  store.setPrefs({ sound: e.target.checked });
  feedback(e.target.checked, "round");
});

$("#exportBtn").addEventListener("click", () => {
  const data = store.exportBackup();
  if (!data.history.length && !data.sheets.length) {
    toast("Rien à exporter : ni feuille personnalisée, ni partie terminée");
    return;
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = h("a", { href: URL.createObjectURL(blob), download: `quigagne-sauvegarde-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("Sauvegarde exportée");
});

$("#importBtn").addEventListener("click", () => $("#importFile").click());
$("#importFile").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  try {
    const { sheets, games } = store.importBackup(JSON.parse(await file.text()));
    toast(sheets + games === 0
      ? "Rien de nouveau dans ce fichier"
      : `${plural(games, "partie", "parties")} et ${plural(sheets, "feuille", "feuilles")} ajoutées`);
    route();
  } catch (err) {
    toast(err instanceof SyntaxError ? "Ce fichier n’est pas une sauvegarde QuiGagne." : err.message);
  }
});

$("#wipeLocal").addEventListener("click", () => {
  if (!confirm("Tout effacer de cet appareil : réglages, feuilles, partie en cours et historique ?")) return;
  store.wipe();
  location.reload();
});

/* ==========================================================================
   Démarrage
   ========================================================================== */

route();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Service worker", err));
}
