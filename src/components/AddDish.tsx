"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, X } from "lucide-react";
import { addRecipeAsDish } from "@/lib/actions/recipes";
import { fill, VIEW_COOKIE } from "@/lib/i18n/strings";
import { dishDomId } from "./board/BoardProvider";
import { useT } from "./LangProvider";
import { PeopleStepper } from "./PeopleStepper";
import { useToast } from "./Toast";

/**
 * "＋ Dish" for one recipe, shared by the Recipes list and the recipe page: ask "How many people?"
 * (the recipe's own number first), put the scaled ingredients on the open list as a dish, and
 * remember that it is there. Once it is (`dishId`, known by the server — so also after a reload)
 * the button becomes "✓ On list" and opens that dish; adding it a second time (which doubles
 * every quantity) is its own, explicit button.
 */
export function useAddDish({
  id,
  servings,
  dishId: initialDish,
}: {
  id: string;
  servings: number;
  dishId: string | null;
}) {
  const router = useRouter();
  const tr = useT();
  const toast = useToast();
  const [dishId, setDishId] = useState(initialDish);
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState(false);
  const [people, setPeople] = useState(servings);

  function openDish(target: string | null = dishId) {
    document.cookie = `${VIEW_COOKIE}=dish; path=/; max-age=31536000; samesite=lax`;
    router.push(target ? `/#${dishDomId(target)}` : "/");
  }

  function add() {
    startTransition(async () => {
      try {
        const r = await addRecipeAsDish({ recipeId: id, people });
        setDishId(r.dishId);
        setAsking(false);
        toast({
          message: fill(tr("addedAsDishFor"), { name: r.dish, n: r.people }),
          action: { label: tr("open"), icon: "open", run: () => openDish(r.dishId) },
        });
      } catch {
        toast({ message: tr("couldNotSave") });
      }
    });
  }

  return { dishId, pending, asking, setAsking, people, setPeople, add, openDish };
}

export type AddDish = ReturnType<typeof useAddDish>;

/** "＋ Dish", "✓ On list" (opens that dish), or ✕ while "How many people?" is open. */
export function DishButton({ dish, name }: { dish: AddDish; name: string }) {
  const tr = useT();
  if (dish.asking) {
    return (
      <button
        type="button"
        onClick={() => dish.setAsking(false)}
        aria-label={tr("cancel")}
        className="grid size-11 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-fg"
      >
        <X className="size-5" />
      </button>
    );
  }
  if (dish.dishId) {
    return (
      <button
        type="button"
        onClick={() => dish.openDish()}
        aria-label={fill(tr("openDishFor"), { name })}
        className="flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-brand/40 bg-brand/10 px-3.5 text-sm font-semibold text-fg"
      >
        <Check className="size-4" strokeWidth={2.6} aria-hidden />
        {tr("onList")}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => dish.setAsking(true)}
      disabled={dish.pending}
      aria-label={fill(tr("addAsDishFor"), { name })}
      className="flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-brand px-3.5 text-sm font-semibold text-on-brand transition-opacity hover:opacity-90 disabled:opacity-60"
    >
      <Plus className="size-4" strokeWidth={2.6} aria-hidden />
      {tr("dishShort")}
    </button>
  );
}

/** "How many people?" + the stepper + "Add for N". Render it while `dish.asking`. */
export function DishAsk({ dish }: { dish: AddDish }) {
  const tr = useT();
  return (
    <>
      <span className="text-sm font-medium">{tr("howManyPeople")}</span>
      <PeopleStepper value={dish.people} onChange={dish.setPeople} disabled={dish.pending} />
      <button
        type="button"
        onClick={dish.add}
        disabled={dish.pending}
        aria-busy={dish.pending}
        className="flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-brand px-4 text-[15px] font-semibold text-on-brand transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        <Plus className="size-4" strokeWidth={2.6} aria-hidden />
        {fill(tr("addForPeople"), { n: dish.people })}
      </button>
    </>
  );
}

/** "Add again (×2)" for a recipe that is already on the list. */
export function DishAgain({ dish }: { dish: AddDish }) {
  const tr = useT();
  return (
    <button
      type="button"
      onClick={() => dish.setAsking(true)}
      disabled={dish.pending}
      className="flex min-h-11 items-center gap-1 self-end rounded-full px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-60"
    >
      <Plus className="size-4" strokeWidth={2.4} aria-hidden />
      {tr("addAgain")}
    </button>
  );
}
