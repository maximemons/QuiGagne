/**
 * QuiGagne — effets : son, vibration, totaux qui défilent, pions qui avancent.
 * Tout est décoratif : les scores sont déjà calculés dans score-core.js.
 * Rien ne bouge si le système demande moins d'animations.
 */
import { fmtScore } from "./score-core.js";

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Son et vibration ---------- */

let audio = null;
function tone(freq, duration = 0.08, type = "triangle", gain = 0.06, delay = 0) {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g).connect(audio.destination);
    osc.start(t0);
    osc.stop(t0 + duration);
  } catch {
    /* audio indisponible : on ignore */
  }
}

/**
 * kind : "round" (manche validée, un pion qui tombe sur la table),
 *        "win" (fin de partie, petite fanfare), "tap" (geste simple).
 */
export function feedback(enabled, kind = "tap") {
  if (!enabled) return;
  if (kind === "round") {
    navigator.vibrate?.([10, 40, 14]);
    tone(330, 0.05);
    tone(495, 0.09, "sine", 0.06, 0.07);
  } else if (kind === "win") {
    navigator.vibrate?.([20, 60, 20, 60, 40]);
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, "triangle", 0.07, i * 0.12));
  } else {
    navigator.vibrate?.(8);
    tone(600, 0.04, "sine", 0.04);
  }
}

/* ---------- Totaux ---------- */

/** Fait défiler un total jusqu'à sa nouvelle valeur. */
export function rollNumber(el, to) {
  const from = Number(el.dataset.value ?? to);
  el.dataset.value = to;
  if (reducedMotion() || from === to || !Number.isInteger(from) || !Number.isInteger(to)) {
    el.textContent = fmtScore(to);
    return;
  }
  const start = performance.now();
  const duration = Math.min(700, 250 + Math.abs(to - from) * 6);
  const step = (now) => {
    const k = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - k, 3);
    el.textContent = fmtScore(Math.round(from + (to - from) * eased));
    if (k < 1 && el.dataset.value == to) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Petit saut d'un pion quand il change de place. */
export function hop(el) {
  if (reducedMotion()) return;
  el.classList.remove("hop");
  void el.offsetWidth; // relance l'animation
  el.classList.add("hop");
}
