import { generateNamedData } from "@zoonk/ai/tasks/data-tables/name-data";
import { generateLessonLaws } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import { tagLesson } from "@zoonk/ai/tasks/lesson-marks/lesson-marks";
import { generateLessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { findFileTopics } from "@zoonk/ai/tasks/schools/find-file-topics";
import { matchFileLessons } from "@zoonk/ai/tasks/schools/match-file-lessons";
import { readAsStudent } from "@zoonk/ai/tasks/schools/read-as-student";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { claimOwedContent } from "@zoonk/core/schools/content/claim-owed-content";
import { getLibraryHome } from "@zoonk/core/schools/library/get-library";
import { askOwnLessonAgain } from "@zoonk/core/schools/library/own-lessons";
import { readTeacherFile } from "@zoonk/core/schools/library/teacher-file";
import { writeOwnLessons } from "@zoonk/core/schools/library/write-file-lessons";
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
vi.mock("@zoonk/ai/tasks/schools/match-file-lessons", { spy: true });
vi.mock("@zoonk/ai/tasks/schools/read-as-student", { spy: true });

const NOTES = `Why a vaccine works

A vaccine shows the body a harmless piece of a germ. The body learns to know it, and answers faster next time. Zorvanel said so.`;

const TOPIC = { canDo: "Say how a vaccine prepares the body.", title: "How a vaccine works" };

const draft = recordedOutput<Awaited<ReturnType<typeof writeLessonDraft>>["data"]>("lesson-draft");
const spec = recordedOutput<Awaited<ReturnType<typeof generateLessonSpec>>["data"]>("lesson-spec");

async function makeTeacher() {
  const teacher = await makeMathTeacher();
  const { schoolId } = teacher.school;

  // An amount of its own, so what other tests spent of the trials' together can't stop it.
  await db
    .update(tables.organizationContracts)
    .set({ contentUsd: 10 })
    .where(eq(tables.organizationContracts.organizationId, schoolId));

  return { ...teacher, schoolId };
}

const bringFile = (classSubjectId: string) =>
  readTeacherFile({
    classSubjectId,
    file: { bytes: new TextEncoder().encode(NOTES), contentType: "text/plain" },
    gradeKey: "6",
  });

/** What the sweep does, and the run it starts. */
async function writeOwed({ rowId, schoolId }: { rowId: string; schoolId: string }) {
  const { runs } = await claimOwedContent({
    now: new Date(),
    owed: [{ kind: "writeOwnLesson", rowId, schoolId, tries: 1 }],
  });

  await Promise.all(
    runs.map(async (key) => {
      const { returnValue } = await start(writeContentWorkflow, [key]);
      await returnValue;
    }),
  );

  return runs.length;
}

describe("a lesson from a teacher's own file, the whole way", () => {
  beforeEach(() => {
    vi.mocked(generateNamedData).mockResolvedValue(taskResult({ data: [] }) as never);
    vi.mocked(generateLessonLaws).mockResolvedValue(taskResult({ guidelines: [], laws: [] }));

    vi.mocked(findFileTopics)
      .mockReset()
      .mockResolvedValue(
        taskResult({
          title: "Why a vaccine works",
          topics: [
            {
              ...TOPIC,
              item: null,
              name: "Vaccines",
              onlyHere: "a harmless piece of a germ",
              quote: "a harmless piece of a germ",
            },
          ],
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

    vi.mocked(matchFileLessons)
      .mockReset()
      .mockResolvedValue(
        taskResult({ topics: [{ isGeneral: true, lessons: [], topic: 1 }] }) as never,
      );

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
    const { classSubjectId, school, schoolId } = await makeTeacher();

    const read = await bringFile(classSubjectId);

    expect(read).toMatchObject({ data: { topics: [TOPIC] }, status: "ready" });

    if (read.status !== "ready") {
      throw new Error("Expected the file to be read");
    }

    const { sealed, text } = read.data;

    await expect(
      writeOwnLessons({ mayUse: true, picked: [0], sealed, text }),
    ).resolves.toStrictEqual({ data: { asked: 1 }, status: "ready" });

    const [own] = await school.within((client) => client.query.ownLessons.findMany());
    const lessonId = own?.id ?? "";

    const write = () => writeOwed({ rowId: lessonId, schoolId });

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

  it("writes everyone's lesson from the topic's name, and its writers never see the file", async () => {
    const { classSubjectId, school, schoolId } = await makeTeacher();
    // Digits would read as a phone, which no shared lesson may have.
    const name = `Vaccines ${schoolId.replaceAll(/[\d-]/gu, "")}`;

    vi.mocked(findFileTopics).mockResolvedValue(
      taskResult({
        title: "Why a vaccine works",
        topics: [
          {
            canDo: "Say what Zorvanel's vaccine did.",
            item: null,
            name,
            onlyHere: null,
            quote: "a harmless piece of a germ",
            title: "Zorvanel's vaccine",
          },
        ],
      }) as never,
    );

    const read = await bringFile(classSubjectId);

    if (read.status !== "ready") {
      throw new Error("Expected the file to be read");
    }

    const { sealed, text } = read.data;
    await writeOwnLessons({ mayUse: false, picked: [0], sealed, text });
    const [own] = await school.within((client) => client.query.ownLessons.findMany());

    await writeOwed({ rowId: own?.id ?? "", schoolId });

    await expect(getLibraryHome({ schoolId })).resolves.toMatchObject({
      data: { own: [{ isShared: true, lessonId: own?.lessonId, state: "ready" }] },
    });

    const told = JSON.stringify([
      vi.mocked(generateLessonSpec).mock.calls,
      vi.mocked(writeLessonDraft).mock.calls,
      vi.mocked(generateLessonLaws).mock.calls,
      vi.mocked(checkLessonQuality).mock.calls,
    ]);

    expect(told).toContain(name);
    expect(told).not.toContain("Zorvanel");
    expect(told).not.toContain("harmless piece of a germ");
  }, 90_000);
});
