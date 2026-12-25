import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, freeDishName, isDinner, shortDay, surprise, todayAtHome, weekFrom } from "./week";

test("today is the day at home, not the server's", () => {
  assert.equal(todayAtHome(new Date("2026-12-25T23:30:00Z")), "2026-12-25");
  assert.equal(todayAtHome(new Date("2026-07-01T23:30:00Z")), "2026-07-02"); // summer time
});
test("days roll over months, years and clock changes", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-03-27", 2), "2027-03-29");
  assert.deepEqual(weekFrom("2026-12-28").at(-1), "2027-01-03");
});
test("day labels in both languages", () => {
  assert.equal(shortDay("en", "2026-12-26"), "Sat 26");
  assert.equal(shortDay("pt", "2026-12-26"), "Sáb 26");
});
test("sweets are not dinner", () => {
  assert.equal(isDinner("🍪 Cookie dough blended oats"), false);
  assert.equal(isDinner("🍫 Frozen peanut butter yogurt bites"), false);
  assert.equal(isDinner("🍕 Pizza"), true);
  assert.equal(isDinner("Arroz de pato"), true);
});
test("surprise: fresh dinners first, never the one on show while there is another", () => {
  const r = [
    { id: "a", name: "🍕 Pizza" },
    { id: "b", name: "🍛 Curry" },
    { id: "c", name: "🍪 Cookies" },
  ];
  for (const x of [0, 0.5, 0.99]) {
    assert.equal(surprise(r, new Set(["a"]), null, () => x)?.id, "b");
    assert.equal(surprise(r, new Set(["a", "b"]), "a", () => x)?.id, "b");
    assert.equal(surprise([r[0]], new Set(), "a", () => x)?.id, "a");
  }
  assert.equal(surprise([], new Set(), null), null);
});
test("each planned dinner gets a dish of its own", () => {
  assert.equal(freeDishName("🍕 Pizza", []), "🍕 Pizza");
  assert.equal(freeDishName("🍕 Pizza", ["pizza"]), "🍕 Pizza 2");
  assert.equal(freeDishName("🍕 Pizza", ["🍕 Pizza", "🍕 Pizza 2"]), "🍕 Pizza 3");
  const long = "🍫 Chocolate peanut butter yogurt bites with extras";
  const second = freeDishName(long, [freeDishName(long, [])]);
  assert.ok(second.length <= 40 && second.endsWith(" 2"));
});
