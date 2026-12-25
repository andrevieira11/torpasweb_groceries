import type { Metadata } from "next";
import { requireSession } from "@/lib/session";
import { dishOnOpenList, getRecipeImports, getRecipesWithCounts } from "@/lib/queries/recipes";
import { canImportRecipes } from "@/lib/recipes/access";
import { RecipesBoard } from "@/components/RecipesBoard";
import { getLang } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/strings";

export async function generateMetadata(): Promise<Metadata> {
  return { title: t(await getLang(), "recipes") };
}

export default async function RecipesPage() {
  const session = await requireSession();
  const canImport = canImportRecipes(session.user.email);
  const [recipes, dishFor, imports] = await Promise.all([
    getRecipesWithCounts(session.user.id),
    dishOnOpenList(session.user.id),
    canImport ? getRecipeImports(session.user.id) : [],
  ]);

  return (
    <RecipesBoard
      recipes={recipes.map((r) => ({ ...r, dishId: dishFor(r.name) }))}
      imports={imports}
      canImport={canImport}
    />
  );
}
