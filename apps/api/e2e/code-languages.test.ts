import { randomUUID } from "node:crypto";
import { codeLanguageCatalogSchema } from "@zoonk/core/library/activities/programs/code-language-contract";
import { db, eq, matching, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { createBearerLearner } from "./helpers/bearer";
import { readBody } from "./helpers/response";

test("the syntax catalog is reachable without a session and can be cached", async ({ request }) => {
  const response = await request.get("/v1/code-languages");

  expect(response.headers()["cache-control"]).toMatch(/public, .*s-maxage=\d+/u);

  const catalog = await readBody({ response, schema: codeLanguageCatalogSchema, status: 200 });

  expect(catalog.languages).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        aliases: expect.arrayContaining(["rs"]),
        id: "rust",
        syntax: expect.objectContaining({ requires: ["singleQuotedChar"] }),
      }),
      expect.objectContaining({ id: "haskell", name: "Haskell" }),
    ]),
  );
});

test("unsupported program languages return 400 without recording usage", async ({ baseURL }) => {
  const { api, userId } = await createBearerLearner({
    baseURL: baseURL ?? "",
    prefix: "code-language",
  });

  try {
    const responses = await Promise.all(
      ["javascript", "unknown-language"].map((language) =>
        api.post("/v1/code-runs", { data: { code: "", language, requestId: randomUUID() } }),
      ),
    );

    expect(responses.map((response) => response.status())).toStrictEqual([400, 400]);

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "codeRun", userId })),
    ).resolves.toBe(0);

    await expect(db.$count(tables.codeRuns, eq(tables.codeRuns.userId, userId))).resolves.toBe(0);
  } finally {
    await api.dispose();
  }
});
