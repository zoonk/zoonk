import { db } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { brandFixture } from "@zoonk/testing/fixtures/products";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { type OutlineChapter, saveOutlineChapter } from "../curriculum/save-outline-chapter";
import {
  getCandidateIds,
  mockDecision,
  mockSearchTerms,
  uniqueWord,
} from "./_test-utils/identity-mocks";
import { type IdentityCourse } from "./_utils/identity-requests";
import { resolveLibraryIdentity } from "./resolve-library-identity";

async function identityCourse(organizationId: string | null): Promise<IdentityCourse> {
  const { id, title } = await courseFixture({ organizationId, title: "Invoicing" });
  return { contentOwner: { organizationId, teamOnly: false }, id, title };
}

/** Two companies and the library, each with a course of the same name. */
async function sameNamedCourses() {
  const [paper, harbor] = await Promise.all([brandFixture(), brandFixture()]);

  const [fromPaper, fromHarbor, fromLibrary] = await Promise.all([
    identityCourse(paper.id),
    identityCourse(harbor.id),
    identityCourse(null),
  ]);

  return [fromPaper, fromHarbor, fromLibrary] as const;
}

const PROVENANCE = generatedProvenance({ generatedAt: new Date() });

const base = {
  description: "Send an invoice that gets paid on time",
  language: "en",
  level: "beginner" as const,
  targetLanguage: null,
};

async function searchedIds(request: Parameters<typeof resolveLibraryIdentity>[0]["request"]) {
  mockSearchTerms([]);
  const decision = mockDecision(null);
  decision.mockClear();
  await resolveLibraryIdentity({ request });
  return getCandidateIds(decision);
}

describe("identity between companies and the library", () => {
  it("searches only the asking course's own company or library for a chapter and a lesson", async () => {
    const word = uniqueWord();
    const title = `Late payments ${word}`;
    const courses = await sameNamedCourses();

    const homes = await Promise.all(
      courses.map(async (course) => {
        const { organizationId } = course.contentOwner;

        const chapter = await libraryChapterFixture({
          homeCourseId: course.id,
          organizationId,
          title,
        });

        const lesson = await libraryLessonFixture({
          homeChapterId: chapter.id,
          organizationId,
          title,
        });

        // What a company took out of its courses isn't found, and a course never searches itself.
        const other = await identityCourse(organizationId);

        await Promise.all([
          courseChapterFixture({ chapterId: chapter.id, courseId: other.id }),
          chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
        ]);

        return { chapterId: chapter.id, course, lessonId: lesson.id };
      }),
    );

    const skill = await skillFixture();

    for (const { chapterId, course, lessonId } of homes) {
      // oxlint-disable-next-line no-await-in-loop -- The model mocks are shared, so each search runs on its own.
      const lessons = await searchedIds({
        ...base,
        course,
        kind: "lesson",
        skills: [{ id: skill.id, name: skill.name }],
        title,
      });

      // oxlint-disable-next-line no-await-in-loop -- As above.
      const chapters = await searchedIds({
        ...base,
        course,
        kind: "chapter",
        objectives: [],
        title,
      });

      expect({ chapters, lessons }).toStrictEqual({ chapters: [chapterId], lessons: [lessonId] });
    }
  });

  it("never gives a team's course the lesson of another of its courses", async () => {
    const title = `Refunds ${uniqueWord()}`;
    const { id: organizationId } = await brandFixture();

    const [asking, other, skill] = await Promise.all([
      identityCourse(organizationId),
      identityCourse(organizationId),
      skillFixture(),
    ]);

    const row = { organizationId, title, visibility: "private" as const };
    const chapter = await libraryChapterFixture({ ...row, homeCourseId: other.id });
    const lesson = await libraryLessonFixture({ ...row, homeChapterId: chapter.id });
    await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 });

    await expect(
      searchedIds({
        ...base,
        course: { ...asking, contentOwner: { organizationId, teamOnly: true } },
        kind: "lesson",
        skills: [{ id: skill.id, name: skill.name }],
        title,
      }),
    ).resolves.toStrictEqual([]);
  });

  it("finds nothing a company took out, alone or with its course", async () => {
    const title = `Late payments ${uniqueWord()}`;
    const [asking] = await sameNamedCourses();
    const { organizationId } = asking.contentOwner;
    const archived = await courseFixture({ archivedAt: new Date(), organizationId });

    const [withCourse, alone] = await Promise.all([
      libraryChapterFixture({ homeCourseId: archived.id, organizationId, title }),
      libraryChapterFixture({ homeCourseId: asking.id, organizationId, title }),
    ]);

    const lessons = await Promise.all(
      [withCourse, alone].map((chapter) =>
        libraryLessonFixture({ homeChapterId: chapter.id, organizationId, title }),
      ),
    );

    await Promise.all([
      courseChapterFixture({ chapterId: withCourse.id, courseId: archived.id }),
      chapterLessonFixture({
        chapterId: withCourse.id,
        lessonId: lessons[0]?.id ?? "",
        position: 0,
      }),
    ]);

    const skill = await skillFixture();
    const request = { ...base, course: asking, title };

    await expect(
      searchedIds({ ...request, kind: "lesson", skills: [{ id: skill.id, name: skill.name }] }),
    ).resolves.toStrictEqual([]);

    await expect(
      searchedIds({ ...request, kind: "chapter", objectives: [] }),
    ).resolves.toStrictEqual([]);
  });

  it("gives a company its own row for a lesson that names no course", async () => {
    const { id: organizationId } = await brandFixture();
    const skill = await skillFixture();

    const request = {
      ...base,
      course: null,
      kind: "lesson" as const,
      skills: [{ id: skill.id, name: skill.name }],
      title: `Late payments ${uniqueWord()}`,
    };

    mockSearchTerms([]);
    mockDecision(null);

    const [ours, theirs] = await Promise.all([
      resolveLibraryIdentity({ request }),
      resolveLibraryIdentity({
        request: { ...request, contentOwner: { organizationId, teamOnly: false } },
      }),
    ]);

    expect(ours).toMatchObject({ kind: "generate" });
    expect(theirs).toMatchObject({ kind: "generate" });

    const lesson = await libraryLessonFixture({
      identityKey: ours.kind === "generate" ? ours.identityKey : "",
    });

    await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });

    await expect(resolveLibraryIdentity({ request })).resolves.toMatchObject({ id: lesson.id });

    await expect(
      resolveLibraryIdentity({
        request: { ...request, contentOwner: { organizationId, teamOnly: false } },
      }),
    ).resolves.toMatchObject({ kind: "generate" });
  });

  it("saves the same chapter for each of them at once without sharing a chapter or a lesson", async () => {
    const word = uniqueWord();
    const courses = await sameNamedCourses();

    const chapter: OutlineChapter = {
      description: base.description,
      lessons: [
        {
          canDo: "Set a due date.",
          description: "Due dates that work.",
          estimatedMinutes: 4,
          skills: [`Due dates ${word}`],
          title: `Due dates ${word}`,
        },
      ],
      objectives: ["Get paid on time"],
      skillKeys: [],
      title: `Late payments ${word}`,
      tools: [],
    };

    mockSearchTerms([]);
    mockDecision(null);

    const saved = await Promise.all(
      courses.map((course) =>
        saveOutlineChapter({
          chapter,
          courseId: course.id,
          goalSkills: [],
          level: "beginner",
          position: 0,
          provenance: PROVENANCE,
          scope: {
            generalGoal: null,
            language: "en",
            ownerId: null,
            targetLanguage: null,
            teamId: null,
          },
          workflowRunId: crypto.randomUUID(),
        }),
      ),
    );

    const chapters = await db.query.chapters.findMany({
      where: { id: { in: saved.map(({ chapterId }) => chapterId) } },
      with: { homeLessons: { with: { skills: true } } },
    });

    const owners = courses.map((course) => course.contentOwner.organizationId);

    expect(new Set(saved.flatMap(({ lessonIds }) => lessonIds)).size).toBe(courses.length);
    expect(new Set(chapters.map((row) => row.organizationId))).toStrictEqual(new Set(owners));

    for (const row of chapters) {
      expect(row.homeLessons.map((lesson) => lesson.organizationId)).toStrictEqual([
        row.organizationId,
      ]);
    }

    const skillIds = chapters.flatMap((row) =>
      row.homeLessons.flatMap((lesson) => lesson.skills.map((skill) => skill.skillId)),
    );

    expect(new Set(skillIds).size).toBe(1);
  });
});
