/**
 * Core calculation logic for the print-material consumption calculator.
 *
 * Pure functions only — no DOM access — so the same file runs in the browser
 * (exposed as `window.KonsumsiCalc`) and in Node.js tests (via `require`).
 *
 * Units
 *   - material width, margin, gap, print sizes: centimetres (cm)
 *   - roll length: metres (m)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KonsumsiCalc = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Small tolerance so values like 150 / 10 don't floor to 14.999… → 14.
  const EPS = 1e-9;
  const CM_PER_M = 100;

  const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

  /**
   * Lay out one print size on a roll in a single orientation.
   *
   * @param {object} p
   * @param {number} p.materialWidth  usable roll width before margins (cm)
   * @param {number} p.rollLength     roll length (m)
   * @param {number} p.margin         unprintable edge on EACH side (cm)
   * @param {number} p.gap            cutting gap between prints (cm)
   * @param {number} p.acrossSize     print dimension running across the roll width (cm)
   * @param {number} p.alongSize      print dimension running along the roll length (cm)
   */
  function layout(p) {
    const W = num(p.materialWidth);
    const L = num(p.rollLength);
    const margin = num(p.margin);
    const gap = num(p.gap);
    const a = num(p.acrossSize);
    const b = num(p.alongSize);

    const usable = W - 2 * margin;
    // n prints across need n·a + (n−1)·gap ≤ usable  ⇔  n ≤ (usable + gap) / (a + gap)
    const across = usable > 0 && a > 0 ? Math.floor((usable + gap) / (a + gap) + EPS) : 0;

    const pitch = b > 0 ? b + gap : 0; // length consumed per row
    const rowsPerMeter = pitch > 0 ? CM_PER_M / pitch : 0; // average, continuous feed
    const rowsInOneMeter = pitch > 0 ? Math.floor((CM_PER_M + gap) / pitch + EPS) : 0; // whole rows in a 1 m cut
    const rowsPerRoll = pitch > 0 ? Math.floor((L * CM_PER_M + gap) / pitch + EPS) : 0;

    const pcsPerMeter = across * rowsPerMeter;
    const pcsInOneMeter = across * rowsInOneMeter;
    const pcsPerRoll = across * rowsPerRoll;

    const usedWidth = across > 0 ? across * a + (across - 1) * gap : 0;
    const leftoverWidth = Math.max(0, W - usedWidth);
    const efficiency = W > 0 && L > 0 ? (pcsPerRoll * a * b) / (W * L * CM_PER_M) : 0;

    return {
      acrossSize: a,
      alongSize: b,
      across,
      pitch,
      rowsPerMeter,
      rowsInOneMeter,
      rowsPerRoll,
      pcsPerMeter,
      pcsInOneMeter,
      pcsPerRoll,
      usedWidth,
      leftoverWidth,
      efficiency,
    };
  }

  /**
   * Evaluate both orientations and pick one.
   *
   * @param {object} input  { materialWidth, rollLength, margin, gap, printWidth, printLength }
   * @param {"auto"|"normal"|"rotated"} [orientation="auto"]
   *   normal  = print width runs across the roll width
   *   rotated = print length runs across the roll width (turned 90°)
   *   auto    = whichever gives more pieces per roll (normal wins ties)
   */
  function evaluate(input, orientation = "auto") {
    const base = {
      materialWidth: input.materialWidth,
      rollLength: input.rollLength,
      margin: input.margin,
      gap: input.gap,
    };
    const normal = layout({ ...base, acrossSize: input.printWidth, alongSize: input.printLength });
    const rotated = layout({ ...base, acrossSize: input.printLength, alongSize: input.printWidth });

    let best = null;
    if (rotated.pcsPerRoll > normal.pcsPerRoll) best = "rotated";
    else if (normal.pcsPerRoll > rotated.pcsPerRoll) best = "normal";

    const chosenKey =
      orientation === "normal" || orientation === "rotated" ? orientation : best || "normal";
    const chosen = chosenKey === "rotated" ? rotated : normal;
    const other = chosenKey === "rotated" ? normal : rotated;

    return { normal, rotated, best, chosenKey, chosen, other };
  }

  /**
   * Material needed for an order.
   *
   * @param {number} pcsPerMeter  average pieces per metre
   * @param {number} quantity     pieces ordered
   * @param {number} rejectPct    extra allowance for rejects (%)
   * @param {number} rollLength   roll length (m)
   */
  function orderRequirement(pcsPerMeter, quantity, rejectPct, rollLength) {
    const qty = num(quantity);
    const reject = num(rejectPct);
    const L = num(rollLength);
    const quantityWithReject = qty * (1 + reject / 100);
    const meters = pcsPerMeter > 0 ? quantityWithReject / pcsPerMeter : NaN;
    const rolls = L > 0 && Number.isFinite(meters) ? meters / L : NaN;
    const rollsToPrepare = Number.isFinite(rolls) ? Math.ceil(rolls - EPS) : NaN;
    return {
      quantity: qty,
      quantityWithReject,
      piecesToPrint: Math.ceil(quantityWithReject - EPS),
      meters,
      rolls,
      rollsToPrepare,
    };
  }

  /** Human-readable validation problems, or [] when the input is usable. */
  function validate(input, chosen) {
    const errors = [];
    if (!(input.materialWidth > 0) || !(input.printWidth > 0) || !(input.printLength > 0)) {
      errors.push("missing");
    } else if (2 * (input.margin || 0) >= input.materialWidth) {
      errors.push("margin");
    } else if (chosen && chosen.across === 0) {
      errors.push("too-wide");
    }
    return errors;
  }

  return { layout, evaluate, orderRequirement, validate };
});
