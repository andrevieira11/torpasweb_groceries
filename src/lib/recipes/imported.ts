import { z } from "zod";
import { CATEGORY_KEYS, FALLBACK_CATEGORY } from "@/lib/categories";
import { categorize, cleanDisplayName, getUnitMeta, normalizeName } from "@/lib/parse";
import { cleanSteps } from "./steps";

/**
 * What the host worker posts back for a video it could read: a recipe as Claude wrote it down.
 * Nothing here is trusted — the text started as a stranger's caption — so the shape is checked
 * loosely (sizes only) and prepareImported() below cleans every field before it is stored.
 */
export const importedRecipeSchema = z.object({
  name: z.string().min(1).max(300),
  servings: z.number().optional(),
  /** Language the recipe is written in ("en", "pt", …): only picks the word in safeRecipeName. */
  lang: z.string().max(12).optional(),
  ingredients: z
    .array(
      z.object({
        name: z.string().max(300),
        qty: z.number().nullable().optional(),
        unit: z.string().max(60).nullable().optional(),
        category: z.string().max(40).nullable().optional(),
      }),
    )
    .max(80),
  steps: z.array(z.string().max(2000)).max(80),
});
export type ImportedRecipe = z.infer<typeof importedRecipeSchema>;

export const MAX_IMPORT_INGREDIENTS = 60;

export type PreparedRecipe = {
  name: string;
  normalizedName: string;
  servings: number;
  steps: string[];
  ingredients: {
    name: string;
    normalizedName: string;
    qty: number | null;
    unit: string | null;
    categoryKey: string;
  }[];
};

/**
 * A recipe's name decides what "add <name>" in the add box (or by Siri) expands to, so an
 * imported one must not take over a word you shop with: a recipe called "Salsa" would turn
 * typing "salsa" into a dish. One-word names the aisle dictionary knows get "(recipe)" added;
 * a name another recipe already has gets a number.
 */
export function safeRecipeName(raw: string, taken: ReadonlySet<string>, lang?: string) {
  let name = cleanDisplayName(raw).slice(0, 100).trim();
  let norm = normalizeName(name);
  if (norm && !norm.includes(" ") && categorize(norm) !== FALLBACK_CATEGORY) {
    name = `${name} (${lang?.toLowerCase().startsWith("pt") ? "receita" : "recipe"})`;
    norm = normalizeName(name);
  }
  const base = name;
  for (let n = 2; taken.has(norm) && n < 50; n++) {
    name = `${base} ${n}`;
    norm = normalizeName(name);
  }
  return { name, normalizedName: norm };
}

/**
 * Imported recipe → rows ready to store, or null when it is not a usable recipe (no name, or no
 * ingredient left after cleaning). `learned` = the owner's own aisle rules (they win, as
 * everywhere); the aisle Claude suggested is only used where the dictionary has no idea.
 */
export function prepareImported(
  input: ImportedRecipe,
  ctx: { learned: Map<string, string>; taken: ReadonlySet<string> },
): PreparedRecipe | null {
  const { name, normalizedName } = safeRecipeName(input.name, ctx.taken, input.lang);
  if (!normalizedName) return null;

  const ingredients: PreparedRecipe["ingredients"] = [];
  for (const g of input.ingredients) {
    const display = cleanDisplayName(g.name).slice(0, 120).trim();
    const norm = normalizeName(display);
    if (!norm) continue;
    const qty = typeof g.qty === "number" && Number.isFinite(g.qty) && g.qty > 0 && g.qty <= 100_000 ? g.qty : null;
    const rawUnit = qty == null ? "" : (g.unit ?? "").trim().toLowerCase().slice(0, 20);
    const meta = rawUnit ? getUnitMeta(rawUnit) : null;
    // "×" units are just counts here: 2 eggs is qty 2 with no unit, like everywhere else.
    const unit = !rawUnit || meta?.group === "count" ? null : (meta?.canonical ?? rawUnit);
    const known = categorize(display, ctx.learned);
    const suggested = (g.category ?? "").trim().toLowerCase();
    const categoryKey =
      known !== FALLBACK_CATEGORY ? known : CATEGORY_KEYS.includes(suggested) ? suggested : FALLBACK_CATEGORY;
    ingredients.push({ name: display, normalizedName: norm, qty, unit, categoryKey });
    if (ingredients.length >= MAX_IMPORT_INGREDIENTS) break;
  }
  if (ingredients.length === 0) return null;

  const servings = Math.min(50, Math.max(1, Math.round(input.servings ?? 0) || 1));
  return { name, normalizedName, servings, steps: cleanSteps(input.steps), ingredients };
}
