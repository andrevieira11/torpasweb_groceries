import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { createId } from "@paralleldrive/cuid2";
import { db } from "@/db/client";
import { recipeImports } from "@/db/schema";
import { getSession } from "@/lib/session";
import { canImportRecipes } from "@/lib/recipes/access";
import { MAX_ROWS, MAX_WAITING } from "@/lib/recipes/limits";

export const runtime = "nodejs";

const MAX_PHOTO = 3 * 1024 * 1024; // bytes — the browser shrinks it to well under 1 MB first

/**
 * "From a photo": the signed-in person's own picture of a cookbook page, as the raw JPEG body.
 * It waits in the same queue as the video links and is deleted with its row once it is read.
 * (`image/jpeg` is not a form content type, so another site can't post here without a preflight.)
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!canImportRecipes(session.user.email)) return Response.json({ error: "off" }, { status: 403 });
  if (request.headers.get("content-type") !== "image/jpeg") {
    return Response.json({ error: "Not a JPEG" }, { status: 415 });
  }
  if (Number(request.headers.get("content-length") ?? "0") > MAX_PHOTO) {
    return Response.json({ error: "Photo too large" }, { status: 413 });
  }
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length > MAX_PHOTO) return Response.json({ error: "Photo too large" }, { status: 413 });
  if (bytes.length < 100 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    return Response.json({ error: "Not a JPEG" }, { status: 415 });
  }

  const mine = await db
    .select({ status: recipeImports.status })
    .from(recipeImports)
    .where(eq(recipeImports.ownerId, session.user.id));
  if (mine.length >= MAX_ROWS || mine.filter((r) => r.status !== "failed").length >= MAX_WAITING) {
    return Response.json({ error: "too_many" }, { status: 429 });
  }
  const id = createId();
  await db.insert(recipeImports).values({ id, ownerId: session.user.id, url: `photo:${id}`, photo: bytes.toString("base64") });
  revalidatePath("/recipes");
  return Response.json({ ok: true, id });
}
