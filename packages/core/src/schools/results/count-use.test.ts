import { eq, matching, tables } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { asSchool, givenWorkFixture, schoolClassFixture } from "../../_test-utils/school-class";
import { endTry } from "../tests/end-try";
import { toJson } from "../work/to-json";
import { oweAllTallies, tallyResults } from "./tally-results";

/** The last evening of October there is already November in UTC. */
const OCTOBER = new Date("2026-11-01T02:00:00Z");
const NOVEMBER = new Date("2026-11-12T18:00:00Z");
const TODAY = new Date("2026-11-20T18:00:00Z");

type Given = Parameters<typeof givenWorkFixture>[1];
type Work = Partial<typeof tables.works.$inferInsert>;

async function useClass(students: number) {
  vi.useFakeTimers({ now: TODAY, toFake: ["Date"] });
  const schoolClass = await schoolClassFixture({ students });
  const { classSubjectId, schoolId } = schoolClass;

  const give = async (given: Partial<Given>, did: readonly (Work | null)[]) => {
    const { assignment, works } = await givenWorkFixture(schoolClass, {
      content: {},
      givenById: schoolClass.enrollments[0]?.personId,
      kind: "writing",
      ...given,
    });

    await asSchool(schoolId, async (db) => {
      for (const [index, { id }] of works.entries()) {
        const own = did[index];

        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await (own
          ? db.update(tables.works).set(own).where(eq(tables.works.id, id))
          : db.delete(tables.works).where(eq(tables.works.id, id)));
      }
    });

    return { assignment, works };
  };

  const listUse = async () => {
    await tallyResults({ rowIds: [classSubjectId], schoolId });

    const rows = await asSchool(schoolId, (db) =>
      db.query.resultTallies.findMany({ orderBy: { month: "asc" }, where: { about: "use" } }),
    );

    return rows.map(({ done, enrolled, month, students: who }) => ({
      done,
      enrolled,
      month: month?.toISOString().slice(0, "YYYY-MM".length),
      students: who,
    }));
  };

  const owe = () => oweAllTallies({ now: new Date(), schoolIds: [schoolId] });

  return { ...schoolClass, give, listUse, owe };
}

const BEGUN = { state: "started" as const };
const handedIn = (finishedAt: Date) => ({ finishedAt, state: "handedIn" as const });
const finished = (finishedAt: Date) => ({ finishedAt, state: "finished" as const });

describe("how much a grade does", () => {
  it("counts who finished or handed in something each month, graded or not, of everybody there", async () => {
    const { enrollments, give, listUse, owe, schoolId } = await useClass(4);
    const [, , , left] = enrollments;

    await asSchool(schoolId, (db) =>
      db
        .update(tables.enrollments)
        .set({ endsOn: new Date("2026-10-15") })
        .where(eq(tables.enrollments.id, left?.id ?? "")),
    );

    await give({ kind: "file" }, [handedIn(OCTOBER), handedIn(NOVEMBER), BEGUN]);
    await give({ kind: "practice" }, [finished(NOVEMBER), finished(NOVEMBER)]);

    // One activity of somebody's own path counts as any other.
    await give(
      { kind: "practice", path: toJson({ answerIds: [], goalSkillId: "", id: "", position: 1 }) },
      [finished(NOVEMBER)],
    );

    await owe();

    await expect(listUse()).resolves.toStrictEqual([
      { done: 0, enrolled: 4, month: "2026-09", students: 0 },
      { done: 1, enrolled: 4, month: "2026-10", students: 1 },
      { done: 4, enrolled: 3, month: "2026-11", students: 2 },
    ]);
  });

  it("leaves out what a teacher asked for again and how a young child writes, and counts a test its time ended", async () => {
    const { give, listUse, owe } = await useClass(3);

    const again = { ...finished(NOVEMBER), decision: toJson({ again: true, byId: "" }) };
    await give({}, [again, finished(NOVEMBER)]);
    await give({ givenById: null }, [null, null, finished(NOVEMBER)]);

    const hour = 3_600_000;
    const startedAt = new Date(NOVEMBER.getTime() - hour);
    const place = { awayMs: 0, backMs: 0, seenAt: NOVEMBER.toISOString() };

    await give({ kind: "test" }, [
      { endsAt: NOVEMBER, place, startedAt },
      { endsAt: new Date(TODAY.getTime() + hour), place, startedAt },
    ]);

    await owe();

    await expect(listUse()).resolves.toContainEqual({
      done: 2,
      enrolled: 3,
      month: "2026-11",
      students: 2,
    });
  });

  it("is counted again once somebody hands in a test nobody had answered", async () => {
    const { classSubjectId, give, listUse, schoolId } = await useClass(1);
    const { works } = await give({ kind: "test" }, [BEGUN]);

    await asSchool(schoolId, (db) =>
      endTry({ db, finishedAt: NOVEMBER, workId: works[0]?.id ?? "" }),
    );

    const owed = await asSchool(schoolId, (db) =>
      db.$count(
        tables.schoolDues,
        matching.schoolDues({ kind: "tallyResults", rowId: classSubjectId }),
      ),
    );

    expect(owed).toBe(1);

    await expect(listUse()).resolves.toContainEqual({
      done: 1,
      enrolled: 1,
      month: "2026-11",
      students: 1,
    });
  });
});
