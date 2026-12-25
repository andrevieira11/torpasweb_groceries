import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_STEPS, MAX_STEP_LENGTH, cleanSteps, parseSteps, stepsText } from "./steps";

test("one step per line, empty lines dropped", () => {
  assert.deepEqual(parseSteps("Blend it all.\n\n  Pour into a bowl.  \r\nChill 20 minutes."), [
    "Blend it all.",
    "Pour into a bowl.",
    "Chill 20 minutes.",
  ]);
  assert.deepEqual(parseSteps("   \n\n"), []);
});

test("pasted numbering and bullets are dropped", () => {
  assert.deepEqual(
    parseSteps("1. Blend\n2) Pour\n3: Chill\nStep 4: Eat\nPasso 5 - Lavar\n6 - Arrumar\n7️⃣ Dormir\n- Mix\n• Stir"),
    ["Blend", "Pour", "Chill", "Eat", "Lavar", "Arrumar", "Dormir", "Mix", "Stir"],
  );
});

test("a step that starts with an amount keeps it", () => {
  assert.deepEqual(parseSteps("2 eggs go in first\n180 °C for 20 minutes\n10-12 minutes in the oven"), [
    "2 eggs go in first",
    "180 °C for 20 minutes",
    "10-12 minutes in the oven",
  ]);
});

test("limits: step length and number of steps", () => {
  assert.equal(cleanSteps(["x".repeat(MAX_STEP_LENGTH + 50)])[0].length, MAX_STEP_LENGTH);
  assert.equal(cleanSteps(Array.from({ length: MAX_STEPS + 5 }, (_, i) => `do ${i}`)).length, MAX_STEPS);
});

test("text round trip", () => {
  const steps = ["Blend", "Pour", "Chill"];
  assert.deepEqual(parseSteps(stepsText(steps)), steps);
});
