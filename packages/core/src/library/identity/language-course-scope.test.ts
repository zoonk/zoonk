import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { normalizeString } from "@zoonk/utils/string";
import { describe, expect, it } from "vitest";
import { LIBRARY_OWNER } from "../_utils/content-organization";
import { uniqueWord } from "./_test-utils/identity-mocks";
import { toTextSearch } from "./_utils/text-search-sql";
import { getChapterIdentitySearch } from "./kinds/chapter-identity";
import { getCourseIdentitySearch } from "./kinds/course-identity";
import { getLessonIdentitySearch } from "./kinds/lesson-identity";

const scope = { language: "pt", ownerId: null, targetLanguage: "es", teamId: null };

describe("a language's own course", () => {
  it("never holds or borrows what an exam's course teaches of that language", async () => {
    const organization = await aiOrganizationFixture();
    const title = `Espanhol ${uniqueWord()}`;
    const search = toTextSearch({ language: "pt", terms: [title] });

    if (!search) {
      throw new Error("Expected a searchable title");
    }

    const attrs = {
      language: "pt",
      normalizedTitle: normalizeString(title),
      organizationId: organization.id,
      targetLanguage: "es",
      title,
    };

    const [own, exam] = await Promise.all([
      courseFixture({ ...attrs, format: "language" }),
      courseFixture({ ...attrs, format: "core" }),
    ]);

    const [ownChapter, examChapter] = await Promise.all(
      [own, exam].map((course) =>
        libraryChapterFixture({
          homeCourseId: course.id,
          language: "pt",
          targetLanguage: "es",
          title,
        }),
      ),
    );

    const [ownLesson, examLesson] = await Promise.all(
      [ownChapter, examChapter].map((chapter) =>
        libraryLessonFixture({
          homeChapterId: chapter?.id,
          language: "pt",
          targetLanguage: "es",
          title,
        }),
      ),
    );

    // Another course asks, since a course never borrows what it already teaches.
    const [asking, examAsking] = await Promise.all([
      courseFixture({ ...attrs, format: "language", normalizedTitle: `${title} a` }),
      courseFixture({ ...attrs, format: "core", normalizedTitle: `${title} b` }),
    ]);

    const findIds = async (course: { id: string }) => {
      const request = {
        ...scope,
        course: { contentOwner: LIBRARY_OWNER, id: course.id, title },
        description: title,
        level: "beginner" as const,
        title,
      };

      const [chapters, lessons] = await Promise.all([
        getChapterIdentitySearch({ ...request, kind: "chapter", objectives: [] }).findCandidateIds(
          search,
        ),
        getLessonIdentitySearch({
          ...request,
          kind: "lesson",
          skills: [{ id: crypto.randomUUID(), name: title }],
        }).findCandidateIds(search),
      ]);

      return { chapters: new Set(chapters), lessons: new Set(lessons) };
    };

    await expect(findIds(asking)).resolves.toStrictEqual({
      chapters: new Set([ownChapter?.id]),
      lessons: new Set([ownLesson?.id]),
    });

    await expect(findIds(examAsking)).resolves.toStrictEqual({
      chapters: new Set([ownChapter?.id, examChapter?.id]),
      lessons: new Set([ownLesson?.id, examLesson?.id]),
    });

    const courseFor = (format: "core" | "language") =>
      getCourseIdentitySearch({ ...scope, format, kind: "course", title });

    await expect(courseFor("language").findExact()).resolves.toBe(own.id);
    await expect(courseFor("core").findExact()).resolves.toBe(exam.id);
    await expect(courseFor("language").findCandidateIds(search)).resolves.not.toContain(exam.id);
    await expect(courseFor("core").findCandidateIds(search)).resolves.not.toContain(own.id);
  });
});
