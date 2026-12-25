"use client";

import Link from "next/link";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Camera,
  ChevronRight,
  ClipboardPaste,
  Link2,
  LoaderCircle,
  Pencil,
  Plus,
  RotateCw,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import { removeRecipeImport, retryRecipeImport, startRecipeImport } from "@/lib/actions/recipe-imports";
import { linkHost, videoLink } from "@/lib/recipes/link";
import { isPhoto, shrinkPhoto } from "@/lib/recipes/photo";
import { fill } from "@/lib/i18n/strings";
import { useT } from "./LangProvider";
import { RecipeCard } from "./RecipeCard";
import { useToast } from "./Toast";
import { Sheet } from "./ui/Sheet";

type Recipe = { id: string; name: string; count: number; servings: number; dishId: string | null };
type Import = { id: string; url: string; status: string; error: string | null };

/** How often the page asks "is my recipe ready?" while a video is being read. */
const POLL_MS = 4000;

/**
 * The Recipes tab: your recipes and "＋ New". For accounts that may, New asks how: from a photo of a
 * cookbook page, from an Instagram / TikTok / YouTube link (a worker on the server reads both), or
 * typed. The card for a photo or link appears at once (optimistic) and says what is happening in words;
 * the page then looks again every few seconds until the recipe (or a reason) is there.
 */
export function RecipesBoard({
  recipes,
  imports,
  canImport,
}: {
  recipes: Recipe[];
  imports: Import[];
  canImport: boolean;
}) {
  const tr = useT();
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false); // the "New recipe" sheet…
  const [step, setStep] = useState<"how" | "link">("how"); // …and which page of it
  const camera = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [shown, addOptimistic] = useOptimistic(imports, (state: Import[], url: string) =>
    state.some((i) => i.url === url) ? state : [...state, { id: `new:${url}`, url, status: "queued", error: null }],
  );
  // Recipes that were here when the tab opened; one that turns up later just arrived → it pulses.
  const [seen] = useState(() => new Set(recipes.map((r) => r.id)));
  const announced = useRef(new Set<string>());
  const waiting = imports.some((i) => i.status !== "failed");

  // Look again while a video is being read — only while this page is actually on screen.
  useEffect(() => {
    if (!waiting) return;
    const look = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(look, POLL_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [waiting, router]);

  // Say so once when a recipe arrives.
  useEffect(() => {
    const arrived = recipes.find((r) => !seen.has(r.id) && !announced.current.has(r.id));
    if (!arrived) return;
    announced.current.add(arrived.id);
    toast({
      message: fill(tr("importReady"), { name: arrived.name }),
      action: { label: tr("open"), icon: "open", run: () => router.push(`/recipes/${arrived.id}`) },
    });
  }, [recipes, seen, toast, tr, router]);

  function close() {
    setOpen(false);
    setError(null);
  }

  function submit() {
    const link = videoLink(text);
    if (!link.ok) {
      setError(tr(link.error === "no_link" ? "linkNone" : "linkNotSupported"));
      return;
    }
    close();
    setText("");
    startTransition(async () => {
      addOptimistic(link.url);
      try {
        const r = await startRecipeImport({ text: link.url });
        if (!r.ok) {
          toast({ message: tr(r.error === "too_many" ? "importTooMany" : r.error === "off" ? "couldNotSave" : "linkNotSupported") });
        } else if ("existing" in r) {
          const id = r.existing;
          toast({
            message: tr("importAlready"),
            action: { label: tr("open"), icon: "open", run: () => router.push(`/recipes/${id}`) },
          });
        }
      } catch {
        toast({ message: tr("couldNotSave") });
      }
    });
  }

  function sendPhoto(file: File | undefined) {
    if (!file) return;
    close();
    startTransition(async () => {
      addOptimistic("photo:new");
      try {
        const res = await fetch("/api/recipe-imports/photo", {
          method: "POST",
          headers: { "Content-Type": "image/jpeg" },
          body: await shrinkPhoto(file),
        });
        if (!res.ok) toast({ message: tr(res.status === 429 ? "importTooMany" : "couldNotSave") });
        router.refresh();
      } catch {
        toast({ message: tr("photoCantRead") });
      }
    });
  }

  async function paste() {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip.trim()) {
        setText(clip.trim());
        setError(null);
      }
    } catch {
      // no permission — the box is right there to paste into by hand
    }
  }

  const act = (run: () => Promise<unknown>) =>
    startTransition(async () => {
      try {
        await run();
      } catch {
        toast({ message: tr("couldNotSave") });
      }
    });

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{tr("recipes")}</h1>
        {canImport ? (
          <button
            type="button"
            onClick={() => {
              setStep("how");
              setOpen(true);
            }}
            className={NEW}
          >
            <Plus className="size-4" strokeWidth={2.6} aria-hidden />
            {tr("newShort")}
          </button>
        ) : (
          <Link href="/recipes/new" className={NEW}>
            <Plus className="size-4" strokeWidth={2.6} aria-hidden />
            {tr("newShort")}
          </Link>
        )}
        {/* No `capture`: the phone then offers both the camera and a picture you already have. */}
        <input
          ref={camera}
          type="file"
          accept="image/*"
          className="hidden"
          aria-hidden
          tabIndex={-1}
          onChange={(e) => {
            sendPhoto(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      {shown.length > 0 && (
        <ul className="flex flex-col gap-2">
          {shown.map((i) => (
            <li key={i.id}>
              <ImportCard
                item={i}
                onRetry={() => act(() => retryRecipeImport({ id: i.id }))}
                onRemove={() => act(() => removeRecipeImport({ id: i.id }))}
              />
            </li>
          ))}
        </ul>
      )}

      {recipes.length === 0 && shown.length === 0 ? (
        <div className="mt-2 flex flex-col items-center gap-3 rounded-3xl border border-hairline bg-surface px-6 py-14 text-center">
          <div className="grid size-14 place-items-center rounded-2xl bg-surface-2 text-muted">
            <BookOpen className="size-7" />
          </div>
          <p className="text-base font-medium">{tr("noRecipes")}</p>
          <p className="max-w-[18rem] text-sm text-muted">{tr("noRecipesBody")}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {recipes.map((r) => (
            <li key={r.id}>
              <RecipeCard {...r} fresh={!seen.has(r.id)} />
            </li>
          ))}
        </ul>
      )}

      <Sheet
        open={open}
        onClose={close}
        title={tr(step === "how" ? "newRecipeHow" : "recipeFromLink")}
        footer={
          step === "link" && (
          <button
            type="button"
            onClick={submit}
            className="flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-brand px-4 text-base font-semibold text-on-brand transition-opacity hover:opacity-90"
          >
            <Link2 className="size-4" strokeWidth={2.6} aria-hidden />
            {tr("getRecipe")}
          </button>
          )
        }
      >
        {step === "how" ? (
          <ul className="flex flex-col gap-2 pt-2">
            <HowRow icon={Camera} label={tr("fromPhoto")} hint={tr("fromPhotoHint")} onClick={() => camera.current?.click()} />
            <HowRow icon={Link2} label={tr("fromLink")} hint={tr("fromLinkHint")} onClick={() => setStep("link")} />
            <HowRow icon={Pencil} label={tr("typeIt")} onClick={() => router.push("/recipes/new")} />
          </ul>
        ) : (
        <div className="flex flex-col gap-3 pt-2">
          <div className="flex items-center gap-2 rounded-2xl border border-hairline bg-bg p-1.5">
            <input
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={tr("pasteLinkPlaceholder")}
              aria-label={tr("pasteLinkPlaceholder")}
              aria-invalid={!!error}
              inputMode="url"
              enterKeyHint="go"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="h-11 min-w-0 flex-1 bg-transparent px-3 text-base text-fg outline-none placeholder:text-muted"
            />
            <button
              type="button"
              onClick={paste}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-surface-2 px-3.5 text-sm font-semibold text-fg transition-colors hover:bg-hairline"
            >
              <ClipboardPaste className="size-4" aria-hidden />
              {tr("paste")}
            </button>
          </div>
          {error ? (
            <p role="alert" className="flex items-start gap-1.5 text-sm font-medium text-over">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {error}
            </p>
          ) : (
            <p className="text-sm text-muted">{tr("linkSites")}</p>
          )}
        </div>
        )}
      </Sheet>
    </section>
  );
}

const NEW =
  "flex min-h-11 items-center gap-1 rounded-full bg-brand px-4 text-sm font-semibold text-on-brand transition-opacity hover:opacity-90";

/** One way to make a new recipe: icon, words, and a line that says what it takes. */
function HowRow({ icon: Icon, label, hint, onClick }: { icon: LucideIcon; label: string; hint?: string; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-hairline bg-surface px-3 text-left transition-colors hover:bg-surface-2"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2">
          <Icon className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">{label}</span>
          {hint && <span className="block text-xs text-muted">{hint}</span>}
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
      </button>
    </li>
  );
}

/**
 * One photo or pasted link. Two looks, told apart by icon, words and border style (never colour alone):
 * being read = spinner + "Reading the video…", dashed border; failed = warning sign + the reason
 * + "Try again" / "Remove".
 */
function ImportCard({ item, onRetry, onRemove }: { item: Import; onRetry: () => void; onRemove: () => void }) {
  const tr = useT();
  const photo = isPhoto(item.url);
  const host = photo ? tr("photoLabel") : linkHost(item.url);
  const failed = item.status === "failed";
  const unsaved = item.id.startsWith("new:"); // still on its way to the server: nothing to act on yet

  if (failed) {
    return (
      <div className="flex flex-col gap-2 rounded-2xl border border-over/50 bg-surface p-3" role="status">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-over/10 text-over">
            <TriangleAlert className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-snug">
              {tr(
                item.error === "not_a_recipe"
                  ? photo ? "photoNoRecipe" : "importNoRecipe"
                  : photo ? "photoCantRead" : "importCantRead",
              )}
            </span>
            <span className="block truncate text-xs text-muted">{host}</span>
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onRetry}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-hairline text-sm font-semibold transition-colors hover:bg-surface-2"
          >
            <RotateCw className="size-4" aria-hidden />
            {tr("tryAgain")}
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-hairline text-sm font-semibold transition-colors hover:bg-surface-2"
          >
            <X className="size-4" aria-hidden />
            {tr("remove")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="import-in flex items-center gap-3 rounded-2xl border border-dashed border-muted/60 bg-surface p-1.5 pl-3"
      role="status"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted">
        <LoaderCircle className="size-5 animate-spin" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 py-1">
        <span className="block text-[15px] font-semibold leading-snug">{tr(photo ? "photoReading" : "importReading")}</span>
        <span className="block truncate text-xs text-muted">
          {tr("importAboutMinute")} · {host}
        </span>
      </span>
      <button
        type="button"
        onClick={onRemove}
        disabled={unsaved}
        aria-label={tr("remove")}
        className="grid size-11 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-40"
      >
        <X className="size-5" />
      </button>
    </div>
  );
}
