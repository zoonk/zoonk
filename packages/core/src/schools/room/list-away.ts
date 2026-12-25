import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { readLooks } from "../attendance/read-seen";

/** Whoever the class's last attendance of that day says isn't here. Nobody, before it's taken. */
export async function listAway({
  classId,
  day,
  db,
}: {
  classId: string;
  day: Date;
  db: SchoolsDb;
}): Promise<Set<string>> {
  const rolls = await db.query.attendanceRolls.findMany({
    where: { classId, day: { eq: day } },
    with: { marks: { columns: { enrollmentId: true, meaning: true } } },
  });

  const looks = rolls.flatMap(({ expected, marks, slot, takenAt }) => {
    const meanings = new Map(marks.map(({ enrollmentId, meaning }) => [enrollmentId, meaning]));

    return expected.map((id) => ({
      enrollmentId: id,
      meaning: meanings.get(id) ?? ("present" as const),
      slot,
      takenAt,
    }));
  });

  return new Set(
    [...Map.groupBy(looks, ({ enrollmentId }) => enrollmentId)].flatMap(([id, own]) =>
      readLooks(own).isHere ? [] : [id],
    ),
  );
}
