import { describe, expect, it } from "vitest";
import { GET as get } from "./route";

function getMap(id: string, etag?: string) {
  return get(
    new Request(`https://api.example/v1/base-maps/${id}`, {
      headers: etag ? { "If-None-Match": etag } : {},
    }),
    { params: Promise.resolve({ baseMapId: id }) },
  );
}

describe("public base maps", () => {
  it("returns only geometry with a strong representation ETag and public caching", async () => {
    const response = await getMap("brazil-regions");

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=86400, s-maxage=86400");
    expect(response.headers.get("ETag")).toMatch(/^"[a-f0-9]{64}"$/u);

    const drawing = await response.json();

    expect(drawing).not.toHaveProperty("projection");
    expect(drawing).not.toHaveProperty("places");
    expect(drawing.regions).toHaveLength(5);
    expect(drawing.regions[0]).toHaveProperty("box");

    const cached = await getMap("brazil-regions", response.headers.get("ETag") ?? "");

    expect(cached.status).toBe(304);
    await expect(cached.text()).resolves.toBe("");
    expect(cached.headers.get("ETag")).toBe(response.headers.get("ETag"));

    const stale = await getMap("brazil-regions", '"stale"');

    expect(stale.status).toBe(200);
  });

  it("handles weak validators, lists, and wildcard validators", async () => {
    const response = await getMap("world");
    const etag = response.headers.get("ETag");

    const weak = await getMap("world", `"old", W/${etag}`);

    expect(weak.status).toBe(304);

    const wildcard = await getMap("world", "*");

    expect(wildcard.status).toBe(304);
  });

  it("returns 404 for unknown and inherited property names", async () => {
    const unknown = await getMap("unknown");

    expect(unknown.status).toBe(404);

    const inherited = await getMap("constructor");

    expect(inherited.status).toBe(404);
  });
});
