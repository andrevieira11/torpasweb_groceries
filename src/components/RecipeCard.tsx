"use client";

import Link from "next/link";
import { ViewTransition } from "react";
import { ChefHat } from "lucide-react";
import { fill, ingredientCount } from "@/lib/i18n/strings";
import { DishAgain, DishAsk, DishButton, useAddDish } from "./AddDish";
import { useLang, useT } from "./LangProvider";

/**
 * A recipe in the Recipes tab: tap the name to open it (ingredients and steps; Edit is in there);
 * "＋ Dish" puts its ingredients on the open list as a dish — see useAddDish.
 * The card and the recipe page share one view-transition name, so the card grows into the page.
 */
export function RecipeCard({
  id,
  name,
  count,
  servings,
  dishId,
  fresh,
}: {
  id: string;
  name: string;
  count: number;
  servings: number;
  dishId: string | null;
  /** Just arrived (a finished import): pulse once so the eye finds it. */
  fresh?: boolean;
}) {
  const tr = useT();
  const lang = useLang();
  const dish = useAddDish({ id, servings, dishId });

  return (
    <ViewTransition name={`recipe-${id}`} share="recipe-morph" default="none">
      <div
        className={`flex flex-col rounded-2xl border border-hairline bg-surface p-1.5 pl-3 ${fresh ? "pulse-once" : ""}`}
      >
        <div className="flex items-center gap-2">
          <Link
            href={`/recipes/${id}`}
            className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl py-1 transition-colors"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted">
              <ChefHat className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">{name}</span>
              <span className="block text-xs text-muted">
                {ingredientCount(lang, count)} · {fill(tr("forPeople"), { n: servings })}
              </span>
            </span>
          </Link>
          <DishButton dish={dish} name={name} />
        </div>
        {dish.asking && (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2 pr-1.5">
            <DishAsk dish={dish} />
          </div>
        )}
        {dish.dishId && !dish.asking && <DishAgain dish={dish} />}
      </div>
    </ViewTransition>
  );
}
