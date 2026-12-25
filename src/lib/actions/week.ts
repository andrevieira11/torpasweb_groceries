"use server";

import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { items, listDishes, mealPlans, recipeIngredients, recipes } from "@/db/schema";
import { getSession } from "@/lib/session";
import { getAccessibleList, getActiveList } from "@/lib/queries/lists";
import { applyPrepared, ensureDish, prepareItems } from "@/lib/items/add";
import { dishSnapshot, itemSnapshot, removalToken, restoreFromToken } from "@/lib/items/removal";
import { learnedStores } from "@/lib/items/store-rules";
import { pickStore } from "@/lib/parse/store";
import { getLang } from "@/lib/i18n/server";
import { clampPeople, scaleQuantity } from "@/lib/recipes/scale";
import { CLIENT_ID_RE } from "@/lib/ids";
import { DAY_RE, WEEK_DAYS, addDays, freeDishName, todayAtHome } from "@/lib/week";

async function requireUser() {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");
  return session.user;
}

const day = z.string().regex(DAY_RE);

function refresh() {
  revalidatePath("/week");
  revalidatePath("/");
  revalidatePath("/recipes");
}

/**
 * Plan one dinner: the day gets the recipe, and its ingredients (scaled to `people`) go on the
 * open list as a dish of its own — all or nothing. A day that already has a dinner is refused, so
 * a double tap can never put the shopping on the list twice.
 */
export async function planDinner(input: { day: string; recipeId: string; people: number }) {
  const p = z.object({ day, recipeId: z.string().min(1).max(64), people: z.number() }).parse(input);
  const user = await requireUser();
  const today = todayAtHome();
  // A page left open past midnight still shows yesterday; anything further off is not this week.
  if (p.day < addDays(today, -1) || p.day > addDays(today, WEEK_DAYS)) return { ok: false as const, error: "day" as const };

  const [recipe] = await db
    .select()
    .from(recipes)
    .where(and(eq(recipes.id, p.recipeId), eq(recipes.ownerId, user.id)))
    .limit(1);
  if (!recipe) return { ok: false as const, error: "gone" as const };

  const list = await getActiveList(user.id);
  const people = clampPeople(p.people);
  const [ings, shops, lang] = await Promise.all([
    db.select().from(recipeIngredients).where(eq(recipeIngredients.recipeId, recipe.id)).orderBy(asc(recipeIngredients.sortOrder)),
    learnedStores(list.ownerId),
    getLang(),
  ]);
  const prepared = await prepareItems(
    ings.map((g) => ({
      name: g.name,
      normalizedName: g.normalizedName,
      ...scaleQuantity({ qty: g.qty, unit: g.unit }, recipe.servings, people),
      categoryKey: g.categoryKey,
      store: pickStore(g.name, "grocery", shops),
    })),
    lang,
  );

  const done = await db.transaction(async (tx) => {
    const [plan] = await tx
      .insert(mealPlans)
      .values({ ownerId: user.id, day: p.day, recipeId: recipe.id, people, listId: list.id })
      .onConflictDoNothing()
      .returning({ id: mealPlans.id });
    if (!plan) return false;
    const taken = await tx.select({ name: listDishes.name }).from(listDishes).where(eq(listDishes.listId, list.id));
    const name = freeDishName(recipe.name, taken.map((d) => d.name));
    await ensureDish(tx, list.id, name);
    await applyPrepared(tx, list.id, prepared, user.id, null, name);
    const [dish] = await tx
      .select({ id: listDishes.id })
      .from(listDishes)
      .where(and(eq(listDishes.listId, list.id), eq(listDishes.name, name)));
    await tx.update(mealPlans).set({ dishId: dish.id }).where(eq(mealPlans.id, plan.id));
    return true;
  });
  refresh();
  return done ? { ok: true as const } : { ok: false as const, error: "taken" as const };
}

/** Take a dinner off the week, and the dish it put on the list with it. `undo` puts both back. */
export async function unplanDinner(input: { id: string }) {
  const { id } = z.object({ id: z.string().min(1).max(64) }).parse(input);
  const user = await requireUser();
  const out = await db.transaction(async (tx) => {
    const [plan] = await tx
      .delete(mealPlans)
      .where(and(eq(mealPlans.id, id), eq(mealPlans.ownerId, user.id)))
      .returning();
    if (!plan) return null;
    const list = plan.dishId ? await getAccessibleList(user.id, plan.listId) : null;
    const [dish] = list
      ? await tx
          .select()
          .from(listDishes)
          .where(and(eq(listDishes.id, plan.dishId!), eq(listDishes.listId, list.id)))
          .for("update")
      : [];
    if (!dish) return { plan, token: null };
    const removed = {
      items: await tx
        .delete(items)
        .where(and(eq(items.listId, plan.listId), eq(items.section, dish.name)))
        .returning(itemSnapshot),
      dishes: await tx.delete(listDishes).where(eq(listDishes.id, dish.id)).returning(dishSnapshot),
    };
    return { plan, token: removalToken(user.id, plan.listId, removed) };
  });
  refresh();
  if (!out) return { ok: false as const };
  const { plan, token } = out;
  return {
    ok: true as const,
    undo: { id: plan.id, day: plan.day, recipeId: plan.recipeId, people: plan.people, listId: plan.listId, dishId: plan.dishId, token },
  };
}

export type DinnerUndo = Extract<Awaited<ReturnType<typeof unplanDinner>>, { ok: true }>["undo"];

/** Undo for unplanDinner: the dinner is back on its day and its dish back on the list. */
export async function putDinnerBack(input: DinnerUndo) {
  const p = z
    .object({
      id: z.string().regex(CLIENT_ID_RE),
      day,
      recipeId: z.string().min(1).max(64),
      people: z.number(),
      listId: z.string().min(1).max(64),
      dishId: z.string().max(64).nullable(),
      token: z.string().max(900_000).nullable(),
    })
    .parse(input);
  const user = await requireUser();
  const [[recipe], list] = await Promise.all([
    db.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, p.recipeId), eq(recipes.ownerId, user.id))),
    getAccessibleList(user.id, p.listId),
  ]);
  if (!recipe || !list) return { ok: false };
  const back = await db
    .insert(mealPlans)
    .values({
      id: p.id,
      ownerId: user.id,
      day: p.day,
      recipeId: recipe.id,
      people: clampPeople(p.people),
      listId: list.id,
      dishId: p.dishId,
    })
    .onConflictDoNothing()
    .returning({ id: mealPlans.id });
  // The day was filled again meanwhile: leave that dinner, and don't bring back shopping for this one.
  const ok = back.length > 0 && (!p.token || (await restoreFromToken(user.id, p.token)));
  refresh();
  return { ok };
}
