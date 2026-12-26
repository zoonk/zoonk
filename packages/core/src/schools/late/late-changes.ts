import "server-only";
import { type Filter, eq, matching, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { refuseClosedYear } from "../access/closed-year";
import {
  type ChangeCapability,
  defineSchoolChange,
  defineSchoolRead,
  refuse,
} from "../access/define-school-capability";
import { readActorName } from "../access/find-allowed";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { findTarget } from "../access/targets";
import { readClassDays } from "../day/read-class";
import { getFullName, nameClassmates } from "../day/shown-name";
import { writeSchoolHistory } from "../history/write-history";
import { type HeldChange } from "./held-changes";

/**
 * What a phone sent after its person's role here had ended: attendance, a quick check or a test on paper. The
 * runner keeps it as they sent it (`holdIfLate`), and whoever looks after the school's people says what becomes
 * of it.
 */
const HELD = { outcome: "held" } satisfies Filter<"schoolReceipts">;

const everyLate = {
  /** Whose phone sent it. */
  by: z.string(),
  className: z.string(),
  day: z.iso.date(),
  id: z.string(),
};

const lateSchema = z.discriminatedUnion("kind", [
  z.object({
    ...everyLate,
    away: z.array(z.string()),
    kind: z.literal("attendance"),
    late: z.array(z.string()),
  }),
  /** Who answered a question asked to the whole room. */
  z.object({ ...everyLate, kind: z.literal("room"), students: z.array(z.string()) }),
  /** One student's sheet of a test on paper. */
  z.object({
    ...everyLate,
    kind: z.literal("sheet"),
    student: z.string(),
    test: z.object({ id: z.string(), title: z.string() }),
  }),
]);

export type LateChange = z.output<typeof lateSchema>;

/** A class goes only when nobody was ever in it, and then there's nothing of it to keep. */
async function readRoster(db: SchoolsDb, classId: string | undefined) {
  if (
    !classId ||
    (await db.$count(tables.schoolClasses, eq(tables.schoolClasses.id, classId))) === 0
  ) {
    return null;
  }

  const { name: className, rules } = await readClassDays({ classId, db });

  const enrollments = await db.query.enrollments.findMany({
    where: { classId },
    with: { person: true },
  });

  const nameOf = nameClassmates(enrollments.map(({ person }) => person));

  return {
    className,
    nameAll: (ids: readonly string[]) =>
      enrollments.flatMap(({ id, person }) => (ids.includes(id) ? [nameOf(person).full] : [])),
    rules,
  };
}

/** What one of them says, in the names of who it's about. Null when there's nothing of it left here. */
async function describeHeld({
  db,
  held,
  timeZone,
}: {
  db: SchoolsDb;
  held: HeldChange;
  timeZone: string;
}) {
  if (held.kind === "attendance") {
    const { classId, day, marks } = held.sent;
    const roster = await readRoster(db, classId);

    const listNames = (isLate: boolean) => {
      const codes = roster?.rules.attendance.codes ?? [];

      const those = marks.filter(
        ({ code }) => (codes.find(({ key }) => key === code)?.meaning === "late") === isLate,
      );

      return roster?.nameAll(those.map(({ enrollmentId }) => enrollmentId)) ?? [];
    };

    return (
      roster && {
        away: listNames(false),
        className: roster.className,
        day,
        kind: "attendance" as const,
        late: listNames(true),
      }
    );
  }

  if (held.kind === "room") {
    const { asked, classSubjectId, day } = held.sent;
    const subject = await db.query.classSubjects.findFirst({ where: { id: classSubjectId } });
    const roster = await readRoster(db, subject?.classId);
    const answered = asked.flatMap(({ answers }) => answers.map((answer) => answer.enrollmentId));

    return (
      roster && {
        className: roster.className,
        day,
        kind: "room" as const,
        students: roster.nameAll(answered),
      }
    );
  }

  const { assignmentId, at, enrollmentId } = held.sent;
  const test = await db.query.assignments.findFirst({ where: { id: assignmentId } });
  const roster = await readRoster(db, test?.classId);
  const [student] = roster?.nameAll([enrollmentId]) ?? [];

  return roster && test && student
    ? {
        className: roster.className,
        day: toIsoDay(getSchoolDay({ now: new Date(at), timeZone })),
        kind: "sheet" as const,
        student,
        test: { id: test.id, title: test.title ?? "" },
      }
    : null;
}

/** What waits, the oldest day first, for whoever may keep it. */
export const seeLateChanges = defineSchoolRead({
  area: "people",
  forChangers: true,
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeLateChanges",
  output: z.array(lateSchema),
  run: async ({ db, may, school: { timeZone } }) => {
    const { LATE_CHANGES, readHeldChange } = await import("./held-changes");

    const theirs = Object.values(LATE_CHANGES)
      .filter(({ area }) => may("change", area))
      .map(({ name }) => name);

    const receipts = await db.query.schoolReceipts.findMany({
      where: { ...HELD, capability: { in: [...theirs] } },
      with: { person: true },
    });

    const found: LateChange[] = [];

    for (const receipt of receipts) {
      const held = readHeldChange(receipt);
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const said = held && (await describeHeld({ db, held, timeZone }));

      if (said) {
        found.push({ ...said, by: getFullName(receipt.person), id: receipt.id });
      }
    }

    return found.toSorted((a, b) => a.day.localeCompare(b.day));
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/**
 * Takes it off the list in the same change that answers it, so two people never both do. The history shows whose
 * it was, since `before` is there too.
 */
async function takeHeld({
  db,
  id,
  may,
}: {
  db: SchoolsDb;
  id: string;
  may: (action: "change", area: ChangeCapability["area"]) => boolean;
}) {
  const receipt = await db.query.schoolReceipts.findFirst({
    where: { ...HELD, id },
    with: { person: true },
  });

  const { LATE_CHANGES, readHeldChange } = await import("./held-changes");
  const held = receipt && readHeldChange(receipt);

  if (held && !may("change", LATE_CHANGES[held.kind].area)) {
    return refuse("notFound");
  }

  const count =
    (await db.delete(tables.schoolReceipts).where(matching.schoolReceipts({ ...HELD, id })))
      .rowCount ?? 0;

  return held && count === 1
    ? { by: getFullName(receipt.person), held, receipt }
    : refuse("alreadyAnswered");
}

const input = z.strictObject({ id: uuidSchema(), schoolId: uuidSchema() });
const target = ({ schoolId }: { schoolId: string }) => ({ school: schoolId });

/**
 * Saves it as whoever says yes, by the very rules of anybody's: a closed year, or a day somebody else took
 * meanwhile, turns it down. The history names both of them.
 */
export const keepLateChange = defineSchoolChange({
  alsoChanges: ["attendance", "learning", "marks", "messages", "results", "teaching", "work"],
  area: "people",
  input,
  name: "keepLateChange",
  output: z.object({}),
  run: async (given, { id }) => {
    const { actor, db, may, school } = given;
    const { by, held, receipt } = await takeHeld({ db, id, may });
    const { LATE_CHANGES, deleteHeldPictures } = await import("./held-changes");
    const capability: ChangeCapability = LATE_CHANGES[held.kind];
    const prepared = capability.prepare({ ...held.sent, by: actor.personId });

    if (prepared.status === "invalid") {
      return refuse("notFound");
    }

    const found = await findTarget({ db, schoolIds: [school.id], target: prepared.target });

    if (!found) {
      return refuse("notInClass");
    }

    await refuseClosedYear({ capability, db, target: found });
    const save = await prepared.load();
    const { after, before } = await save({ ...given, target: found });

    await writeSchoolHistory({
      db,
      entry: {
        action: "change",
        actor: { ...actor, name: await readActorName({ db, personId: actor.personId }) },
        after,
        area: capability.area,
        before,
        capability: capability.name,
        target: found,
      },
    });

    await deleteHeldPictures(db, [receipt]);
    return { after: { by }, before: {}, output: {} };
  },
  target,
});

export const dropLateChange = defineSchoolChange({
  area: "people",
  input,
  name: "dropLateChange",
  output: z.object({}),
  run: async ({ db, may }, { id }) => {
    const { by, receipt } = await takeHeld({ db, id, may });
    const { deleteHeldPictures } = await import("./held-changes");
    await deleteHeldPictures(db, [receipt]);
    return { after: { by }, before: {}, output: {} };
  },
  target,
});
