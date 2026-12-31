import { db, eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { setSettings } from "../_test-utils/set-settings";
import {
  CALCULUS,
  EIGHTH,
  type TeacherAlone,
  admitTeacherAlone,
  makeTeacherAlone,
} from "../_test-utils/teacher-alone";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { changeAiSettings, seeAiSettings } from "../ai/ai-settings";
import { STUDENT_TOOLS, mayTeacherUseAi, mayUseAi } from "../ai/may-use-ai";
import { AI_TOOLS } from "../schools/school-settings";

/** 17 in the United States' own ages, a year short of a grown-up. */
const TWELFTH = { ...EIGHTH, grade: "12", name: "12C", students: [["Lena", ""]] } as const;

const ALL_ON = Object.fromEntries(AI_TOOLS.map((tool) => [tool, true]));

/** Everything a model could do about one student, with every switch of the teacher's on. */
function askAll({ enrollmentId, schoolId }: TeacherAlone, name: string) {
  return workInSchool(schoolId, async ({ db: client, school }) => {
    const about = { db: client, enrollmentId: enrollmentId(name), school };

    const answers: Record<string, boolean> = {
      help: await mayUseAi({ ...about, now: new Date() }),
    };

    for (const tool of STUDENT_TOOLS) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      answers[tool] = await mayUseAi({ ...about, now: new Date(), tool });
    }

    for (const tool of ["comments", "writing"] as const) {
      // oxlint-disable-next-line no-await-in-loop -- See above.
      answers[tool] = await mayTeacherUseAi({ ...about, tool });
    }

    return answers;
  });
}

const all = (is: boolean) => ({
  comments: is,
  handwriting: is,
  help: is,
  readAloud: is,
  writing: is,
});

describe("AI with a teacher alone our team approved", { timeout: 60_000 }, () => {
  it("is a grown-up's at a university, speaking included, and only while it's approved", async () => {
    const alone = await makeTeacherAlone({ classes: [CALCULUS], isUniversity: true });
    await setSettings(alone.schoolId, { ai: { university: "on" }, aiTools: ALL_ON });

    await expect(askAll(alone, "Kenji")).resolves.toStrictEqual(all(false));

    await admitTeacherAlone(alone);

    await expect(askAll(alone, "Kenji")).resolves.toStrictEqual(all(true));

    await db
      .update(tables.schools)
      .set({ admitsStudentsAt: null })
      .where(eq(tables.schools.id, alone.schoolId));

    await expect(askAll(alone, "Kenji")).resolves.toStrictEqual(all(false));
  });

  it("reads and hears nobody under 18, whatever the teacher turns on", async () => {
    const alone = await makeTeacherAlone({ classes: [TWELFTH, EIGHTH] });
    await setSettings(alone.schoolId, { ai: { "12": "on", "8": "on" }, aiTools: ALL_ON });
    await admitTeacherAlone(alone);

    await expect(askAll(alone, "Lena")).resolves.toStrictEqual(all(false));
    await expect(askAll(alone, "Iris")).resolves.toStrictEqual(all(false));
  });

  it("isn't offered for anybody under 18 in the settings either", async () => {
    const { schoolId, signIn } = await makeTeacherAlone({ classes: [EIGHTH] });
    await signIn();

    await expect(
      changeSchool(changeAiSettings, { change: { grades: ["8"], help: "on" }, schoolId }),
    ).resolves.toMatchObject({ reason: "pastTheLaw" });

    const { stages } = await ready(askSchool(seeAiSettings, { schoolId }));
    const most = new Set(stages.flatMap(({ grades }) => grades.map((grade) => grade.most)));

    expect([...most]).toStrictEqual(["off"]);
  });
});
