import { codeLanguageCatalogSchema } from "@zoonk/core/library/activities/programs/code-language-contract";
import { describe, expect, it } from "vitest";
import { GET as getCatalog } from "./route";

describe("GET /v1/code-languages", () => {
  it("publishes a cacheable catalog with syntax for a listing-only language", async () => {
    const response = getCatalog();
    const { languages } = codeLanguageCatalogSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=86400");

    expect(languages.find(({ id }) => id === "html")).toMatchObject({
      aliases: expect.arrayContaining(["htm", "svg"]),
      name: "HTML",
      syntax: { lineComments: [], requires: ["markup"] },
    });
  });
});
