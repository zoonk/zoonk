import { db } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { buildImageReuseKey } from "@zoonk/utils/identity-key";
import { normalizeString } from "@zoonk/utils/string";
import { describe, expect, it } from "vitest";
import { listCoursesPage } from "../../courses/list-courses";
import { LIBRARY_OWNER } from "../_utils/content-organization";
import { LIBRARY_BANK, getBankFilter, lessonBank } from "../items/question-bank";
import { uniqueWord } from "./_test-utils/identity-mocks";
import { toTextSearch } from "./_utils/text-search-sql";
import { getCourseIdentitySearch } from "./kinds/course-identity";
import { getLessonIdentitySearch } from "./kinds/lesson-identity";

const general = { language: "en", ownerId: null, targetLanguage: null, teamId: null };

describe("content written for an age", () => {
  it("never reaches zoonk.com's catalog, plans or practice, though it shares its skills", async () => {
    const organization = await aiOrganizationFixture();
    const title = `Fractions on a strip ${uniqueWord()}`;
    const search = toTextSearch({ language: "en", terms: [title] });

    if (!search) {
      throw new Error("Expected a searchable title");
    }

    const [course, skill] = await Promise.all([
      courseFixture({
        isPublished: true,
        normalizedTitle: normalizeString(title),
        organizationId: organization.id,
        stage: "children",
        title,
      }),
      skillFixture({ name: title }),
    ]);

    const lessonRequest = {
      ...general,
      course: { contentOwner: LIBRARY_OWNER, id: course.id, title },
      description: title,
      kind: "lesson" as const,
      level: "beginner" as const,
      skills: [{ id: skill.id, name: skill.name }],
      title,
    };

    const lessonSearch = getLessonIdentitySearch(lessonRequest);

    const courseSearch = getCourseIdentitySearch({
      ...general,
      format: "core",
      kind: "course",
      title,
    });

    const chapter = await libraryChapterFixture({ homeCourseId: course.id, title });

    const lesson = await libraryLessonFixture({
      homeChapterId: chapter.id,
      identityKey: lessonSearch.identityKey,
      stage: "children",
      title,
    });

    const [childQuestion, everyonesQuestion] = await Promise.all([
      itemFixture({ skillId: skill.id, stage: "children" }),
      itemFixture({ skillId: skill.id }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    ]);

    await expect(courseSearch.findExact()).resolves.toBeNull();
    await expect(courseSearch.findCandidateIds(search)).resolves.not.toContain(course.id);
    await expect(lessonSearch.findExact()).resolves.toBeNull();
    await expect(lessonSearch.findCandidateIds(search)).resolves.not.toContain(lesson.id);

    const { courses: listed } = await listCoursesPage({ language: "en", limit: 100 });

    expect(listed.map(({ id }) => id)).not.toContain(course.id);

    const pick = (bank: Parameters<typeof getBankFilter>[0]) =>
      db.query.items.findMany({
        columns: { id: true },
        where: { AND: [getBankFilter(bank)], skillId: skill.id },
      });

    await expect(pick(LIBRARY_BANK)).resolves.toStrictEqual([{ id: everyonesQuestion.id }]);

    await expect(
      pick(lessonBank({ owner: LIBRARY_OWNER, stage: "children" })),
    ).resolves.toStrictEqual([{ id: childQuestion.id }]);
  });

  it("draws its own pictures, so a child never gets the one with adults in it", () => {
    const picture = {
      alt: "Three people share a pizza",
      canvas: "landscape" as const,
      language: null,
      prompt: "Three people around a pizza cut in eight",
    };

    expect(buildImageReuseKey({ ...picture, stage: "children" })).not.toBe(
      buildImageReuseKey(picture),
    );
  });
});
