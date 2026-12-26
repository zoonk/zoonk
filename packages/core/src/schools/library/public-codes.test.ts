import { eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { writeItems, writePlan } from "../_test-utils/written-item";
import { changeSharedLibrary } from "../access/shared-library";
import { getPublicCodePage, listPublicCodes } from "./public-codes";

async function listMine({ first, second, third }: Awaited<ReturnType<typeof writeItems>>) {
  const codes = await listPublicCodes();
  return codes.filter(({ itemId }) => [first, second, third].includes(itemId));
}

describe("the public page of a code", () => {
  it("is there only once a class was written and checked, in its curriculum's own language", async () => {
    const items = await writeItems();
    await writePlan({ itemId: items.second, status: "stopped" });
    await writePlan({ itemId: items.third, language: "pt" });

    await expect(listMine(items)).resolves.toMatchObject([
      { itemId: items.first, language: "en", where: "world" },
    ]);

    await expect(getPublicCodePage({ itemId: items.second, language: "en" })).resolves.toBeNull();
  });

  it("never shows a publisher's words we may not copy, and leads to the next written one", async () => {
    const items = await writeItems();
    await writePlan({ itemId: items.third });

    await changeSharedLibrary((db) =>
      db
        .update(tables.curriculumFrameworks)
        .set({ textUse: "ownWords" })
        .where(eq(tables.curriculumFrameworks.publisherId, items.curriculum)),
    );

    const page = await getPublicCodePage({ itemId: items.first, language: "en" });

    expect(page).toMatchObject({
      item: { text: null, title: "Item 1" },
      next: [{ title: "Item 3" }],
    });

    expect(JSON.stringify(page)).not.toContain("What item");
  });

  it("asks what the class asks, and gives a student who finds it none of the answers", async () => {
    const items = await writeItems();
    const page = await getPublicCodePage({ itemId: items.first, language: "en" });

    expect(page?.plan.content).toMatchObject({
      check: [{ options: [{ text: "One half" }, { text: "One quarter" }] }],
      worksheet: { exercises: [{ text: "Shade a third of the strip." }] },
    });

    expect(JSON.stringify(page)).not.toMatch(
      /isCorrect|Compares the folds|Counts the parts|Two of the six pieces|Shades three pieces/u,
    );
  });
});
