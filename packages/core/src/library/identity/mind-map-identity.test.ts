import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { toTextSearch } from "./_utils/text-search-sql";
import { getMindMapIdentitySearch } from "./kinds/mind-map-identity";

const structure = { branches: [], centralIdea: "", comparison: null, summary: "", title: "" };

async function chapterWithMap({
  checked = true,
  ownerId = null,
  title,
}: {
  checked?: boolean;
  ownerId?: string | null;
  title: string;
}) {
  const chapter = await libraryChapterFixture({
    ownerId,
    title,
    visibility: ownerId ? "private" : "public",
  });

  await db
    .insert(tables.chapterMindMaps)
    .values({
      chapterId: chapter.id,
      imageCheckedAt: checked ? new Date() : null,
      imageUrl: "https://blob.test/mind-map.webp",
      language: "en",
      status: "completed",
      structure,
      thumbnailUrl: "https://blob.test/mind-map-thumb.webp",
    });

  return chapter;
}

function search(title: string) {
  const found = getMindMapIdentitySearch({ kind: "mindMap", language: "en", scope: "", title });
  const text = toTextSearch({ language: "en", terms: [title] });

  return {
    candidates: () => (text ? found.findCandidateIds(text) : Promise.resolve([])),
    exact: () => found.findExact(),
  };
}

describe("mind map identity", () => {
  it("never offers a private chapter's finished map, whatever its title", async () => {
    const owner = await userFixture();
    const title = `Osmosis ${randomUUID().slice(0, 8)}`;
    const chapter = await chapterWithMap({ ownerId: owner.id, title });

    await expect(search(title).exact()).resolves.toBeNull();
    await expect(search(title).candidates()).resolves.not.toContain(chapter.id);
  });

  it("offers a public chapter's map only once its picture passed its check", async () => {
    const title = `Diffusion ${randomUUID().slice(0, 8)}`;
    const unchecked = await chapterWithMap({ checked: false, title });

    await expect(search(title).exact()).resolves.toBeNull();
    await expect(search(title).candidates()).resolves.not.toContain(unchecked.id);

    const checked = await chapterWithMap({ title });

    await expect(search(title).exact()).resolves.toBe(checked.id);
    await expect(search(title).candidates()).resolves.toContain(checked.id);
  });

  it("never offers a private map, even under a public title's words", async () => {
    const owner = await userFixture();
    const title = `Tectonic plates ${randomUUID().slice(0, 8)}`;

    const map = foundRow(
      await db
        .insert(tables.mindMaps)
        .values({
          identityKey: title.toLowerCase(),
          imageCheckedAt: new Date(),
          language: "en",
          normalizedTitle: title.toLowerCase(),
          ownerId: owner.id,
          scope: "",
          status: "completed",
          title,
          visibility: "private",
        })
        .returning(),
    );

    await expect(search(title).exact()).resolves.toBeNull();
    await expect(search(title).candidates()).resolves.not.toContain(map.id);
  });
});
