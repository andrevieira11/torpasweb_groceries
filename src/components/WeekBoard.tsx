"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Check, ChefHat, ChevronRight, CookingPot, Dices, ListMinus, Plus } from "lucide-react";
import { planDinner, putDinnerBack, unplanDinner } from "@/lib/actions/week";
import { fill, peopleCount } from "@/lib/i18n/strings";
import { addDays, shortDay, surprise, weekFrom } from "@/lib/week";
import { useLang, useT } from "./LangProvider";
import { PeopleStepper } from "./PeopleStepper";
import { useToast } from "./Toast";
import { Sheet } from "./ui/Sheet";

type Recipe = { id: string; name: string };
type Dinner = { id: string; day: string; people: number; recipeId: string; name: string };
type Change = { add: Dinner } | { remove: string };

/**
 * The Week tab: seven days, one dinner each. Tap an empty day → pick a recipe (or "Surprise me")
 * and how many people → its ingredients go on the shopping list by themselves. Tap a planned day
 * → open the recipe, or take it off the week and the list (with Undo).
 */
export function WeekBoard({
  today,
  recipes,
  dinners,
  eaten,
}: {
  today: string;
  recipes: Recipe[];
  dinners: Dinner[];
  eaten: string[];
}) {
  const tr = useT();
  const lang = useLang();
  const router = useRouter();
  const toast = useToast();
  const [, startTransition] = useTransition();
  const [shown, change] = useOptimistic(dinners, (state: Dinner[], c: Change) =>
    "add" in c ? [...state, c.add] : state.filter((d) => d.id !== c.remove),
  );
  // `day`/`dinner` stay set while the sheet slides away, so its content doesn't jump.
  const [picking, setPicking] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [day, setDay] = useState(today);
  const [dinner, setDinner] = useState<Dinner | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const [people, setPeople] = useState(2);
  const [added, setAdded] = useState<string | null>(null);

  const on = new Map(shown.map((d) => [d.day, d]));
  const days = weekFrom(today);
  const firstFree = days.find((d) => !on.has(d));
  const used = new Set([...eaten, ...shown.map((d) => d.recipeId)]);
  const dayName = (d: string) => (d === today ? tr("today") : d === addDays(today, 1) ? tr("tomorrow") : shortDay(lang, d));

  function roll(from: string | null) {
    const pick = surprise(recipes, used, from);
    if (!pick) return;
    setChoice(pick.id);
    // The picked one may be further down the list: bring it into view.
    requestAnimationFrame(() => document.getElementById(`pick-${pick.id}`)?.scrollIntoView({ block: "nearest" }));
  }

  function pick(d: string, surpriseMe = false) {
    setDay(d);
    setChoice(null);
    setPicking(true);
    if (surpriseMe) roll(null);
  }

  function plan() {
    const recipe = recipes.find((r) => r.id === choice);
    if (!recipe) return;
    setPicking(false);
    setAdded(day);
    startTransition(async () => {
      change({ add: { id: `new:${day}`, day, people, recipeId: recipe.id, name: recipe.name } });
      try {
        const r = await planDinner({ day, recipeId: recipe.id, people });
        if (r.ok) {
          toast({
            message: fill(tr("planned"), { name: recipe.name }),
            action: { label: tr("open"), icon: "open", run: () => router.push("/") },
          });
        } else {
          toast({ message: tr(r.error === "taken" ? "dayTaken" : "couldNotSave") });
          router.refresh();
        }
      } catch {
        toast({ message: tr("couldNotSave") });
      }
    });
  }

  function takeOff(d: Dinner) {
    setViewing(false);
    startTransition(async () => {
      change({ remove: d.id });
      try {
        const r = await unplanDinner({ id: d.id });
        if (!r.ok) return router.refresh();
        toast({
          message: fill(tr("dinnerOff"), { name: d.name }),
          action: {
            label: tr("undo"),
            icon: "undo",
            run: () =>
              startTransition(async () => {
                change({ add: d });
                const back = await putDinnerBack(r.undo).catch(() => ({ ok: false }));
                if (!back.ok) toast({ message: tr("couldNotSave") });
              }),
          },
        });
      } catch {
        toast({ message: tr("couldNotSave") });
      }
    });
  }

  if (recipes.length === 0) {
    return (
      <section className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{tr("dinners")}</h1>
        <Link
          href="/recipes"
          className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-hairline bg-surface px-4 text-[15px] font-semibold"
        >
          <BookOpen className="size-5 text-muted" aria-hidden />
          {tr("weekNoRecipes")}
        </Link>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{tr("dinners")}</h1>
        {firstFree && (
          <button
            type="button"
            onClick={() => pick(firstFree, true)}
            className="flex min-h-11 items-center gap-1.5 rounded-full border border-hairline bg-surface px-4 text-sm font-semibold transition-colors hover:bg-surface-2"
          >
            <Dices className="size-5" aria-hidden />
            {tr("surpriseMe")}
          </button>
        )}
      </div>

      <ul className="flex flex-col gap-2">
        {days.map((d) => {
          const has = on.get(d);
          return (
            <li key={d}>
              <button
                type="button"
                onClick={() => {
                  if (!has) return pick(d);
                  if (has.id.startsWith("new:")) return; // still being saved
                  setDinner(has);
                  setViewing(true);
                }}
                aria-label={has ? `${dayName(d)}: ${has.name}, ${peopleCount(lang, has.people)}` : `${dayName(d)}: ${tr("pickDinner")}`}
                className={`flex min-h-16 w-full items-center gap-3 rounded-2xl bg-surface px-3 py-2 text-left ${
                  has ? "border border-hairline" : "border border-dashed border-muted/60"
                } ${has && added === d ? "pulse-once" : ""}`}
              >
                <span className={`w-[5.25rem] shrink-0 text-[15px] ${d === today ? "font-bold" : "font-medium text-muted"}`}>
                  {dayName(d)}
                </span>
                {has ? (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">{has.name}</span>
                      <span className="block text-xs text-muted">{peopleCount(lang, has.people)}</span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
                  </>
                ) : (
                  <span className="flex flex-1 items-center gap-1.5 text-[15px] font-medium text-muted">
                    <Plus className="size-4" strokeWidth={2.6} aria-hidden />
                    {tr("pickDinner")}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <Sheet
        open={picking}
        onClose={() => setPicking(false)}
        title={dayName(day)}
        footer={
          <div className="flex flex-col items-center gap-3">
            <PeopleStepper value={people} onChange={setPeople} />
            <button
              type="button"
              onClick={plan}
              disabled={!choice}
              className="flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-brand px-4 text-base font-semibold text-on-brand transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <Plus className="size-4" strokeWidth={2.6} aria-hidden />
              {fill(tr("planFor"), { n: people })}
            </button>
          </div>
        }
      >
        <button
          type="button"
          onClick={() => roll(choice)}
          className="sticky top-0 z-10 mb-2 mt-1 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-hairline bg-surface-2 px-4 text-[15px] font-semibold"
        >
          <Dices className="size-5" aria-hidden />
          {tr("surpriseMe")}
        </button>
        <ul className="flex flex-col gap-2 pb-1" role="radiogroup" aria-label={tr("recipes")}>
          {recipes.map((r) => {
            const sel = r.id === choice;
            return (
              <li key={r.id} id={`pick-${r.id}`} className="scroll-mt-16">
                <button
                  type="button"
                  role="radio"
                  aria-checked={sel}
                  onClick={() => setChoice(r.id)}
                  className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 bg-surface px-3 py-2 text-left ${
                    sel ? "pulse-once border-fg" : "border-hairline"
                  }`}
                >
                  <ChefHat className="size-5 shrink-0 text-muted" aria-hidden />
                  <span className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-snug">{r.name}</span>
                  <span
                    className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${sel ? "border-fg bg-fg text-bg" : "border-muted/50"}`}
                    aria-hidden
                  >
                    {sel && <Check className="size-3.5" strokeWidth={3.2} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Sheet>

      <Sheet open={viewing} onClose={() => setViewing(false)} title={dinner ? dayName(dinner.day) : ""}>
        {dinner && (
          <div className="flex flex-col gap-3 pt-1">
            <div>
              <p className="break-words text-xl font-semibold leading-tight">{dinner.name}</p>
              <p className="mt-1 text-sm text-muted">{peopleCount(lang, dinner.people)}</p>
            </div>
            <Link
              href={`/recipes/${dinner.recipeId}`}
              className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-base font-semibold text-on-brand"
            >
              <CookingPot className="size-5" aria-hidden />
              {tr("openRecipe")}
            </Link>
            <button
              type="button"
              onClick={() => takeOff(dinner)}
              className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-hairline px-4 text-[15px] font-semibold"
            >
              <ListMinus className="size-5" aria-hidden />
              {tr("takeOffWeek")}
            </button>
          </div>
        )}
      </Sheet>
    </section>
  );
}
