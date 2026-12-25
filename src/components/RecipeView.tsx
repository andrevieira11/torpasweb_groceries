"use client";

import Link from "next/link";
import { useEffect, useState, ViewTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Check, ExternalLink, Pencil, Play, Plus, Users } from "lucide-react";
import { formatQuantity } from "@/lib/quantity";
import { linkHost } from "@/lib/recipes/link";
import { fill, peopleCount } from "@/lib/i18n/strings";
import { DishAgain, DishAsk, DishButton, useAddDish } from "./AddDish";
import { useLang, useT } from "./LangProvider";

type Ingredient = { name: string; qty: number | null; unit: string | null };

/**
 * A recipe to cook from: what goes in (tap an ingredient when it is out on the counter) and the
 * steps in order (tap a step when it is done; the next one stands out). Ticks live on this screen
 * only — they are where you are in tonight's cooking, not something to keep. The screen stays
 * awake while the page is open. Edit (and delete, inside it) is the pencil at the top.
 */
export function RecipeView({
  recipe,
  ingredients,
  dishId,
}: {
  recipe: { id: string; name: string; servings: number; steps: string[]; sourceUrl: string | null };
  ingredients: Ingredient[];
  dishId: string | null;
}) {
  const tr = useT();
  const lang = useLang();
  const dish = useAddDish({ id: recipe.id, servings: recipe.servings, dishId });
  const [out, setOut] = useState<ReadonlySet<number>>(() => new Set());
  const [done, setDone] = useState<ReadonlySet<number>>(() => new Set());
  useScreenAwake();

  const now = recipe.steps.findIndex((_, i) => !done.has(i));
  const host = recipe.sourceUrl ? linkHost(recipe.sourceUrl) : "";

  return (
    <ViewTransition name={`recipe-${recipe.id}`} share="recipe-morph" default="none">
      <section className="recipe-page flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <div className="-ml-2 flex items-center justify-between gap-2">
            <Link
              href="/recipes"
              aria-label={tr("backToRecipes")}
              className="grid size-11 place-items-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            >
              <ArrowLeft className="size-5" />
            </Link>
            <Link
              href={`/recipes/${recipe.id}/edit`}
              className="flex min-h-11 items-center gap-1.5 rounded-full border border-hairline bg-surface px-3.5 text-sm font-semibold text-fg transition-colors hover:bg-surface-2"
            >
              <Pencil className="size-4" aria-hidden />
              {tr("edit")}
            </Link>
          </div>
          <h1 className="break-words text-2xl font-semibold leading-tight tracking-tight">{recipe.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="flex items-center gap-1.5 text-sm font-medium text-muted">
              <Users className="size-4" aria-hidden />
              {peopleCount(lang, recipe.servings)}
            </span>
            {recipe.sourceUrl && (
              <a
                href={recipe.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 items-center gap-1.5 rounded-full border border-hairline bg-surface px-3.5 text-sm font-semibold text-fg transition-colors hover:bg-surface-2"
              >
                <Play className="size-4" aria-hidden />
                {tr("seeOriginal")}
                {host && <span className="max-w-[9rem] truncate font-normal text-muted">· {host}</span>}
                <ExternalLink className="size-3.5 text-muted" aria-hidden />
              </a>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex min-h-11 items-center justify-between gap-2">
            <h2 className="text-base font-semibold">
              {tr("ingredientsTitle")} <span className="font-normal text-muted">· {ingredients.length}</span>
            </h2>
            {ingredients.length > 0 && <DishButton dish={dish} name={recipe.name} />}
          </div>
          {dish.asking && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-hairline bg-surface p-2 pl-3">
              <DishAsk dish={dish} />
            </div>
          )}
          {ingredients.length > 0 && (
            <ul className="divide-y divide-hairline overflow-hidden rounded-2xl border border-hairline bg-surface">
              {ingredients.map((g, i) => {
                const on = out.has(i);
                return (
                  <li key={i}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setOut((s) => flip(s, i))}
                      className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left"
                    >
                      <Tick on={on} />
                      <span
                        className={`w-[4.25rem] shrink-0 text-right text-[15px] font-semibold tabular-nums ${on ? "text-muted" : ""}`}
                      >
                        {formatQuantity(g.qty, g.unit)}
                      </span>
                      <span className={`min-w-0 flex-1 break-words text-[15px] ${on ? "text-muted line-through" : ""}`}>
                        {g.name}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {dish.dishId && !dish.asking && <DishAgain dish={dish} />}
        </div>

        <div className="flex flex-col gap-2">
          <h2 className="text-base font-semibold">
            {tr("stepsTitle")}
            {recipe.steps.length > 0 && <span className="font-normal text-muted"> · {recipe.steps.length}</span>}
          </h2>
          {recipe.steps.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-hairline px-4 py-6 text-center">
              <p className="text-sm text-muted">{tr("noStepsYet")}</p>
              <Link
                href={`/recipes/${recipe.id}/edit`}
                className="flex min-h-11 items-center gap-1.5 rounded-full border border-hairline bg-surface px-4 text-sm font-semibold transition-colors hover:bg-surface-2"
              >
                <Plus className="size-4" strokeWidth={2.6} aria-hidden />
                {tr("addSteps")}
              </Link>
            </div>
          ) : (
            <ol className="flex flex-col gap-2">
              {recipe.steps.map((step, i) => {
                const isDone = done.has(i);
                const isNow = i === now;
                return (
                  <li key={i}>
                    <button
                      type="button"
                      aria-pressed={isDone}
                      aria-current={isNow ? "step" : undefined}
                      aria-label={`${fill(tr(isDone ? "stepDone" : "stepN"), { n: i + 1 })}. ${step}`}
                      onClick={() => setDone((s) => flip(s, i))}
                      className={`flex w-full items-start gap-3 rounded-2xl border-2 bg-surface p-3 text-left transition-[border-color,opacity] ${
                        isNow ? "border-fg" : "border-hairline"
                      } ${isDone ? "opacity-55" : ""}`}
                    >
                      <StepBadge n={i + 1} done={isDone} now={isNow} />
                      <span
                        className={`min-w-0 flex-1 break-words pt-0.5 text-[17px] leading-snug ${isNow ? "font-medium" : ""}`}
                      >
                        {step}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>
    </ViewTransition>
  );
}

function flip(set: ReadonlySet<number>, i: number): ReadonlySet<number> {
  const next = new Set(set);
  if (!next.delete(i)) next.add(i);
  return next;
}

/** What swaps inside a tick or a step badge: fade + blur + a little scale, ~200 ms. */
const SWAP = {
  initial: { opacity: 0, scale: 0.6, filter: "blur(4px)" },
  animate: { opacity: 1, scale: 1, filter: "blur(0px)" },
  exit: { opacity: 0, scale: 0.6, filter: "blur(4px)" },
  transition: { duration: 0.2, ease: "easeOut" },
} as const;

/** Ingredient tick: an empty ring, or a filled disc with a check (shape + icon, never colour alone). */
function Tick({ on }: { on: boolean }) {
  return (
    <motion.span
      animate={{ scale: on ? [1, 1.12, 1] : 1 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${
        on ? "border-fg bg-fg text-bg" : "border-muted/50"
      }`}
      aria-hidden
    >
      <AnimatePresence initial={false}>
        {on && (
          <motion.span key="check" {...SWAP} className="grid place-items-center">
            <Check className="size-3.5" strokeWidth={3.2} />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.span>
  );
}

/**
 * A step's number. Three looks that differ by fill and icon: to do = outlined number, the one to
 * do now = filled number, done = filled check. Ticking pulses it once (1 → 1.12 → 1).
 */
function StepBadge({ n, done, now }: { n: number; done: boolean; now: boolean }) {
  return (
    <motion.span
      animate={{ scale: done ? [1, 1.12, 1] : 1 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className={`relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-full border-2 text-[15px] font-semibold tabular-nums ${
        done ? "border-fg bg-fg text-bg" : now ? "border-brand bg-brand text-on-brand" : "border-muted/50 text-muted"
      }`}
      aria-hidden
    >
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={done ? "check" : "n"} {...SWAP} className="grid place-items-center">
          {done ? <Check className="size-4" strokeWidth={3} /> : n}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
}

/**
 * Keep the phone awake while a recipe is open (floury hands can't unlock it). The lock is dropped
 * by the browser whenever the page is hidden, so ask again each time it comes back. Browsers
 * without it (or that say no, e.g. low battery) just behave as before.
 */
function useScreenAwake() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let left = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (left) void got.release().catch(() => {});
        else lock = got;
      } catch {
        // not allowed right now — nothing to do
      }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      left = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => {});
    };
  }, []);
}
