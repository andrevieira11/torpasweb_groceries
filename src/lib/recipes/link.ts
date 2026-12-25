/** Longest link we keep on a recipe. */
export const MAX_LINK_LENGTH = 500;

/**
 * A link someone typed or pasted for a recipe → a plain web address that is safe to show as a link,
 * or null. Only http(s): a "javascript:" or "data:" address must never reach an href. A bare
 * "instagram.com/reel/…" gets https:// put in front.
 */
export function cleanSourceUrl(raw: string | null | undefined): string | null {
  const text = (raw ?? "").trim();
  if (!text || text.length > MAX_LINK_LENGTH || /\s/.test(text)) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (!url.hostname.includes(".")) return null; // "abc" is not a site
  return url.href.length > MAX_LINK_LENGTH ? null : url.href;
}

/** "instagram.com" from a saved link, for the button that opens it ("" if it cannot be read). */
export function linkHost(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** The sites a recipe can be read from. */
export type VideoSite = "instagram" | "tiktok" | "youtube";
export type VideoLink =
  | { ok: true; url: string; site: VideoSite }
  | { ok: false; error: "no_link" | "not_supported" };

const ID = "[A-Za-z0-9_-]";

/** One address → the canonical link of ONE video on a site we read, or null. */
function oneVideo(raw: string): { url: string; site: VideoSite } | null {
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase().replace(/^(?:www|m|mobile)\./, "");
  const path = u.pathname.replace(/\/+$/, "");
  let m: RegExpMatchArray | null;

  if (host === "youtu.be") {
    if ((m = path.match(new RegExp(`^/(${ID}{6,20})$`)))) {
      return { site: "youtube", url: `https://www.youtube.com/watch?v=${m[1]}` };
    }
    return null;
  }
  if (host === "youtube.com") {
    if ((m = path.match(new RegExp(`^/shorts/(${ID}{6,20})$`)))) {
      return { site: "youtube", url: `https://www.youtube.com/shorts/${m[1]}` };
    }
    if ((m = path.match(new RegExp(`^/(?:live|embed)/(${ID}{6,20})$`)))) {
      return { site: "youtube", url: `https://www.youtube.com/watch?v=${m[1]}` };
    }
    const v = u.searchParams.get("v") ?? "";
    if (path === "/watch" && new RegExp(`^${ID}{6,20}$`).test(v)) {
      return { site: "youtube", url: `https://www.youtube.com/watch?v=${v}` };
    }
    return null; // channels, playlists, searches: not one video
  }
  if (host === "instagram.com") {
    // The share sheet's short form first ("share" is not a username); the worker follows it,
    // staying on instagram.com. Its code is not the reel's own code, so it is kept as it is.
    if ((m = path.match(new RegExp(`^/share/(?:(reel|p)/)?(${ID}{5,40})$`)))) {
      return { site: "instagram", url: `https://www.instagram.com/share/${m[1] ? `${m[1]}/` : ""}${m[2]}/` };
    }
    if ((m = path.match(new RegExp(`^(?:/[A-Za-z0-9._]{1,30})?/(reels?|tv|p)/(${ID}{5,40})$`)))) {
      const kind = m[1] === "p" ? "p" : "reel";
      return { site: "instagram", url: `https://www.instagram.com/${kind}/${m[2]}/` };
    }
    return null;
  }
  if (host === "tiktok.com") {
    if ((m = path.match(/^\/(@[A-Za-z0-9._]{1,40})\/video\/(\d{8,25})$/))) {
      return { site: "tiktok", url: `https://www.tiktok.com/${m[1]}/video/${m[2]}` };
    }
    if ((m = path.match(new RegExp(`^/t/(${ID}{5,20})$`)))) {
      return { site: "tiktok", url: `https://www.tiktok.com/t/${m[1]}/` };
    }
    return null;
  }
  if (host === "vm.tiktok.com" || host === "vt.tiktok.com") {
    if ((m = path.match(new RegExp(`^/(${ID}{5,20})$`)))) {
      return { site: "tiktok", url: `https://${host}/${m[1]}/` };
    }
    return null;
  }
  return null;
}

/**
 * Whatever was pasted ("Check this out! https://vm.tiktok.com/ZM…/ 😍", a bare
 * "instagram.com/reel/…?igsh=…") → the one video it points at, as a canonical https link with the
 * tracking bits removed. Only single videos on Instagram, TikTok and YouTube: the worker fetches
 * this address from inside the house, so nothing else may get through. The link is always BUILT
 * from the site and the video id that were recognised — the pasted text itself is never passed on.
 */
export function videoLink(text: string): VideoLink {
  const found = text.match(/(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:\/[^\s<>"'`]*)?/gi) ?? [];
  for (const raw of found.slice(0, 5)) {
    const hit = oneVideo(raw.replace(/[),.;!?]+$/, ""));
    if (hit) return { ok: true, ...hit };
  }
  return { ok: false, error: found.length > 0 ? "not_supported" : "no_link" };
}

/**
 * The link to keep on a recipe: a video we know is stored in its canonical form (so the same
 * video pasted two ways is recognised as "you already have this"), any other web link as typed.
 */
export function tidySourceUrl(raw: string | null | undefined): string | null {
  const url = cleanSourceUrl(raw);
  if (!url) return null;
  const video = videoLink(url);
  return video.ok ? video.url : url;
}
