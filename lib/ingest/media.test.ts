import { test } from "node:test";
import assert from "node:assert/strict";
import type { Fetcher } from "./http";
import { createMediaSaver, mediaPath, type MediaStorage } from "./media";

function memStorage() {
  const files = new Map<string, { bytes: Uint8Array; type: string }>();
  const storage: MediaStorage = {
    async upload(path, bytes, type) {
      files.set(path, { bytes, type });
    },
    publicUrl: (p) => `https://sb.example/storage/v1/object/public/media/${p}`,
  };
  return { files, storage };
}

const fetchReturning = (r: () => Response): Fetcher => (async () => r()) as Fetcher;
const allow = async (raw: string) => new URL(raw);

test("saves an image to <client>/<source>/<id>.jpg and returns the public URL", async () => {
  const { files, storage } = memStorage();
  const saver = createMediaSaver({
    storage,
    assertUrl: allow,
    fetcher: fetchReturning(() => new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } })),
  });
  const url = await saver.save({ client: "acme", source: "ig_posts", id: "Dg7O/ZG?", url: "https://cdn.example/x.jpg?sig=1" });
  assert.equal(url, "https://sb.example/storage/v1/object/public/media/acme/ig_posts/Dg7O_ZG_.jpg");
  assert.deepEqual([...files.get("acme/ig_posts/Dg7O_ZG_.jpg")!.bytes], [1, 2, 3]);
  assert.equal(files.get("acme/ig_posts/Dg7O_ZG_.jpg")!.type, "image/jpeg");
  assert.equal(mediaPath({ client: "../x", source: "s", id: "1" }), "__x/s/1.jpg");
});

test("rejects non-images, oversize bodies, HTTP errors and blocked URLs", async () => {
  const { files, storage } = memStorage();
  const req = { client: "c", source: "meta_ads", id: "1", url: "https://cdn.example/a" };
  const mk = (r: () => Response, assertUrl = allow) => createMediaSaver({ storage, assertUrl, fetcher: fetchReturning(r), maxBytes: 10 });
  await assert.rejects(mk(() => new Response("<html>", { headers: { "content-type": "text/html" } })).save(req), /content-type/);
  await assert.rejects(mk(() => new Response("<svg/>", { headers: { "content-type": "image/svg+xml" } })).save(req), /content-type/);
  await assert.rejects(
    mk(() => new Response(new Uint8Array(11), { headers: { "content-type": "image/png" } })).save(req),
    /larger than 10 bytes/,
  );
  await assert.rejects(
    mk(() => new Response(new Uint8Array(1), { headers: { "content-type": "image/png", "content-length": "999" } })).save(req),
    /larger than/,
  );
  await assert.rejects(mk(() => new Response("", { status: 403 })).save(req), /HTTP 403/);
  await assert.rejects(
    mk(
      () => new Response(new Uint8Array(1), { headers: { "content-type": "image/png" } }),
      async () => {
        throw new Error("URL points to a private host.");
      },
    ).save(req),
    /private host/,
  );
  assert.equal(files.size, 0);
});

test("passes a deadline to the fetcher", async () => {
  const { storage } = memStorage();
  let seen = 0;
  const fetcher = (async (_u: string | URL, _i?: RequestInit, timeoutMs?: number) => {
    seen = timeoutMs ?? 0;
    return new Response(new Uint8Array(1), { headers: { "content-type": "image/webp" } });
  }) as Fetcher;
  await createMediaSaver({ storage, fetcher, assertUrl: allow, timeoutMs: 1234 }).save({ client: "c", source: "s", id: "i", url: "https://x.example/i" });
  assert.equal(seen, 1234);
});
