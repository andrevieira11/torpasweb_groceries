import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanSourceUrl, linkHost, tidySourceUrl, videoLink } from "./link";

test("web links are kept; a bare address gets https", () => {
  assert.equal(cleanSourceUrl(" https://youtube.com/shorts/abc123?si=x "), "https://youtube.com/shorts/abc123?si=x");
  assert.equal(cleanSourceUrl("www.instagram.com/reel/XYZ/"), "https://www.instagram.com/reel/XYZ/");
  assert.equal(cleanSourceUrl("http://example.com/a"), "http://example.com/a");
});

test("nothing that is not a plain web link gets through", () => {
  for (const bad of ["", "   ", null, undefined, "abc", "javascript:alert(1)", "data:text/html,x", "ftp://a.b/c",
    "https://user:pw@evil.com/", "two words.com", "https://" + "a".repeat(600) + ".com"]) {
    assert.equal(cleanSourceUrl(bad), null, String(bad));
  }
});

test("host for the button", () => {
  assert.equal(linkHost("https://www.tiktok.com/@a/video/1"), "tiktok.com");
  assert.equal(linkHost("nope"), "");
});

test("one video on Instagram, TikTok or YouTube → canonical link, tracking removed", () => {
  const cases: [string, string, string][] = [
    ["https://youtube.com/shorts/fTP18hTqwHc?is=Ys4WcXpNklqWS8XE", "youtube", "https://www.youtube.com/shorts/fTP18hTqwHc"],
    ["https://youtu.be/dQw4w9WgXcQ?si=abc", "youtube", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    ["m.youtube.com/watch?v=dQw4w9WgXcQ&list=PL123&t=4s", "youtube", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    ["https://www.instagram.com/reel/DT08m4kkX16/?igsh=MWx4", "instagram", "https://www.instagram.com/reel/DT08m4kkX16/"],
    ["https://www.instagram.com/broccoli_mum/reel/DT08m4kkX16", "instagram", "https://www.instagram.com/reel/DT08m4kkX16/"],
    ["https://www.instagram.com/p/DPwhVB-jo9k/", "instagram", "https://www.instagram.com/p/DPwhVB-jo9k/"],
    ["https://www.instagram.com/share/reel/BAxyz12345", "instagram", "https://www.instagram.com/share/reel/BAxyz12345/"],
    ["https://www.tiktok.com/@broccoli_mum/video/7678341895281446166?lang=en&q=x", "tiktok", "https://www.tiktok.com/@broccoli_mum/video/7678341895281446166"],
    ["Check this out! https://vm.tiktok.com/ZMabc123/ 😍", "tiktok", "https://vm.tiktok.com/ZMabc123/"],
    ["look (https://www.tiktok.com/t/ZTabc12/).", "tiktok", "https://www.tiktok.com/t/ZTabc12/"],
    ["HTTP://WWW.YOUTUBE.COM/shorts/fTP18hTqwHc", "youtube", "https://www.youtube.com/shorts/fTP18hTqwHc"],
  ];
  for (const [input, site, url] of cases) assert.deepEqual(videoLink(input), { ok: true, site, url }, input);
});

test("anything else is refused", () => {
  for (const text of [
    "https://example.com/recipe",
    "https://www.youtube.com/@ralston",
    "https://www.youtube.com/playlist?list=PL123",
    "https://www.youtube.com/results?search_query=oats",
    "https://www.instagram.com/broccoli_mum/",
    "https://www.tiktok.com/@broccoli_mum",
    "https://www.tiktok.com/@a/photo/7678341895281446166",
    "https://evil.com/youtube.com/shorts/fTP18hTqwHc",
    "https://youtube.com.evil.com/shorts/fTP18hTqwHc",
    "https://youtube.com@evil.com/shorts/fTP18hTqwHc",
    "https://youtube.com:8443/shorts/fTP18hTqwHc",
    "https://www.facebook.com/reel/123456789",
  ]) {
    assert.deepEqual(videoLink(text), { ok: false, error: "not_supported" }, text);
  }
  // a bare address of a box in the house is not even a link to us
  assert.deepEqual(videoLink("http://192.168.1.1/admin"), { ok: false, error: "no_link" });
  assert.deepEqual(videoLink("http://localhost:3002/api/recipe-imports/next"), { ok: false, error: "no_link" });
  assert.deepEqual(videoLink("no link here"), { ok: false, error: "no_link" });
  assert.deepEqual(videoLink(""), { ok: false, error: "no_link" });
});

test("the link is rebuilt from the video id, so nothing odd in the paste survives", () => {
  for (const text of [
    "https://user:pw@youtube.com/shorts/fTP18hTqwHc",
    "https://www.youtube.com/shorts/fTP18hTqwHc?x=http://192.168.1.1/&y=--exec",
    "https://www.youtube.com/shorts/fTP18hTqwHc#@evil.com",
  ]) {
    assert.deepEqual(videoLink(text), { ok: true, site: "youtube", url: "https://www.youtube.com/shorts/fTP18hTqwHc" }, text);
  }
});

test("the first video in the text wins over other addresses", () => {
  assert.deepEqual(videoLink("see example.com then https://youtu.be/dQw4w9WgXcQ"), {
    ok: true,
    site: "youtube",
    url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  });
});

test("a saved link: known videos in canonical form, other pages as typed", () => {
  assert.equal(tidySourceUrl("youtube.com/shorts/fTP18hTqwHc?si=x"), "https://www.youtube.com/shorts/fTP18hTqwHc");
  assert.equal(tidySourceUrl("https://www.pingodoce.pt/receitas/bacalhau/"), "https://www.pingodoce.pt/receitas/bacalhau/");
  assert.equal(tidySourceUrl("javascript:alert(1)"), null);
  assert.equal(tidySourceUrl(""), null);
});
