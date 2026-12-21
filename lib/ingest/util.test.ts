import { test } from "node:test";
import assert from "node:assert/strict";
import { dayOrNull, isoOrNull, list, loose, mapLimit, median, normDomain, normHandle, parsePyLiteral } from "./util";

test("parsePyLiteral and loose", () => {
  assert.deepEqual(parsePyLiteral(`[{'a': True, "b": None, 'c': 1.5, 'd': ('x', "it's")}, -2]`), [
    { a: true, b: null, c: 1.5, d: ["x", "it's"] },
    -2,
  ]);
  assert.deepEqual(parsePyLiteral(`['caf\\u00e9', 'a\\'b']`), ["café", "a'b"]);
  assert.deepEqual(loose('["a"]'), ["a"]);
  assert.equal(loose("not a list"), "not a list");
  assert.equal(loose("[broken"), "[broken");
  assert.deepEqual(list("None"), []);
  assert.deepEqual(list(null), []);
});

test("dates", () => {
  assert.equal(isoOrNull("2026-12-21 11:48:26 +00:00"), "2026-12-21T11:48:26.000Z");
  assert.equal(isoOrNull("2025-02-11 08:00:00"), "2025-02-11T08:00:00.000Z");
  assert.equal(isoOrNull(1739260800), "2025-02-11T08:00:00.000Z");
  assert.equal(isoOrNull("garbage"), null);
  assert.equal(dayOrNull("2026-12-14T10:20:16.000Z"), "2026-12-14");
  assert.equal(dayOrNull(1739260800), "2025-02-11");
});

test("misc", () => {
  assert.equal(median([3, 1, 2, 10]), 2.5);
  assert.equal(normHandle("https://www.instagram.com/Yoga.Bars/?hl=en"), "yoga.bars");
  assert.equal(normHandle("@abc"), "abc");
  assert.equal(normDomain("https://WWW.Example.com/path"), "example.com");
});

test("mapLimit keeps order and limits concurrency", async () => {
  let live = 0;
  let peak = 0;
  const out = await mapLimit([5, 1, 3, 2], 2, async (x) => {
    live++;
    peak = Math.max(peak, live);
    await new Promise((r) => setTimeout(r, x));
    live--;
    return x * 2;
  });
  assert.deepEqual(out, [10, 2, 6, 4]);
  assert.equal(peak, 2);
});
