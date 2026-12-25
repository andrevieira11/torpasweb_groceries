import "server-only";
import { env } from "@/env";

/**
 * The host worker's secret, or null while "recipes from a link" is off. Compose passes an empty
 * string for an unset variable, and a short secret is no secret: both count as off.
 */
export function recipeWorkerToken(): string | null {
  const token = env.RECIPE_WORKER_TOKEN?.trim() ?? "";
  return token.length >= 24 ? token : null;
}

/**
 * May this account turn a video link into a recipe? Reading a video costs money (a paid
 * transcript, a Claude call) and anyone can sign up to MrList, so it is a named list of emails
 * (RECIPE_IMPORT_EMAILS) and closed for everybody else — also when nothing is configured.
 */
export function canImportRecipes(email: string | null | undefined): boolean {
  if (!email || !recipeWorkerToken()) return false;
  const allowed = (env.RECIPE_IMPORT_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}
