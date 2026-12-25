# Recipes from a link or a photo

Paste the link of **one Instagram, TikTok or YouTube video** in Recipes → New → **From a link**. About a
minute later the recipe is in the list: name, ingredients with amounts (metric), steps, and a
button back to the video. Then **+ Dish** puts the ingredients on the shopping list as usual.

**From a photo** (same menu) does the same with one picture of a cookbook page, in about 10 seconds.
The picture goes to Claude, like the video text does, and is deleted from the app once it is read.

Honest limits:

- It reads the **caption and the spoken words**, not the picture. A video that shows amounts only
  as text on screen, or says none, comes in with blank amounts — fill them in with Edit.
- Private posts, photo posts, channels and playlists are refused ("Can't read this video").
- A video that isn't a recipe gives "No recipe in this video".
- Nothing is invented: an amount the video doesn't give stays blank.

## How it works

```
phone ── paste link ──▶ app: recipe_imports (queued)          the app never fetches the link
host cron (1/min) ─▶ worker.py ─▶ POST /api/recipe-imports/next      → { id, url } or 204
                      ├ yt-dlp            caption + title        (free)
                      ├ treg transcript   spoken words           (≈ $0.002, only when there are any)
                      └ claude -p         caption + words → JSON (no tools, empty folder)
                     POST /api/recipe-imports/<id>  { ok, recipe | error }
app: checks it all again → recipe saved for the person who pasted → the card turns into the recipe
```

The link is rebuilt from the site + video id before it is stored (`src/lib/recipes/link.ts`), so
the worker only ever opens a real video address on one of the three sites.

## Setup (server)

1. In `/software/Mrlist/.env`:
   ```
   RECIPE_WORKER_TOKEN=<openssl rand -hex 32>
   RECIPE_IMPORT_EMAILS=<the account's e-mail>[,<another>]
   ```
   Both empty = the feature is off: no button, the endpoints answer 503.
2. `docker compose pull app && docker compose up -d app` (never build here).
3. Cron for the user that owns the Claude login:
   ```
   * * * * * /usr/bin/python3 -I /software/Mrlist/ops/recipe-import/worker.py >> /software/logs/mrlist-recipes.log 2>&1
   ```
   The worker reads the token and `APP_PORT` from the repo's `.env`, exits quietly when the token is
   missing, and holds a lock so two never run at once.

Needs on the host: `python3`, `yt-dlp`, `treg` (optional — without it only captions are read) and
the `claude` CLI, logged in. Paths can be overridden: `MRLIST_URL`, `MRLIST_ENV_FILE`,
`MRLIST_YTDLP`, `MRLIST_TREG`, `MRLIST_CLAUDE`, `MRLIST_NODE_BIN`, `MRLIST_RECIPE_MODEL`
(default `sonnet`), `MRLIST_PAID_PER_DAY` (default 40 transcript calls a day).

## Safety

- Only the e-mails in `RECIPE_IMPORT_EMAILS` see the button or can queue; 5 waiting at most.
- The two worker endpoints: own secret, 404 for anything from a public address (so not reachable
  through Caddy), rate limit, 32 KB body cap. Check after a deploy:
  `curl -s -o /dev/null -w '%{http_code}' -X POST https://list.torpasweb.com/api/recipe-imports/next` → `404`.
- The video's text is untrusted. The model gets it fenced, has no tools and an empty folder, and
  its answer is validated twice; the worst a hostile caption can do is produce an odd recipe.
- A recipe always lands in the account that pasted the link — the owner comes from the import row.

## Test

`npm test` covers the link shapes, the step parser, the import clean-up and the local-caller check.
