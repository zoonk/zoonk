import { describe, expect, it } from "vitest";
import { readSharedLibrary } from "../access/shared-library";
import { loadReadingTexts } from "./load-reading-texts";

const readTexts = () =>
  readSharedLibrary((db) =>
    db.query.readingTexts.findMany({ columns: { updatedAt: false }, orderBy: { key: "asc" } }),
  );

describe(loadReadingTexts, () => {
  it("keeps every row the second time, each with how its level was measured", async () => {
    const { loaded } = await loadReadingTexts();
    const first = await readTexts();
    await loadReadingTexts();

    expect(first.length).toBeGreaterThanOrEqual(loaded);
    await expect(readTexts()).resolves.toStrictEqual(first);

    expect(first.find(({ key }) => key === "en-the-north-wind-and-the-sun")).toMatchObject({
      author: "Aesop",
      language: "en",
      level: 6.1,
      measure: "Flesch-Kincaid",
      words: 219,
    });
  });
});
