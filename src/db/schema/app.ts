import {
  pgTable,
  text,
  boolean,
  timestamp,
  date,
  doublePrecision,
  integer,
  jsonb,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/pg-core";
import { createId } from "@paralleldrive/cuid2";
import { user } from "./auth";

/**
 * Domain tables. Tenant = List: every item/share is scoped by `list_id`.
 * Item identity (for merge / categorize / learn) is `normalized_name`.
 */

export const categories = pgTable("categories", {
  key: text("key").primaryKey(), // stable: produce, dairy, meat_fish, ...
  label: text("label").notNull(),
  color: text("color").notNull(), // one of the 5 --cat-* palette tokens
  icon: text("icon").notNull(), // lucide-react component name
  sortOrder: integer("sort_order").notNull().default(0),
});

export const lists = pgTable(
  "lists",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    name: text("name").notNull(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    isDefault: boolean("is_default").notNull().default(false), // target for Siri ingest
    expiresAt: timestamp("expires_at", { withTimezone: true }), // temporary / trip lists
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("lists_owner_idx").on(t.ownerId)],
);

export const listMembers = pgTable(
  "list_members",
  {
    listId: text("list_id")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["owner", "member"] }).notNull().default("member"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.listId, t.userId] }),
    index("list_members_user_idx").on(t.userId),
  ],
);

/** Guest access: anyone with the link gets that one list, add/view/check only. */
export const listShareTokens = pgTable(
  "list_share_tokens",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    listId: text("list_id")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    kind: text("kind", { enum: ["guest", "member_invite"] })
      .notNull()
      .default("guest"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("share_tokens_list_idx").on(t.listId)],
);

export const items = pgTable(
  "items",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    listId: text("list_id")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    name: text("name").notNull(), // display name, as cleaned
    normalizedName: text("normalized_name").notNull(), // identity key
    qty: doublePrecision("qty"), // nullable; never silently dropped
    unit: text("unit"), // kg, g, l, ml, x (count) ...
    categoryKey: text("category_key")
      .notNull()
      .default("other")
      .references(() => categories.key),
    section: text("section"), // optional collapsible group within a list, e.g. "Family lunch"
    nameEn: text("name_en"), // translations shown per UI language (2026-11-12)
    namePt: text("name_pt"),
    /** Which shop: "grocery" (supermarket), "hardware" (Leroy Merlin) or "both" — one row on both tabs (2026-11-19). */
    store: text("store").notNull().default("grocery"),
    checked: boolean("checked").notNull().default(false),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    sortOrder: integer("sort_order").notNull().default(0),
    addedByUserId: text("added_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    addedByName: text("added_by_name"), // guest display name (no account)
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("items_list_idx").on(t.listId),
    index("items_list_norm_idx").on(t.listId, t.normalizedName), // merge within a list
  ],
);

/**
 * A dish (a named section of one list, e.g. "Lasanha"). Items join it by name through
 * `items.section`, so every existing write path keeps working; this row is what lets a dish
 * exist while it has no ingredients (just created, or its last one removed) and carries its emoji.
 */
export const listDishes = pgTable(
  "list_dishes",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    listId: text("list_id")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    name: text("name").notNull(), // == items.section
    emoji: text("emoji"), // null = suggest from the name, "" = none
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("list_dishes_list_name_idx").on(t.listId, t.name)],
);

export const recipes = pgTable(
  "recipes",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(), // fuzzy "add <recipe>" match
    /** How many people the quantities are for (2026-11-19: base 2; "how many people?" scales them). */
    servings: integer("servings").notNull().default(2),
    /** How to cook it: short steps in order (2026-12-21). Empty for a recipe that is only a shopping list. */
    steps: jsonb("steps").$type<string[]>().notNull().default([]),
    /** Where it came from (a video or a page), shown as "See the original". Always http(s). */
    sourceUrl: text("source_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("recipes_owner_idx").on(t.ownerId),
    index("recipes_owner_norm_idx").on(t.ownerId, t.normalizedName),
  ],
);

export const recipeIngredients = pgTable(
  "recipe_ingredients",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    qty: doublePrecision("qty"),
    unit: text("unit"),
    categoryKey: text("category_key")
      .notNull()
      .default("other")
      .references(() => categories.key),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("recipe_ing_recipe_idx").on(t.recipeId)],
);

/**
 * A video link waiting to become a recipe (2026-12-21). The app only queues it; a worker on the
 * host (ops/recipe-import) claims it, reads the video and posts the recipe back. A finished
 * import is deleted in the same transaction that creates its recipe, so rows here are only
 * ever waiting ("queued"), being read ("working") or stuck with a reason ("failed").
 */
export const recipeImports = pgTable(
  "recipe_imports",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    url: text("url").notNull(), // canonical video link (src/lib/recipes/link.ts), or "photo:<id>"
    /** A photographed cookbook page (base64 JPEG) instead of a video. Gone with the row once it is read. */
    photo: text("photo"),
    status: text("status").notNull().default("queued"), // queued | working | failed
    error: text("error"), // not_a_recipe | cant_read
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("recipe_imports_owner_idx").on(t.ownerId),
    index("recipe_imports_status_idx").on(t.status, t.createdAt),
  ],
);

/**
 * The week plan (2026-12-25): one dinner a day. Planning one puts its ingredients on a list as a
 * dish of its own (`dish_id`), so taking the dinner off the week can take exactly those off the
 * list. `dish_id` is a loose pointer: that dish may have been removed or cleared since.
 */
export const mealPlans = pgTable(
  "meal_plans",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(), // "2026-12-26", a calendar day at home
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    people: integer("people").notNull(),
    listId: text("list_id")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    dishId: text("dish_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("meal_plans_owner_day_idx").on(t.ownerId, t.day)],
);

/** Learned categorization: a user's manual move teaches the next auto-sort. */
export const categorizeRules = pgTable(
  "categorize_rules",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    ownerId: text("owner_id").references(() => user.id, { onDelete: "cascade" }), // null = global
    normalizedName: text("normalized_name").notNull(),
    categoryKey: text("category_key")
      .notNull()
      .references(() => categories.key),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("categorize_rules_owner_norm_idx").on(t.ownerId, t.normalizedName)],
);

/** Learned shop: a user moving an item to another shop teaches where it goes next time. */
export const storeRules = pgTable(
  "store_rules",
  {
    id: text("id").primaryKey().$defaultFn(() => createId()),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    normalizedName: text("normalized_name").notNull(),
    store: text("store").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("store_rules_owner_norm_idx").on(t.ownerId, t.normalizedName)],
);

/** Machine-translation memory for item names (normalized key → EN + PT). */
export const translations = pgTable("translations", {
  key: text("key").primaryKey(),
  en: text("en").notNull(),
  pt: text("pt").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
