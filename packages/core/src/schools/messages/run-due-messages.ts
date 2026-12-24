import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { after } from "next/server";
import { askApi } from "../../follow-ups/ask-api";
import { ALARM_WORK, WORDS_WORK } from "../absences/settle-absence";
import { TELL_WORK } from "../absences/tell-absence";
import { hasDueSchoolWork, takeDueSchoolWork } from "../due/school-due";
import { CONTACT_WORK } from "../families/own-contacts";
import { REPORT_WORK } from "../families/tell-report";
import { YEAR_WORK } from "../families/tell-year";
import { DELIVERY_WORK, URGENT_WORK } from "./deliver-message";
import { PREPARE_WORK } from "./prepare-message";

const MOST_AT_ONCE = 50;

/** Ids alone, since a run's log keeps what its steps say. */
export type DueRow = { rowId: string; schoolId: string; tries: number };

const KINDS = {
  absences: TELL_WORK,
  alarms: ALARM_WORK,
  contacts: CONTACT_WORK,
  copies: DELIVERY_WORK,
  messages: PREPARE_WORK,
  reports: REPORT_WORK,
  urgent: URGENT_WORK,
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

/**
 * Asks the API to send what a change just owed, at the moment it's due. The API looks every minute anyway, so a
 * failure here only costs that minute.
 */
export function startSendingMessages(at?: Date): void {
  after(async () => {
    const { error } = await safeAsync(() =>
      askApi({ input: { at: at?.toISOString() }, path: "school-messages" }),
    );

    if (error) {
      reportFailure("A school's messages wait for the next minute's check", { error });
    }
  });
}
