import { test } from "node:test";
import assert from "node:assert/strict";
import { withDatasetDefaults } from "./demo-store";
import { TABLES, mapReddit } from "./supabase-store";

test("reddit_items: mapped tolerantly, unknown themes and sentiments dropped", () => {
  const r = mapReddit({ id: "t1_x", brand_id: "b", kind: "comment", thread_id: "t3_y", text: "hi", upvotes: "7", themes: ["taste", "nope"], sentiment: "angry", created_at: "2026-01-01T00:00:00Z" });
  assert.equal(r.upvotes, 7);
  assert.deepEqual(r.themes, ["taste"]);
  assert.equal(r.sentiment, "neutral");
  assert.equal(r.kind, "comment");
  assert.ok((TABLES as readonly string[]).includes("reddit_items"));
});

test("reddit defaults to [] when a fixture has none", () => {
  const d = withDatasetDefaults({ client: {} } as Record<string, unknown>);
  assert.deepEqual(d.reddit, []);
});
