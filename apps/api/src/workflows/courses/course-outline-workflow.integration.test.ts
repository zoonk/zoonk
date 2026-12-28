import {
  generateCourseOutline,
  streamCourseOutline,
} from "@zoonk/ai/tasks/curriculum/course-outline";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { type CourseOutline } from "@zoonk/core/library/curriculum/save-outline-chapter";
import { COURSE_OUTLINE_READY_STEP } from "@zoonk/core/library/generation/generation-steps";
import { WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { FatalError } from "workflow";
import { start } from "workflow/api";
import { readStreamToEnd } from "../_test-utils/read-run-stream";
import { recordedOutput, replayStreamedOutline } from "../_test-utils/recorded-outputs";
import { courseOutlineWorkflow } from "./course-outline-workflow";

vi.mock("@zoonk/ai/tasks/curriculum/course-outline", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateCourseOutline: vi.fn(),
  streamCourseOutline: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/identity/library-search-terms", () => ({ generateSearchTerms: vi.fn() }));

async function privateScope() {
  const owner = await userFixture();

  return {
    generalGoal: null,
    language: "en",
    ownerId: owner.id,
    targetLanguage: null,
    teamId: null,
  };
}

describe(courseOutlineWorkflow, () => {
  it("keeps the paid outline stream when its first chapter needs a search retry", async () => {
    const [course, skill] = await Promise.all([courseFixture(), skillFixture()]);
    const key = skill.id;
    const chapter = recordedOutput<CourseOutline>("course-outline").chapters[0]!;

    const first = {
      ...chapter,
      lessons: [{ ...chapter.lessons[0]!, skills: [skill.name] }],
      skillKeys: [key],
      title: course.title,
    };

    vi.mocked(streamCourseOutline).mockImplementation(
      replayStreamedOutline({ chapters: [first] }) as never,
    );

    vi.mocked(generateSearchTerms)
      .mockRejectedValueOnce(new Error("Try again"))
      .mockImplementation(async ({ subjects }) =>
        taskResult({ subjects: subjects.map(() => ({ terms: [crypto.randomUUID()] })) }),
      );

    const run = await start(courseOutlineWorkflow, [
      {
        bands: [
          {
            level: "beginner",
            skills: [{ description: skill.description, id: skill.id, key, name: skill.name }],
          },
        ],
        courseId: course.id,
        scope: {
          generalGoal: null,
          language: "en",
          ownerId: null,
          targetLanguage: null,
          teamId: null,
        },
        waitedSkillId: skill.id,
      },
    ]);

    await expect(run.returnValue).resolves.toMatchObject({ bandsWritten: 1, status: "written" });
    expect(streamCourseOutline).toHaveBeenCalledOnce();
    expect(generateSearchTerms).toHaveBeenCalledTimes(3);
  });

  it("ends the run's stream when the course already has what was asked", async () => {
    const [course, chapter, scope] = await Promise.all([
      courseFixture(),
      libraryChapterFixture(),
      privateScope(),
    ]);

    await courseChapterFixture({ chapterId: chapter.id, courseId: course.id, level: "overview" });

    const run = await start(courseOutlineWorkflow, [
      { bands: [{ level: "overview", skills: [] }], courseId: course.id, scope },
    ]);

    await expect(run.returnValue).resolves.toMatchObject({ bandsWritten: 0, status: "written" });

    await expect(readStreamToEnd(run)).resolves.toStrictEqual(
      expect.stringContaining(`"step":"${COURSE_OUTLINE_READY_STEP}"`),
    );
  });

  it("ends the run's stream when the outline can't be written", async () => {
    vi.mocked(generateCourseOutline).mockRejectedValue(new FatalError("No model answered"));

    const [course, skill, scope] = await Promise.all([
      courseFixture(),
      skillFixture(),
      privateScope(),
    ]);

    const run = await start(courseOutlineWorkflow, [
      {
        bands: [
          {
            level: "beginner",
            skills: [{ description: skill.description, id: skill.id, key: "k", name: skill.name }],
          },
        ],
        courseId: course.id,
        scope,
      },
    ]);

    await expect(run.returnValue).rejects.toThrow("No model answered");

    await expect(readStreamToEnd(run)).resolves.toStrictEqual(
      expect.stringContaining(`"step":"${WORKFLOW_ERROR_STEP}"`),
    );
  });
});
