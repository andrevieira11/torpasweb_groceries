import { claimImport, workerGate } from "@/lib/recipes/worker";

export const runtime = "nodejs";

/**
 * Host worker: "is there a video to read?" → 200 {id, url} (now yours) or 204 (nothing waiting).
 * Not for browsers or the internet — see workerGate and docs/RECIPE-IMPORT.md.
 */
export async function POST(request: Request) {
  const refused = workerGate(request);
  if (refused) return refused;
  const job = await claimImport();
  return job ? Response.json(job) : new Response(null, { status: 204 });
}
