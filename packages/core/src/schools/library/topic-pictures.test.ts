import { randomUUID } from "node:crypto";
import { eq, tables } from "@zoonk/db";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { lessonIconFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { listSkillPictures } from "../../library/skills/list-skill-pictures";
import { makeCurriculum } from "../_test-utils/followed-items";
import { changeSharedLibrary } from "../access/shared-library";
import { listItemNames } from "./shared-items";

async function writtenLesson(attrs: Parameters<typeof libraryLessonFixture>[0] = {}) {
  return libraryLessonFixture({ contentStatus: "completed", ...attrs });
}

async function teachItem(itemId: string, lessonIds: readonly string[]) {
  await changeSharedLibrary((client) =>
    client
      .insert(tables.curriculumItemLessons)
      .values(
        lessonIds.map((lessonId) => ({
          checkedAt: new Date(),
          itemId,
          lessonId,
          parts: ["all of it"],
        })),
      ),
  );
}

describe("the picture of what's taught", () => {
  it("shows a topic by its own picture until a lesson has one, and by none when it isn't drawn", async () => {
    const [{ itemIds }, own, lessons] = await Promise.all([
      makeCurriculum({ items: 3 }),
      lessonIconFixture(),
      lessonIconFixture(),
    ]);

    const [unwritten = "", taught = "", undrawn = ""] = itemIds;

    await changeSharedLibrary(async (client) => {
      for (const id of [unwritten, taught, undrawn]) {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await client
          .update(tables.curriculumItems)
          .set({ picture: id === undrawn ? "a picture nobody drew" : own.name })
          .where(eq(tables.curriculumItems.id, id));
      }
    });

    const lesson = await writtenLesson({ iconId: lessons.id });
    await teachItem(taught, [lesson.id]);

    const names = await listItemNames(itemIds.toSorted());
    const urlOf = (itemId: string) => names.find(({ id }) => id === itemId)?.picture?.url;

    expect(urlOf(unwritten)).toBe(own.url);
    expect(urlOf(taught)).toBe(lessons.url);
    expect(urlOf(undrawn)).toBeUndefined();
  });

  it("shows a topic by the first lesson that teaches it, and one with nothing by none", async () => {
    const [{ itemIds }, chapter, first, second] = await Promise.all([
      makeCurriculum({ items: 2 }),
      libraryChapterFixture(),
      lessonIconFixture(),
      lessonIconFixture(),
    ]);

    const [taught = "", unwritten = ""] = itemIds;

    // Written the other way round, so only the chapter says which comes first.
    const later = await writtenLesson({ iconId: second.id });
    const earlier = await writtenLesson({ iconId: first.id });
    const bare = await writtenLesson();

    await Promise.all(
      [bare, earlier, later].map((lesson, position) =>
        chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
      ),
    );

    await teachItem(taught, [later.id, earlier.id, bare.id]);
    const names = await listItemNames([taught, unwritten].toSorted());

    expect(names.find(({ id }) => id === taught)?.picture?.url).toBe(first.url);
    expect(names.find(({ id }) => id === unwritten)?.picture).toBeNull();
  });

  it("never shows a skill by a lesson a company keeps to itself", async () => {
    const [organization, kept, shared, skill] = await Promise.all([
      organizationFixture({ slug: `kept-${randomUUID()}` }),
      lessonIconFixture(),
      lessonIconFixture(),
      skillFixture(),
    ]);

    const [own, everyones] = await Promise.all([
      writtenLesson({ iconId: kept.id, organizationId: organization.id, visibility: "private" }),
      writtenLesson({ iconId: shared.id }),
    ]);

    await lessonSkillFixture({ lessonId: own.id, skillId: skill.id });

    await expect(listSkillPictures([skill.id])).resolves.toStrictEqual(new Map());

    await lessonSkillFixture({ lessonId: everyones.id, skillId: skill.id });
    const pictures = await listSkillPictures([skill.id]);

    expect(pictures.get(skill.id)?.url).toBe(shared.url);
  });
});
