/** Calendar days of the week plan as "YYYY-MM-DD" strings. Pure, so it is easy to test. */
import { splitLeadingEmoji } from "@/lib/items/sections";
import { normalizeName } from "@/lib/parse/normalize";
import type { Lang } from "@/lib/i18n/strings";

export const WEEK_DAYS = 7;
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Today where the kitchen is: the server runs in UTC, dinner does not. */
export function todayAtHome(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const weekFrom = (today: string) => Array.from({ length: WEEK_DAYS }, (_, i) => addDays(today, i));

/** "Sat 26" / "Sáb 26" (pt-PT's own short form is the whole word, so it is cut to three letters). */
export function shortDay(lang: Lang, day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  const name = new Intl.DateTimeFormat(lang === "pt" ? "pt-PT" : "en-GB", { weekday: "short", timeZone: "UTC" })
    .format(d)
    .slice(0, 3);
  return `${name[0].toUpperCase()}${name.slice(1)} ${d.getUTCDate()}`;
}

const SWEET = new Set([..."🍪🍫🍰🧁🍩🍦🍨🍧🍮🎂🍬🍭🥧🍯🥤🧋🍹🍸☕🍵🥛🍓"]);

/** Biscuits, cakes, drinks: fine to plan by hand, but never what "Surprise me" calls dinner. */
export function isDinner(name: string): boolean {
  const emoji = splitLeadingEmoji(name)?.emoji ?? "";
  return !SWEET.has([...emoji][0] ?? "");
}

/**
 * "Surprise me": a dinner that isn't planned or just eaten (`used`), and not the one on show.
 * With few recipes it runs out of fresh ones: then a repeat, rather than nothing.
 */
export function surprise<T extends { id: string; name: string }>(
  recipes: readonly T[],
  used: ReadonlySet<string>,
  shown: string | null,
  random: () => number = Math.random,
): T | null {
  const others = recipes.filter((r) => r.id !== shown);
  const dinners = others.filter((r) => isDinner(r.name));
  const fresh = dinners.filter((r) => !used.has(r.id));
  const pool = fresh.length ? fresh : dinners.length ? dinners : others.length ? others : recipes;
  return pool[Math.floor(random() * pool.length)] ?? null;
}

/**
 * The name for a dish of its own: the recipe's, or "Pizza 2" when a pizza is already on the list,
 * so each planned dinner keeps its own amounts and can be taken off by itself.
 */
export function freeDishName(name: string, taken: readonly string[], max = 40): string {
  const base = name.replace(/\s+/g, " ").trim();
  const used = new Set(taken.map((t) => key(t)));
  for (let n = 1; n < 100; n++) {
    const tail = n === 1 ? "" : ` ${n}`;
    const candidate = base.slice(0, max - tail.length).trimEnd() + tail;
    if (!used.has(key(candidate))) return candidate;
  }
  return base.slice(0, max);
}
const key = (s: string) => normalizeName(splitLeadingEmoji(s)?.rest || s) || s;
