import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { categorizeRules, recipeImports, recipeIngredients, recipes } from "@/db/schema";
import { constantTimeEqual } from "@/lib/token";
import { rateLimit } from "@/lib/ratelimit";
import { recipeWorkerToken } from "./access";
import { isLocalCaller } from "./local-caller";
import { prepareImported, type ImportedRecipe } from "./imported";

/** A video being read for longer than this is given up on (the worker's own limits add up to less). */
const STALE_MINUTES = 5;

/**
 * Gate for /api/recipe-imports/*: the host worker only. Returns the refusal, or null to go on.
 * - off (no secret configured) → 503;
 * - a caller with a public address came in through the reverse proxy: that is the internet, and
 *   the worker never goes that way → the route does not exist for it (isLocalCaller);
 * - its own rate-limit window, counted BEFORE the secret is checked so guesses are slowed too;
 * - bearer secret, constant-time.
 */
export function workerGate(request: Request): Response | null {
  const secret = recipeWorkerToken();
  if (!secret) return Response.json({ error: "Recipe import is not configured" }, { status: 503 });
  if (!isLocalCaller(request.headers.get("x-forwarded-for"))) {
    return new Response("Not found", { status: 404 });
  }
  const limited = rateLimit("recipe-worker", 120, 60_000);
  if (!limited.ok) {
    return Response.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(Math.ceil(limited.retryAfterMs / 1000)) } },
    );
  }
  const auth = request.headers.get("authorization") ?? "";
  const presented = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!presented || !constantTimeEqual(presented, secret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

/**
 * Hand the oldest waiting video to the worker. One statement, so two workers can never get the
 * same row (SKIP LOCKED). Videos stuck in "working" (a worker that died) are failed first.
 */
export async function claimImport(): Promise<{ id: string; url: string; photo?: string } | null> {
  await db.execute(sql`
    UPDATE recipe_imports SET status = 'failed', error = 'cant_read', updated_at = now()
    WHERE status = 'working' AND updated_at < now() - make_interval(mins => ${STALE_MINUTES})
  `);
  const rows = await db.execute<{ id: string; url: string; photo: string | null }>(sql`
    UPDATE recipe_imports SET status = 'working', error = NULL, updated_at = now()
    WHERE id = (
      SELECT id FROM recipe_imports WHERE status = 'queued'
      ORDER BY created_at, id FOR UPDATE SKIP LOCKED LIMIT 1
    )
    RETURNING id, url, photo
  `);
  const row = rows[0];
  return row ? { id: row.id, url: row.url, ...(row.photo ? { photo: row.photo } : {}) } : null;
}

type Outcome = { status: 200; recipeId?: string } | { status: 404 | 409 | 422 };

/** The worker could not make a recipe of it: keep the row, with the reason, for the page to show. */
export async function failImport(id: string, error: "not_a_recipe" | "cant_read"): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(recipeImports).where(eq(recipeImports.id, id)).for("update");
    if (!row) return { status: 404 };
    if (row.status !== "working") return { status: 409 };
    await tx.update(recipeImports).set({ status: "failed", error, updatedAt: new Date() }).where(eq(recipeImports.id, id));
    return { status: 200 };
  });
}

/**
 * The worker read the video: store the recipe for the import's owner (taken from the row, never
 * from the request) and delete the import — all or nothing. Only a row that is "working" is
 * accepted: a result for a removed, re-queued or already finished job changes nothing.
 */
export async function finishImport(id: string, recipe: ImportedRecipe): Promise<Outcome> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(recipeImports).where(eq(recipeImports.id, id)).for("update");
    if (!row) return { status: 404 };
    if (row.status !== "working") return { status: 409 };

    const rules = await tx.select().from(categorizeRules).where(eq(categorizeRules.ownerId, row.ownerId));
    const names = await tx
      .select({ normalizedName: recipes.normalizedName })
      .from(recipes)
      .where(eq(recipes.ownerId, row.ownerId))
      .orderBy(asc(recipes.normalizedName));
    const prepared = prepareImported(recipe, {
      learned: new Map(rules.map((r) => [r.normalizedName, r.categoryKey])),
      taken: new Set(names.map((n) => n.normalizedName)),
    });
    if (!prepared) {
      await tx
        .update(recipeImports)
        .set({ status: "failed", error: "not_a_recipe", updatedAt: new Date() })
        .where(eq(recipeImports.id, id));
      return { status: 422 };
    }

    const [created] = await tx
      .insert(recipes)
      .values({
        ownerId: row.ownerId,
        name: prepared.name,
        normalizedName: prepared.normalizedName,
        servings: prepared.servings,
        steps: prepared.steps,
        sourceUrl: row.photo ? null : row.url, // a photo has no page to go back to
      })
      .returning({ id: recipes.id });
    await tx
      .insert(recipeIngredients)
      .values(prepared.ingredients.map((g, i) => ({ recipeId: created.id, ...g, sortOrder: i })));
    await tx.delete(recipeImports).where(eq(recipeImports.id, id));
    return { status: 200, recipeId: created.id };
  });
}
