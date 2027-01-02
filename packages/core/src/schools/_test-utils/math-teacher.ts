import { eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { changeSchool } from "../access/run-school-capability";
import { sayHowItWent } from "../day/say-how-it-went";
import { savePlans } from "../teaching/save-plan";
import { makeOneSchool } from "./one-school";
import { signInToSchool } from "./sign-in";
import { writeItems } from "./written-item";

export const WEDNESDAY = "2026-09-16";

const FRIDAY = 5;

export const classAt = (day: number) => ({ day, ends: "09:50", starts: "09:00" });

/** Grace, who teaches 6A its math. */
export const toMathTeacher = (email: string) =>
  ({
    email,
    name: ["Grace", "Lin"],
    place: { inClass: "6A", subject: "math" },
    role: "teacher",
  }) as const;

/** A teacher signed in, with one math class on Mondays, Wednesdays and Fridays at 9:00 that follows three items. */
/** When her class has it. */
export const HOURS = [classAt(1), classAt(3), classAt(FRIDAY)];

export async function makeMathTeacher() {
  const teacher = await userFixture({ name: "Grace Lin" });
  const items = await writeItems();

  const school = await makeOneSchool({
    classes: [{ grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] }],
    staff: [
      toMathTeacher(teacher.email),
      // With the principal, whoever a student may ask for: without two of them nobody of the class gets in.
      { name: ["Nadia", "Yoon"], role: "counselor" },
    ],
  });

  const classSubjectId = school.subjectId("6A", "math");

  await school.within((db) =>
    db
      .update(tables.classSubjects)
      .set({ grades: [{ curriculum: items.curriculum, grade: "6" }], meets: HOURS })
      .where(eq(tables.classSubjects.id, classSubjectId))
      .returning()
      .then(foundRow),
  );

  const signInTeacher = () => signInToSchool(teacher);
  await signInTeacher();

  const plan = (day: string, itemId = items.first, planId: string | null = items.planId) =>
    changeSchool(savePlans, {
      classSubjectId,
      gradeKey: null,
      plans: [{ day, itemId, planId, slot: 1 }],
    });

  const planOne = async (day: string = WEDNESDAY) => {
    const saved = await plan(day);
    return saved.status === "ready" ? (saved.data.sessionIds[0] ?? "") : "";
  };

  /** Says in the diary that a class happened, finished. */
  const teach = (day: string) =>
    changeSchool(sayHowItWent, { classSubjectId, day, note: "", slot: 1, state: "taught" });

  return { classSubjectId, items, plan, planOne, school, signInTeacher, teach, teacher };
}
