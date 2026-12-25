"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { recipeImports, recipes } from "@/db/schema";
import { getSession } from "@/lib/session";
import { canImportRecipes } from "@/lib/recipes/access";
import { videoLink } from "@/lib/recipes/link";

/** Videos one person may have waiting or being read at once, and rows in all (failed ones included). */
const MAX_WAITING = 5;
const MAX_ROWS = 20;

/** The signed-in user if they may import recipes from links, else null (see canImportRecipes). */
async function importer() {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");
  return canImportRecipes(session.user.email) ? session.user : null;
}

export type StartImport =
  | { ok: true; id: string }
  | { ok: true; existing: string } // you already have the recipe of this video: its id
  | { ok: false; error: "no_link" | "not_supported" | "too_many" | "off" };

/**
 * "From a link": queue one Instagram / TikTok / YouTube video to be turned into a recipe by the
 * host worker. Only the canonical link of a single video is ever stored (videoLink), never the
 * pasted text. The same link twice is the same job; a link you already saved opens that recipe.
 */
export async function startRecipeImport(input: { text: string }): Promise<StartImport> {
  const { text } = z.object({ text: z.string().max(2000) }).parse(input);
  const user = await importer();
  if (!user) return { ok: false, error: "off" };
  const link = videoLink(text);
  if (!link.ok) return link;

  const [saved] = await db
    .select({ id: recipes.id })
    .from(recipes)
    .where(and(eq(recipes.ownerId, user.id), eq(recipes.sourceUrl, link.url)))
    .limit(1);
  if (saved) return { ok: true, existing: saved.id };

  const mine = await db
    .select({ id: recipeImports.id, url: recipeImports.url, status: recipeImports.status })
    .from(recipeImports)
    .where(eq(recipeImports.ownerId, user.id));
  const same = mine.find((r) => r.url === link.url);
  if (same) {
    if (same.status === "failed") await requeue(same.id, user.id);
    return { ok: true, id: same.id };
  }
  if (mine.length >= MAX_ROWS || mine.filter((r) => r.status !== "failed").length >= MAX_WAITING) {
    return { ok: false, error: "too_many" };
  }

  const [row] = await db
    .insert(recipeImports)
    .values({ ownerId: user.id, url: link.url })
    .returning({ id: recipeImports.id });
  revalidatePath("/recipes");
  return { ok: true, id: row.id };
}

async function requeue(id: string, ownerId: string) {
  await db
    .update(recipeImports)
    .set({ status: "queued", error: null, updatedAt: new Date() })
    .where(and(eq(recipeImports.id, id), eq(recipeImports.ownerId, ownerId), eq(recipeImports.status, "failed")));
  revalidatePath("/recipes");
}

const idInput = z.object({ id: z.string().min(1).max(64) });

/** "Try again" on a video that could not be read. */
export async function retryRecipeImport(input: { id: string }) {
  const { id } = idInput.parse(input);
  const user = await importer();
  if (!user) return;
  await requeue(id, user.id);
}

/** Take a waiting or failed video off the page (a worker still reading it finds its job gone). */
export async function removeRecipeImport(input: { id: string }) {
  const { id } = idInput.parse(input);
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");
  await db.delete(recipeImports).where(and(eq(recipeImports.id, id), eq(recipeImports.ownerId, session.user.id)));
  revalidatePath("/recipes");
}
