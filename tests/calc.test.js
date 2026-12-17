const test = require("node:test");
const assert = require("node:assert/strict");
const { layout, evaluate, orderRequirement, validate } = require("../assets/js/calc.js");

const close = (actual, expected, eps = 1e-9) =>
  assert.ok(Math.abs(actual - expected) < eps, `expected ${actual} ≈ ${expected}`);

const example = {
  materialWidth: 150,
  rollLength: 50,
  margin: 0,
  gap: 0,
  printWidth: 20,
  printLength: 10,
};

test("example from the guide: 150 cm × 50 m roll, 20 × 10 cm print", () => {
  const r = evaluate(example);
  // Normal: 20 cm across → 7 across, 10 rows/m
  assert.equal(r.normal.across, 7);
  assert.equal(r.normal.pcsPerMeter, 70);
  assert.equal(r.normal.pcsPerRoll, 3500);
  // Rotated: 10 cm across → 15 across, 5 rows/m
  assert.equal(r.rotated.across, 15);
  assert.equal(r.rotated.pcsPerMeter, 75);
  assert.equal(r.rotated.pcsPerRoll, 3750);
  close(r.rotated.efficiency, 1);
  close(r.normal.efficiency, 3500 * 200 / (150 * 5000));
});

test("auto orientation picks the layout with more pieces per roll", () => {
  const r = evaluate(example, "auto");
  assert.equal(r.best, "rotated");
  assert.equal(r.chosenKey, "rotated");
  assert.equal(r.chosen.pcsPerRoll, 3750);
  assert.equal(r.other.pcsPerRoll, 3500);
});

test("forced orientation is respected even when it is worse", () => {
  const r = evaluate(example, "normal");
  assert.equal(r.chosenKey, "normal");
  assert.equal(r.chosen.pcsPerRoll, 3500);
  assert.equal(r.best, "rotated");
});

test("square prints tie: best is null and auto falls back to normal", () => {
  const r = evaluate({ ...example, printWidth: 10, printLength: 10 });
  assert.equal(r.best, null);
  assert.equal(r.chosenKey, "normal");
});

test("gap is only counted between prints, not after the last one", () => {
  // 3 × 30 cm + 2 × 5 cm gap = 100 cm exactly
  const r = layout({ materialWidth: 100, rollLength: 1, margin: 0, gap: 5, acrossSize: 30, alongSize: 10 });
  assert.equal(r.across, 3);
  assert.equal(r.usedWidth, 100);
  assert.equal(r.leftoverWidth, 0);
  // pitch 15 cm: 7 whole rows fit in 1 m (7×10 + 6×5 = 100)
  assert.equal(r.pitch, 15);
  assert.equal(r.rowsInOneMeter, 7);
  assert.equal(r.rowsPerRoll, 7);
  close(r.rowsPerMeter, 100 / 15);
});

test("margin is removed from both edges", () => {
  const r = layout({ materialWidth: 100, rollLength: 10, margin: 5, gap: 0, acrossSize: 30, alongSize: 10 });
  assert.equal(r.across, 3); // usable 90 cm
  assert.equal(r.leftoverWidth, 10);
});

test("floating-point edge cases do not lose a piece", () => {
  // 30 / 0.1 = 299.99999999999994 in IEEE-754
  const r = layout({ materialWidth: 30, rollLength: 1, margin: 0, gap: 0, acrossSize: 0.1, alongSize: 10 });
  assert.equal(r.across, 300);
});

test("print wider than the material does not fit", () => {
  const r = evaluate({ ...example, printWidth: 200, printLength: 160 });
  assert.equal(r.chosen.across, 0);
  assert.equal(r.chosen.pcsPerRoll, 0);
  assert.deepEqual(validate({ ...example, printWidth: 200, printLength: 160 }, r.chosen), ["too-wide"]);
});

test("invalid / negative input is treated as zero", () => {
  const r = layout({ materialWidth: -150, rollLength: NaN, margin: -2, gap: -1, acrossSize: 10, alongSize: 10 });
  assert.equal(r.across, 0);
  assert.equal(r.pcsPerRoll, 0);
  assert.equal(r.efficiency, 0);
});

test("validate reports missing sizes and oversized margins", () => {
  assert.deepEqual(validate({ ...example, materialWidth: 0 }), ["missing"]);
  assert.deepEqual(validate({ ...example, printLength: 0 }), ["missing"]);
  assert.deepEqual(validate({ ...example, margin: 75 }), ["margin"]);
  assert.deepEqual(validate(example, evaluate(example).chosen), []);
});

test("order requirement without reject allowance", () => {
  const o = orderRequirement(75, 1000, 0, 50);
  close(o.meters, 1000 / 75);
  close(o.rolls, 1000 / 75 / 50);
  assert.equal(o.rollsToPrepare, 1);
  assert.equal(o.piecesToPrint, 1000);
});

test("order requirement with reject allowance", () => {
  const o = orderRequirement(75, 1000, 10, 50);
  close(o.quantityWithReject, 1100);
  assert.equal(o.piecesToPrint, 1100);
  close(o.meters, 1100 / 75);
});

test("rolls to prepare rounds up, but not when it is an exact number", () => {
  assert.equal(orderRequirement(75, 3750, 0, 50).rollsToPrepare, 1);
  assert.equal(orderRequirement(75, 3751, 0, 50).rollsToPrepare, 2);
});

test("order requirement is NaN when nothing fits", () => {
  const o = orderRequirement(0, 1000, 0, 50);
  assert.ok(Number.isNaN(o.meters));
  assert.ok(Number.isNaN(o.rollsToPrepare));
});
