import { test } from "node:test";
import assert from "node:assert/strict";
import { importedRecipeSchema, prepareImported, safeRecipeName } from "./imported";

const none = { learned: new Map<string, string>(), taken: new Set<string>() };
const recipe = (over: object = {}) =>
  importedRecipeSchema.parse({
    name: "🍪 Cookie dough blended oats",
    servings: 1,
    lang: "en",
    ingredients: [
      { name: "chickpeas", qty: 80, unit: "g", category: "pantry" },
      { name: "frozen cauliflower", qty: 100, unit: "G", category: "frozen" },
      { name: "dates", qty: 2, unit: null, category: "pantry" },
      { name: "plant milk", qty: 80, unit: "millilitre", category: "drinks" },
      { name: "vanilla extract", qty: 1, unit: "tsp", category: "pantry" },
      { name: "salt", qty: null, unit: null, category: "pantry" },
    ],
    steps: ["1. Blend everything.", "", "Chill 20 minutes."],
    ...over,
  });

test("a normal import: names, units, aisles and steps cleaned", () => {
  const r = prepareImported(recipe(), none)!;
  assert.equal(r.name, "🍪 Cookie dough blended oats");
  assert.equal(r.normalizedName, "cookie dough blended oat");
  assert.equal(r.servings, 1);
  assert.deepEqual(r.steps, ["Blend everything.", "Chill 20 minutes."]);
  assert.deepEqual(
    r.ingredients.map((g) => [g.name, g.qty, g.unit, g.categoryKey]),
    [
      ["chickpeas", 80, "g", "pantry"],
      ["frozen cauliflower", 100, "g", "frozen"],
      ["dates", 2, null, "pantry"], // the dictionary has no idea → Claude's aisle
      ["plant milk", 80, "ml", "dairy"], // the dictionary knows → it wins over "drinks"
      ["vanilla extract", 1, "tsp", "pantry"],
      ["salt", null, null, "pantry"],
    ],
  );
});

test("the owner's learned aisle wins over everything", () => {
  const learned = new Map([["date", "produce"]]);
  const r = prepareImported(recipe(), { learned, taken: new Set() })!;
  assert.equal(r.ingredients.find((g) => g.name === "dates")!.categoryKey, "produce");
});

test("junk amounts, units and aisles are dropped, never stored", () => {
  const r = prepareImported(
    recipe({
      ingredients: [
        { name: "flour", qty: -5, unit: "g", category: "pantry" },
        { name: "sugar", qty: Number.MAX_VALUE, unit: "g" },
        { name: "eggs", qty: 2, unit: "x", category: "DROP TABLE" },
        { name: "  ", qty: 1, unit: "g" },
        { name: "mystery powder", qty: 3, unit: "a-very-long-made-up-unit-name", category: "nonsense" },
      ],
    }),
    none,
  )!;
  assert.deepEqual(
    r.ingredients.map((g) => [g.name, g.qty, g.unit, g.categoryKey]),
    [
      ["flour", null, null, "pantry"],
      ["sugar", null, null, "pantry"],
      ["eggs", 2, null, "dairy"],
      ["mystery powder", 3, "a-very-long-made-up-", "other"],
    ],
  );
});

test("not a recipe: no name or no ingredients", () => {
  assert.equal(prepareImported(recipe({ ingredients: [] }), none), null);
  assert.equal(prepareImported(recipe({ name: "🍪🍪" }), none), null);
  assert.equal(prepareImported(recipe({ ingredients: [{ name: "!!!" }] }), none), null);
});

test("servings are clamped to 1–50", () => {
  assert.equal(prepareImported(recipe({ servings: 0 }), none)!.servings, 1);
  assert.equal(prepareImported(recipe({ servings: 4.4 }), none)!.servings, 4);
  assert.equal(prepareImported(recipe({ servings: 999 }), none)!.servings, 50);
  assert.equal(prepareImported(recipe({ servings: undefined }), none)!.servings, 1);
});

test("a name must not take over a shopping word or another recipe", () => {
  // "salsa" is something you buy: typing it must still add the item, not expand a recipe
  assert.deepEqual(safeRecipeName("🌶️ Salsa", new Set(), "en"), { name: "🌶️ Salsa (recipe)", normalizedName: "salsa recipe" });
  assert.deepEqual(safeRecipeName("Arroz", new Set(), "pt-PT"), { name: "Arroz (receita)", normalizedName: "arroz receita" });
  // an unknown single word is nobody's shopping word
  assert.deepEqual(safeRecipeName("Shakshuka", new Set()), { name: "Shakshuka", normalizedName: "shakshuka" });
  // same name as a recipe you already have → numbered
  assert.deepEqual(safeRecipeName("🍕 Pizza night", new Set(["pizza night", "pizza night 2"])), {
    name: "🍕 Pizza night 3",
    normalizedName: "pizza night 3",
  });
});

test("oversized payloads are refused by the schema", () => {
  assert.equal(importedRecipeSchema.safeParse({ name: "x".repeat(301), ingredients: [], steps: [] }).success, false);
  assert.equal(
    importedRecipeSchema.safeParse({ name: "x", ingredients: Array.from({ length: 81 }, () => ({ name: "a" })), steps: [] }).success,
    false,
  );
  assert.equal(importedRecipeSchema.safeParse({ name: "x", ingredients: [], steps: ["y".repeat(2001)] }).success, false);
});
