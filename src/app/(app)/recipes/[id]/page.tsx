import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { dishOnOpenList, getRecipe } from "@/lib/queries/recipes";
import { RecipeView } from "@/components/RecipeView";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const session = await requireSession();
  const data = await getRecipe(session.user.id, (await params).id);
  return { title: data?.recipe.name };
}

/** A recipe, to read and cook from. Editing lives one tap away at /recipes/[id]/edit. */
export default async function RecipePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const [data, dishFor] = await Promise.all([getRecipe(session.user.id, id), dishOnOpenList(session.user.id)]);
  if (!data) notFound();

  return (
    <RecipeView
      recipe={{
        id: data.recipe.id,
        name: data.recipe.name,
        servings: data.recipe.servings,
        steps: data.recipe.steps,
        sourceUrl: data.recipe.sourceUrl,
      }}
      ingredients={data.ingredients.map((g) => ({ name: g.name, qty: g.qty, unit: g.unit }))}
      dishId={dishFor(data.recipe.name)}
    />
  );
}
