import "server-only";
import { and, asc, eq, gte } from "drizzle-orm";
import { db } from "@/db/client";
import { mealPlans, recipes } from "@/db/schema";

/** Planned dinners from `since` on, oldest first. */
export async function getDinners(ownerId: string, since: string) {
  return db
    .select({
      id: mealPlans.id,
      day: mealPlans.day,
      people: mealPlans.people,
      recipeId: mealPlans.recipeId,
      name: recipes.name,
    })
    .from(mealPlans)
    .innerJoin(recipes, eq(recipes.id, mealPlans.recipeId))
    .where(and(eq(mealPlans.ownerId, ownerId), gte(mealPlans.day, since)))
    .orderBy(asc(mealPlans.day));
}
