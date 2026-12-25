"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Trash2, TriangleAlert } from "lucide-react";
import { parseInput, categorize } from "@/lib/parse";
import { CATEGORIES } from "@/lib/categories";
import { createRecipe, deleteRecipe, updateRecipe } from "@/lib/actions/recipes";
import { newId } from "@/lib/ids";
import { categoryLabel } from "@/lib/i18n/strings";
import { parseSteps, stepsText } from "@/lib/recipes/steps";
import { cleanSourceUrl } from "@/lib/recipes/link";
import { useLang, useT } from "./LangProvider";
import { PeopleStepper } from "./PeopleStepper";

type Ingredient = {
  name: string;
  qty: number | null;
  unit: string | null;
  categoryKey: string;
};
type Row = Ingredient & { key: string };
type Initial = {
  id: string;
  name: string;
  servings: number;
  steps: string[];
  sourceUrl: string | null;
  ingredients: Ingredient[];
};

export function RecipeForm({ initial }: { initial?: Initial }) {
  const router = useRouter();
  const tr = useT();
  const lang = useLang();
  const [name, setName] = useState(initial?.name ?? "");
  const [servings, setServings] = useState(initial?.servings ?? 2);
  // Deleting a recipe asks first (2026-11-19): this is the ONLY place a recipe can be deleted.
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [rows, setRows] = useState<Row[]>(
    () => (initial?.ingredients ?? []).map((g, i) => ({ key: `init-${i}`, ...g })),
  );
  const [quick, setQuick] = useState("");
  // Steps are one text box, one step per line: quick to type and to paste a whole method into.
  const [steps, setSteps] = useState(() => stepsText(initial?.steps ?? []));
  const [link, setLink] = useState(initial?.sourceUrl ?? "");
  // Editing goes back to the recipe you came from; a new one back to the list.
  const back = initial ? `/recipes/${initial.id}` : "/recipes";
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function addFromQuick() {
    const parsed = parseInput(quick);
    if (parsed.length === 0) return;
    setRows((prev) => [
      ...prev,
      ...parsed.map((p) => ({
        key: newId(), // crypto.randomUUID() is missing on plain-http LAN pages
        name: p.name,
        qty: p.qty,
        unit: p.unit,
        categoryKey: categorize(p.name),
      })),
    ]);
    setQuick("");
  }

  function patch(key: string, next: Partial<Row>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...next } : r)));
  }
  function remove(key: string) {
    setRows((prev) => prev.filter((r) => r.key !== key));
  }

  function save() {
    setError(null);
    if (!name.trim()) {
      setError(tr("giveRecipeName"));
      return;
    }
    const ingredients = rows
      .map((r) => ({
        name: r.name.trim(),
        qty: r.qty,
        unit: r.unit?.trim() || null,
        categoryKey: r.categoryKey,
      }))
      .filter((r) => r.name.length > 0);
    const sourceUrl = link.trim() ? cleanSourceUrl(link) : null;
    if (link.trim() && !sourceUrl) {
      setError(tr("badLink"));
      return;
    }
    const recipe = { name: name.trim(), servings, ingredients, steps: parseSteps(steps), sourceUrl };

    startTransition(async () => {
      try {
        if (initial) await updateRecipe({ id: initial.id, ...recipe });
        else await createRecipe(recipe);
        router.push(back);
        router.refresh();
      } catch {
        setError(tr("couldNotSave"));
      }
    });
  }

  function onDelete() {
    if (!initial) return;
    startTransition(async () => {
      await deleteRecipe({ id: initial.id });
      router.push("/recipes");
      router.refresh();
    });
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => router.push(back)}
          aria-label={tr(initial ? "cancel" : "backToRecipes")}
          className="grid size-11 place-items-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-fg"
        >
          <ArrowLeft className="size-5" />
        </button>
        <h1 className="text-xl font-semibold tracking-tight">
          {initial ? tr("editRecipe") : tr("newRecipe")}
        </h1>
      </div>

      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={tr("recipeNamePlaceholder")}
        aria-label={tr("recipeName")}
        className="h-12 rounded-2xl border border-hairline bg-surface px-4 text-base font-medium text-fg outline-none focus:border-brand"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-hairline bg-surface p-1.5 pl-4">
        <span className="text-sm font-medium">{tr("recipeServes")}</span>
        <PeopleStepper value={servings} onChange={setServings} disabled={pending} />
      </div>

      <div className="flex items-center gap-2 rounded-2xl border border-hairline bg-surface p-1.5">
        <input
          value={quick}
          onChange={(e) => setQuick(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addFromQuick();
            }
          }}
          placeholder={tr("addIngredientsPlaceholder")}
          aria-label={tr("addIngredients")}
          className="min-w-0 flex-1 bg-transparent px-3 py-2 text-fg outline-none placeholder:text-muted"
        />
        <button
          type="button"
          onClick={addFromQuick}
          aria-label={tr("addIngredients")}
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-2 text-fg transition-colors hover:bg-hairline"
        >
          <Plus className="size-5" strokeWidth={2.6} />
        </button>
      </div>

      {rows.length > 0 && (
        <ul className="flex flex-col gap-2">
          {rows.map((row) => (
            <li
              key={row.key}
              className="flex flex-col gap-2 rounded-2xl border border-hairline bg-surface p-3"
            >
              <div className="flex items-center gap-2">
                <input
                  value={row.name}
                  onChange={(e) => patch(row.key, { name: e.target.value })}
                  placeholder={tr("ingredient")}
                  aria-label={tr("ingredient")}
                  className="min-w-0 flex-1 bg-transparent text-base font-medium text-fg outline-none"
                />
                <button
                  type="button"
                  onClick={() => remove(row.key)}
                  aria-label={`${tr("remove")} ${row.name || tr("ingredient")}`}
                  className="grid size-11 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-over/10 hover:text-over"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  inputMode="decimal"
                  value={row.qty ?? ""}
                  onChange={(e) => {
                    const v = e.target.value.replace(",", ".");
                    patch(row.key, { qty: v === "" ? null : Number(v) });
                  }}
                  placeholder={tr("qtyShort")}
                  aria-label={tr("quantity")}
                  className="h-11 w-16 rounded-lg border border-hairline bg-bg px-2 text-base text-fg outline-none focus:border-brand"
                />
                <input
                  value={row.unit ?? ""}
                  onChange={(e) => patch(row.key, { unit: e.target.value || null })}
                  placeholder={tr("unit")}
                  aria-label={tr("unit")}
                  className="h-11 w-20 rounded-lg border border-hairline bg-bg px-2 text-base text-fg outline-none focus:border-brand"
                />
                <select
                  value={row.categoryKey}
                  onChange={(e) => patch(row.key, { categoryKey: e.target.value })}
                  aria-label={tr("aisle")}
                  className="h-11 min-w-0 flex-1 rounded-lg border border-hairline bg-bg px-2 text-base text-fg outline-none focus:border-brand"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {categoryLabel(lang, c.key, c.label)}
                    </option>
                  ))}
                </select>
              </div>
            </li>
          ))}
        </ul>
      )}

      <textarea
        value={steps}
        onChange={(e) => setSteps(e.target.value)}
        placeholder={tr("stepsPlaceholder")}
        aria-label={tr("stepsTitle")}
        rows={6}
        className="min-h-36 resize-y rounded-2xl border border-hairline bg-surface px-4 py-3 text-base leading-snug text-fg outline-none placeholder:text-muted focus:border-brand"
      />

      <input
        value={link}
        onChange={(e) => setLink(e.target.value)}
        placeholder={tr("sourceLinkPlaceholder")}
        aria-label={tr("sourceLink")}
        inputMode="url"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="h-12 rounded-2xl border border-hairline bg-surface px-4 text-base text-fg outline-none placeholder:text-muted focus:border-brand"
      />

      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-medium text-over">
          <TriangleAlert className="size-4 shrink-0" aria-hidden />
          {error}
        </p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="h-12 flex-1 rounded-2xl bg-brand text-base font-semibold text-on-brand transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {pending ? tr("saving") : initial ? tr("saveChanges") : tr("createRecipe")}
        </button>
        {initial && (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            disabled={pending}
            aria-label={tr("deleteRecipe")}
            className="grid size-12 shrink-0 place-items-center rounded-2xl border border-hairline text-over transition-colors hover:bg-over/10 disabled:opacity-60"
          >
            <Trash2 className="size-5" />
          </button>
        )}
      </div>
      {initial && confirmDelete && (
        <div className="rounded-3xl border border-over/40 bg-surface p-4" role="alertdialog" aria-label={tr("deleteRecipeAsk")}>
          <p className="text-[15px] font-semibold">{tr("deleteRecipeAsk")}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setConfirmDelete(false)} className="min-h-11 rounded-2xl border border-hairline text-[15px]">{tr("cancel")}</button>
            <button type="button" onClick={onDelete} disabled={pending}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-over text-[15px] font-semibold text-white disabled:opacity-60">
              <Trash2 className="size-4" /> {tr("deleteRecipeYes")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
