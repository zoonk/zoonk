import { randomUUID } from "node:crypto";
import { foundRow, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { ANA, BO, DEE, makeTestSchool } from "../_test-utils/test-school";
import { askSchool } from "../access/run-school-capability";
import { seeClassGoal } from "./class-goal";

type School = Awaited<ReturnType<typeof makeTestSchool>>;

const MORE = [
  ["Eli", "Roth"],
  ["Fay", "Mendez"],
] as const;

/** Right answers of one student, all in one piece of work. */
function answer({
  at = new Date(),
  className = "6A",
  count,
  kind = "practice",
  name = ANA,
  school,
}: {
  at?: Date;
  className?: string;
  count: number;
  kind?: "practice" | "test";
  name?: readonly [string, string];
  school: School;
}) {
  const classId = school.classId(className);
  const personId = school.personId(name);

  return school.within(async (db) => {
    const { id: assignmentId } = foundRow(
      await db
        .insert(tables.assignments)
        .values({
          classId,
          classSubjectId: school.subjectId(className, "math"),
          createdAt: at,
          kind,
        })
        .returning(),
    );

    const { id: workId } = foundRow(
      await db
        .insert(tables.works)
        .values({ assignmentId, classId, enrollmentId: school.enrollmentId(name), personId })
        .returning(),
    );

    await db
      .insert(tables.workAnswers)
      .values(
        Array.from({ length: count }, (_, index) => ({
          answeredAt: at,
          assignmentId,
          personId,
          questionKey: `${index}`,
          submissionId: randomUUID(),
          verdict: "right" as const,
          via: "screen" as const,
          workId,
        })),
      );
  });
}

const see = (school: School) =>
  school.asStudent(ANA, () => askSchool(seeClassGoal, { classId: school.classId("6A") }));

describe("the class's goal of the week", () => {
  it("fills with everybody's right answers, by what the class did before, and says only how far", async () => {
    const school = await makeTestSchool({ more: MORE });

    await expect(see(school)).resolves.toMatchObject({ data: null });

    // Last week 50, so this week asks for 40.
    await answer({ at: new Date(Date.now() - 7 * MS_PER_DAY), count: 50, school });
    await answer({ count: 6, school });
    await answer({ count: 4, name: BO, school });
    // A test is each student's own, and another class has its own goal.
    await answer({ count: 30, kind: "test", school });
    await answer({ className: "6B", count: 30, name: DEE, school });

    await expect(see(school)).resolves.toStrictEqual({ data: { share: 0.25 }, status: "ready" });

    await answer({ count: 30, name: BO, school });

    await expect(see(school)).resolves.toStrictEqual({ data: { share: 1 }, status: "ready" });
  });

  it("isn't there for a class so small that it would say who did what", async () => {
    const school = await makeTestSchool();
    await answer({ count: 6, school });

    await expect(see(school)).resolves.toMatchObject({ data: null });
  });
});
