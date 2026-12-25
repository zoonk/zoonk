import { generateNamedData } from "@zoonk/ai/tasks/data-tables/name-data";
import { generateLessonLaws } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import { tagLesson } from "@zoonk/ai/tasks/lesson-marks/lesson-marks";
import { generateLessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { findFileTopics } from "@zoonk/ai/tasks/schools/find-file-topics";
import { readAsStudent } from "@zoonk/ai/tasks/schools/read-as-student";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { claimOwedContent } from "@zoonk/core/schools/content/claim-owed-content";
import { getLibraryHome } from "@zoonk/core/schools/library/get-library";
import { askOwnLessonAgain } from "@zoonk/core/schools/library/own-lessons";
import { readTeacherFile, writeOwnLessons } from "@zoonk/core/schools/library/teacher-file";
import { giveWork } from "@zoonk/core/schools/work/give-work";
import { startLesson } from "@zoonk/core/schools/work/play-lesson";
import { db, eq, tables } from "@zoonk/db";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { makeMathTeacher } from "../../../../../packages/core/src/schools/_test-utils/math-teacher";
import { signInWithSchoolSession } from "../../../../../packages/core/src/schools/_test-utils/sign-in";
import { recordedOutput } from "../_test-utils/recorded-outputs";
import { writeContentWorkflow } from "./write-content-workflow";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));
vi.mock("next/headers", () => import("@/_test-utils/request-headers"));

vi.mock("@zoonk/ai/tasks/data-tables/name-data", { spy: true });
vi.mock("@zoonk/ai/tasks/lesson-laws/lesson-laws", { spy: true });
vi.mock("@zoonk/ai/tasks/lesson-marks/lesson-marks", { spy: true });
vi.mock("@zoonk/ai/tasks/lesson-spec/lesson-spec", { spy: true });
vi.mock("@zoonk/ai/tasks/lesson-writer/lesson-writer", { spy: true });
vi.mock("@zoonk/ai/tasks/quality/lesson-quality-check", { spy: true });
vi.mock("@zoonk/ai/tasks/schools/find-file-topics", { spy: true });
vi.mock("@zoonk/ai/tasks/schools/read-as-student", { spy: true });

const NOTES = `Why a vaccine works

A vaccine shows the body a harmless piece of a germ. The body learns to know it, and answers faster next time.`;

const TOPIC = { canDo: "Say how a vaccine prepares the body.", title: "How a vaccine works" };

const draft = recordedOutput<Awaited<ReturnType<typeof writeLessonDraft>>["data"]>("lesson-draft");
const spec = recordedOutput<Awaited<ReturnType<typeof generateLessonSpec>>["data"]>("lesson-spec");

describe("a lesson from a teacher's own file, the whole way", () => {
  beforeEach(() => {
    vi.mocked(generateNamedData).mockResolvedValue(taskResult({ data: [] }) as never);
    vi.mocked(generateLessonLaws).mockResolvedValue(taskResult({ guidelines: [], laws: [] }));

    vi.mocked(findFileTopics)
      .mockReset()
      .mockResolvedValue(
        taskResult({
          title: "Why a vaccine works",
          topics: [{ ...TOPIC, item: null, quote: "a harmless piece of a germ" }],
        }) as never,
      );

    vi.mocked(generateLessonSpec)
      .mockReset()
      .mockResolvedValue(taskResult({ lessons: spec.lessons.slice(0, 1) }) as never);

    vi.mocked(writeLessonDraft)
      .mockReset()
      .mockResolvedValue(taskResult(draft) as never);

    vi.mocked(checkLessonQuality)
      .mockReset()
      .mockResolvedValue(taskResult({ issues: [] }) as never);

    vi.mocked(readAsStudent)
      .mockReset()
      .mockResolvedValue(taskResult({ problems: [] }) as never);

    vi.mocked(tagLesson)
      .mockReset()
      .mockResolvedValue({
        data: {
          ideas: draft.summary.ideas.map(() => ({ about: null, icon: null })),
          screens: draft.screens.map(() => ({
            example: null,
            icon: null,
            ideaIndex: 0,
            underline: null,
          })),
        },
      } as never);
  });

  it("goes from the file to a lesson its class does", async () => {
    const { classSubjectId, school } = await makeMathTeacher();
    const { schoolId } = school;

    // An amount of its own, so what other tests spent of the trials' together can't stop it.
    await db
      .update(tables.organizationContracts)
      .set({ contentUsd: 10 })
      .where(eq(tables.organizationContracts.organizationId, schoolId));

    const read = await readTeacherFile({
      classSubjectId,
      file: { bytes: new TextEncoder().encode(NOTES), contentType: "text/plain" },
      gradeKey: "6",
    });

    expect(read).toMatchObject({ data: { topics: [TOPIC] }, status: "ready" });

    const asked = await writeOwnLessons({
      classSubjectId,
      gradeKey: "6",
      mayUse: true,
      text: NOTES,
      title: "Why a vaccine works",
      topics: [{ ...TOPIC, itemId: null }],
    });

    const [lessonId = ""] = asked.status === "ready" ? asked.data.lessonIds : [];

    /** What the sweep does, and the run it starts. */
    const write = async () => {
      const { runs } = await claimOwedContent({
        now: new Date(),
        owed: [{ kind: "writeOwnLesson", rowId: lessonId, schoolId, tries: 1 }],
      });

      await Promise.all(
        runs.map(async (key) => {
          const { returnValue } = await start(writeContentWorkflow, [key]);
          await returnValue;
        }),
      );

      return runs.length;
    };

    const readState = async () => {
      const home = await getLibraryHome({ schoolId });
      return home.status === "ready" ? home.data.own.map(({ state }) => state) : [];
    };

    // Its writer never answers, so the teacher sees it failed, and nothing tries again by itself.
    vi.mocked(writeLessonDraft).mockRejectedValue(new Error("No answer"));

    await expect(readState()).resolves.toStrictEqual(["writing"]);
    await expect(write()).resolves.toBe(1);
    await expect(readState()).resolves.toStrictEqual(["stopped"]);
    await expect(write()).resolves.toBe(0);

    vi.mocked(writeLessonDraft).mockResolvedValue(taskResult(draft) as never);

    const again = await changeSchool(askOwnLessonAgain, { classSubjectId, lessonId });

    expect(again.status).toBe("ready");
    await expect(write()).resolves.toBe(1);
    await expect(readState()).resolves.toStrictEqual(["ready"]);

    // Nobody asks again for what's there.
    await expect(
      changeSchool(askOwnLessonAgain, { classSubjectId, lessonId }),
    ).resolves.toMatchObject({ reason: "notThere" });

    const given = await changeSchool(giveWork, {
      classSubjectId,
      dueOn: null,
      enrollmentIds: [],
      work: { kind: "lesson", lessonId },
    });

    expect(given.status).toBe("ready");

    const assignmentId = given.status === "ready" ? given.data.assignmentId : "";
    await signInWithSchoolSession({ personId: school.personId(["Ava", "Moss"]), schoolId });

    await expect(
      changeSchool(startLesson, { assignmentId, lessonId, version: 1 }),
    ).resolves.toMatchObject({ status: "ready" });
  }, 90_000);
});
