import "server-only";
import { type SchoolReceipt } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { refuseClosedYear } from "../access/closed-year";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { readActorName } from "../access/find-allowed";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";
import { findTarget } from "../access/targets";
import { readClassDays } from "../day/read-class";
import { getFullName, nameClassmates } from "../day/shown-name";
import { writeSchoolHistory } from "../history/write-history";
import { takeAttendance } from "./take-attendance";

/**
 * Attendance a phone sent after its person's role here had ended. The runner keeps it as they sent it
 * (`holdIfLate`), and whoever looks after the school's people says what becomes of it.
 */
const heldSchema = z.object({ sent: takeAttendance.input });

const HELD = { capability: takeAttendance.name, outcome: "held" } as const;

const lateSchema = z.object({
  away: z.array(z.string()),
  /** Whose phone sent it. */
  by: z.string(),
  className: z.string(),
  day: z.iso.date(),
  id: z.string(),
  late: z.array(z.string()),
});

export type LateAttendance = z.output<typeof lateSchema>;

type HeldRow = Pick<SchoolReceipt, "asked" | "personId">;

/** Null for one whose sender says somebody else took it, which is nobody's to keep. */
function readHeld({ asked, personId }: HeldRow) {
  const { sent } = heldSchema.parse(JSON.parse(unseal(asked ?? "")));
  return sent.by === personId ? sent : null;
}

async function nameMarks(
  db: SchoolsDb,
  { classId, day, marks }: z.output<typeof takeAttendance.input>,
) {
  // A class goes only when nobody was ever in it, and then there's nothing of it to keep.
  if ((await db.schoolClass.count({ where: { id: classId } })) === 0) {
    return null;
  }

  const { name: className, rules } = await readClassDays({ classId, db });

  const enrollments = await db.enrollment.findMany({
    include: { person: true },
    where: { classId },
  });

  const nameOf = nameClassmates(enrollments.map(({ person }) => person));

  const listNames = (isLate: boolean) =>
    marks.flatMap(({ code, enrollmentId }) => {
      const meaning = rules.attendance.codes.find(({ key }) => key === code)?.meaning;
      const person = enrollments.find(({ id }) => id === enrollmentId)?.person;
      return person && (meaning === "late") === isLate ? [nameOf(person).full] : [];
    });

  return { away: listNames(false), className, day, late: listNames(true) };
}

/** What waits, the oldest day first, for whoever may keep it. */
export const seeLateAttendance = defineSchoolRead({
  area: "people",
  forChangers: true,
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeLateAttendance",
  output: z.array(lateSchema),
  run: async ({ db, may }) => {
    if (!may("change", "attendance")) {
      return [];
    }

    const receipts = await db.schoolReceipt.findMany({ include: { person: true }, where: HELD });
    const found: LateAttendance[] = [];

    for (const receipt of receipts) {
      const sent = readHeld(receipt);
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const said = sent && (await nameMarks(db, sent));

      if (said) {
        found.push({ ...said, by: getFullName(receipt.person), id: receipt.id });
      }
    }

    return found.toSorted((a, b) => a.day.localeCompare(b.day));
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** Takes it off the list in the same change that answers it, so two people never both do. */
async function takeHeld({ db, id, mayAnswer }: { db: SchoolsDb; id: string; mayAnswer: boolean }) {
  if (!mayAnswer) {
    return refuse("notFound");
  }

  const receipt = await db.schoolReceipt.findFirst({
    include: { person: true },
    where: { ...HELD, id },
  });

  const { count } = await db.schoolReceipt.deleteMany({ where: { ...HELD, id } });

  const sent = receipt && count === 1 ? readHeld(receipt) : null;
  return receipt && sent ? { by: getFullName(receipt.person), sent } : refuse("alreadyAnswered");
}

const input = z.strictObject({ id: uuidSchema(), schoolId: uuidSchema() });
const target = ({ schoolId }: { schoolId: string }) => ({ school: schoolId });

/**
 * Saves it as whoever says yes, by the very rules of anybody's attendance: a closed year, or a day somebody else
 * took meanwhile, turns it down. The history names both of them.
 */
export const keepLateAttendance = defineSchoolChange({
  alsoChanges: ["attendance", "messages", "teaching"],
  area: "people",
  input,
  name: "keepLateAttendance",
  output: z.object({}),
  run: async (given, { id }) => {
    const { actor, db, may, school } = given;
    const { by, sent } = await takeHeld({ db, id, mayAnswer: may("change", "attendance") });
    const prepared = takeAttendance.prepare({ ...sent, by: actor.personId });

    if (prepared.status === "invalid") {
      return refuse("notFound");
    }

    const found = await findTarget({ db, schoolIds: [school.id], target: prepared.target });

    if (!found) {
      return refuse("notInClass");
    }

    await refuseClosedYear({ capability: takeAttendance, db, target: found });
    const save = await prepared.load();
    const { after, before } = await save({ ...given, target: found });

    await writeSchoolHistory({
      db,
      entry: {
        action: "change",
        actor: { ...actor, name: await readActorName({ db, personId: actor.personId }) },
        after,
        area: takeAttendance.area,
        before,
        capability: takeAttendance.name,
        target: found,
      },
    });

    return { after: { by }, before: null, output: {} };
  },
  target,
});

export const dropLateAttendance = defineSchoolChange({
  area: "people",
  input,
  name: "dropLateAttendance",
  output: z.object({}),
  run: async ({ db, may }, { id }) => {
    const { by } = await takeHeld({ db, id, mayAnswer: may("change", "attendance") });
    return { after: { by }, before: null, output: {} };
  },
  target,
});
