import type { Metadata } from "next";
import { requireSession } from "@/lib/session";
import { getRecipesWithCounts } from "@/lib/queries/recipes";
import { getDinners } from "@/lib/queries/week";
import { WeekBoard } from "@/components/WeekBoard";
import { getLang } from "@/lib/i18n/server";
import { t } from "@/lib/i18n/strings";
import { WEEK_DAYS, addDays, todayAtHome } from "@/lib/week";

export async function generateMetadata(): Promise<Metadata> {
  return { title: t(await getLang(), "week") };
}

/** Dinner for today and the six days after it. Last week's are read too, so a surprise is a new one. */
export default async function WeekPage() {
  const session = await requireSession();
  const today = todayAtHome();
  const [recipes, dinners] = await Promise.all([
    getRecipesWithCounts(session.user.id),
    getDinners(session.user.id, addDays(today, -WEEK_DAYS)),
  ]);
  return (
    <WeekBoard
      today={today}
      recipes={recipes.map((r) => ({ id: r.id, name: r.name }))}
      dinners={dinners.filter((d) => d.day >= today)}
      eaten={dinners.filter((d) => d.day < today).map((d) => d.recipeId)}
    />
  );
}
