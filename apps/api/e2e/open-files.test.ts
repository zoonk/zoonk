import { randomUUID } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import { expect, test } from "@zoonk/e2e/fixtures";
import { createBearerLearner } from "./helpers/bearer";
import { getOpenedFilesPath } from "./helpers/opened-files";

const baseURL = process.env.E2E_BASE_URL ?? "";
const RUN_TIMEOUT_MS = 30_000;

test("the built API opens the tables of a spreadsheet, a document, a CSV and a PDF", async () => {
  const { api } = await createBearerLearner({ baseURL, prefix: "open-files" });
  const id = randomUUID();
  const path = getOpenedFilesPath(id);

  const response = await api.post("/v1/goal-understandings", {
    data: {
      goal: `open-files ${id}: towns.csv towns.docx towns.pdf towns.xlsx`,
      language: "en",
      timeZone: "UTC",
    },
  });

  expect(response.ok()).toBe(true);

  await expect
    .poll(() => readFile(path, "utf8").catch(() => ""), { timeout: RUN_TIMEOUT_MS })
    .not.toBe("");

  const towns = "Town 2010 2022, Harborview 1200 1450, Millbrook 860 910, Stonebridge 430 395";

  expect(JSON.parse(await readFile(path, "utf8"))).toStrictEqual([towns, towns, towns, towns]);

  await rm(path);
});
