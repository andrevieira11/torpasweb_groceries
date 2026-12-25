import { revalidatePath } from "next/cache";
import { z } from "zod";
import { importedRecipeSchema } from "@/lib/recipes/imported";
import { failImport, finishImport, workerGate } from "@/lib/recipes/worker";

export const runtime = "nodejs";

const MAX_BODY = 32 * 1024; // bytes — a recipe with 40 steps is a few KB

const resultSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), recipe: importedRecipeSchema }),
  z.object({ ok: z.literal(false), error: z.enum(["not_a_recipe", "cant_read"]) }),
]);

/**
 * Host worker: the outcome of one video. {ok:true, recipe} stores the recipe for the import's
 * owner; {ok:false, error} marks it failed with the reason. 404 = that job is gone (removed),
 * 409 = it is not being read any more (re-queued or finished), 422 = the recipe was unusable.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const refused = workerGate(request);
  if (refused) return refused;
  const { id } = await params;
  if (!/^[a-z0-9]{8,64}$/.test(id)) return Response.json({ error: "Not found" }, { status: 404 });

  if (Number(request.headers.get("content-length") ?? "0") > MAX_BODY) {
    return Response.json({ error: "Body too large" }, { status: 413 });
  }
  const raw = await request.text();
  if (Buffer.byteLength(raw) > MAX_BODY) return Response.json({ error: "Body too large" }, { status: 413 });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = resultSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid result" }, { status: 400 });

  const outcome = parsed.data.ok
    ? await finishImport(id, parsed.data.recipe)
    : await failImport(id, parsed.data.error);
  if (outcome.status !== 404) revalidatePath("/recipes");
  if (outcome.status !== 200) return Response.json({ ok: false }, { status: outcome.status });
  return Response.json({ ok: true, recipeId: "recipeId" in outcome ? outcome.recipeId : undefined });
}
