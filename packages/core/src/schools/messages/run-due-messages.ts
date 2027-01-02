import "server-only";
import { ALARM_WORK, TELL_WORK, WORDS_WORK } from "../absences/settle-absence";
import { hasDueSchoolWork, takeDueSchoolWork } from "../due/school-due";
import { CONTACT_WORK } from "../families/own-contacts";
import { REPORT_WORK } from "../families/tell-report";
import { YEAR_WORK } from "../families/tell-year";
import { WAY_IN_WORK } from "../keys/email-class";
import { DELIVERY_WORK, URGENT_WORK } from "./deliver-message";
import { PREPARE_WORK } from "./prepare-message";
import { REMIND_WORK } from "./remind-reader";

const MOST_AT_ONCE = 50;

/** Ids alone, since a run's log keeps what its steps say. */
export type DueRow = { rowId: string; schoolId: string; tries: number };

const KINDS = {
  absences: TELL_WORK,
  alarms: ALARM_WORK,
  contacts: CONTACT_WORK,
  copies: DELIVERY_WORK,
  messages: PREPARE_WORK,
  reminders: REMIND_WORK,
  reports: REPORT_WORK,
  urgent: URGENT_WORK,
  waysIn: WAY_IN_WORK,
  words: WORDS_WORK,
  years: YEAR_WORK,
} as const;

export type DueMessages = keyof typeof KINDS;

export async function hasDueMessages(now: Date): Promise<boolean> {
  const due = await Promise.all(
    Object.values(KINDS).map((kind) => hasDueSchoolWork({ kind, now })),
  );

  return due.includes(true);
}

export async function takeDueMessages(what: DueMessages): Promise<DueRow[]> {
  const taken = await takeDueSchoolWork({
    kind: KINDS[what],
    limit: MOST_AT_ONCE,
    now: new Date(),
  });

  return taken.map(({ rowId, schoolId, tries }) => ({ rowId, schoolId, tries }));
}
