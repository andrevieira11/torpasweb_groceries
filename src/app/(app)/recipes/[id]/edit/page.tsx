import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { getRecipe } from "@/lib/queries/recipes";
import { RecipeForm } from "@/components/RecipeForm";
import { getLang } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/strings";

export async function generateMetadata(): Promise<Metadata> {
  return { title: t(await getLang(), "editRecipe") };
}

export default async function EditRecipePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const data = await getRecipe(session.user.id, id);
  if (!data) notFound();

  return (
    <RecipeForm
      initial={{
        id: data.recipe.id,
        name: data.recipe.name,
        servings: data.recipe.servings,
        steps: data.recipe.steps,
        sourceUrl: data.recipe.sourceUrl,
        ingredients: data.ingredients.map((g) => ({
          name: g.name,
          qty: g.qty,
          unit: g.unit,
          categoryKey: g.categoryKey,
        })),
      }}
    />
  );
}
