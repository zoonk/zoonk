import { type PersonPart } from "@/lib/person-paths";
import { type ReadPerson } from "@/lib/read-person";

/** Whether a day a student won't come may be written down here, which whoever answers the school's phone does. */
export const mayWriteAway = ({ person, wide }: Pick<ReadPerson, "person" | "wide">) =>
  person.student.classes.length > 0 &&
  wide.attendance === "change" &&
  person.keepsRecords &&
  person.hasFamilies;

/** The parts of somebody's page this person may open. A door, a menu's entry and an address typed by hand ask here. */
export function listParts(read: ReadPerson): ReadonlySet<PersonPart> {
  const { areas, isStudent, person } = read;
  const { hasFamilies, jobs, keepsRecords, student } = person;
  const { may } = student;
  const keepsPeople = areas.people === "change";
  const hasFamily = hasFamilies && keepsRecords;

  const parts: Record<PersonPart, boolean> = isStudent
    ? {
        ai: keepsPeople && hasFamily,
        can: keepsPeople && hasFamily && areas.custody === "change",
        class: keepsPeople,
        contacts: false,
        days: may.seeAttendance || mayWriteAway(read),
        details: keepsPeople,
        family: hasFamily && (may.seeFamily || keepsPeople),
        health: areas.health !== undefined && keepsRecords,
        jobs: false,
        notes: may.seeNotes || may.writeNotes,
        records: keepsPeople && areas.exports !== undefined && keepsRecords,
        twin: keepsPeople,
        work: may.seeLearning,
      }
    : {
        ai: false,
        can: false,
        class: false,
        contacts: areas.contacts !== undefined && (keepsRecords || jobs.length > 0),
        days: false,
        details: keepsPeople,
        family: false,
        health: false,
        jobs: jobs.length > 0,
        notes: false,
        records: false,
        twin: false,
        work: false,
      };

  return new Set(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The record's own keys.
    (Object.keys(parts) as PersonPart[]).filter((part) => parts[part]),
  );
}
