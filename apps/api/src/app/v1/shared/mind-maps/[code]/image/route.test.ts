import { randomUUID } from "node:crypto";
import { get } from "@vercel/blob";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as readSharedImage } from "./route";

const CODE = "0123456789ABCDEF";

function read(query: string) {
  const request = new Request(`http://localhost/v1/shared/mind-maps/${CODE}/image?${query}`);
  return readSharedImage(request as never, { params: Promise.resolve({ code: CODE }) });
}

describe("GET /v1/shared/mind-maps/{code}/image", () => {
  beforeEach(() => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");

    vi.mocked(get).mockImplementation(
      async () =>
        ({
          blob: { contentType: "image/webp", etag: "etag" },
          stream: new Response("picture").body,
        }) as never,
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("serves the picture, thumbnail and download only while the map is shared", async () => {
    const owner = await userFixture();
    const folder = `https://store.private.blob.vercel-storage.com/images/${owner.id}`;

    const map = foundRow(
      await db
        .insert(tables.mindMaps)
        .values({
          identityKey: randomUUID(),
          imageCheckedAt: new Date(),
          imageHeight: 1024,
          imageUrl: `${folder}/mind-map.webp`,
          imageWidth: 1024,
          language: "en",
          normalizedTitle: "my notes",
          ownerId: owner.id,
          scope: "",
          shareCode: CODE,
          status: "completed",
          thumbnailUrl: `${folder}/mind-map-thumb.webp`,
          title: "My notes",
          visibility: "private",
        })
        .returning(),
    );

    const views = ["size=full", "size=thumbnail", "download=true"];
    const shared = await Promise.all(views.map((query) => read(query)));

    expect(shared.map((response) => response.status)).toStrictEqual([200, 200, 200]);
    expect(shared[2]?.headers.get("content-disposition")).toContain("attachment");

    await db.update(tables.mindMaps).set({ shareCode: null }).where(eq(tables.mindMaps.id, map.id));

    const stopped = await Promise.all(views.map((query) => read(query)));

    expect(stopped.map((response) => response.status)).toStrictEqual([404, 404, 404]);
  });
});
