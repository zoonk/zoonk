import { eq, tables } from "@zoonk/db";
import { planAlarmToTell, planWordsToTell } from "../../absences/raise-alarm";
import { ALARM_WORK, TELL_WORK, WORDS_WORK } from "../../absences/settle-absence";
import { tellAbsence } from "../../absences/tell-absence";
import { workInSchool } from "../../access/work-in-school";
import { CONTACT_WORK, tellNewContact } from "../../families/own-contacts";
import { REPORT_WORK, tellReport } from "../../families/tell-report";
import { YEAR_WORK, tellYear } from "../../families/tell-year";
import { DELIVERY_WORK, URGENT_WORK, deliverMessage } from "../deliver-message";
import {
  PREPARE_WORK,
  listLanguagesToWrite,
  releaseMessage,
  translateMessage,
} from "../prepare-message";
import { REMIND_WORK, planReminder } from "../remind-reader";

const AGAIN_MS = 600_000;

type Row = { rowId: string; schoolId: string; tries: number };

async function takeDue(schoolId: string, kind: string): Promise<Row[]> {
  const now = new Date();

  const rows = await workInSchool(schoolId, async ({ db }) => {
    const due = await db.query.schoolDues.findMany({ where: { dueAt: { lte: now }, kind } });

    for (const { id, tries } of due) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db
        .update(tables.schoolDues)
        .set({ dueAt: new Date(now.getTime() + (tries + 1) * AGAIN_MS), tries: tries + 1 })
        .where(eq(tables.schoolDues.id, id));
    }

    return due.map(({ rowId, tries }) => ({ rowId, schoolId, tries: tries + 1 }));
  });

  return rows ?? [];
}

async function runEach<Item>(items: readonly Item[], work: (item: Item) => Promise<unknown>) {
  const results = await Promise.allSettled(items.map((item) => work(item)));

  return results.flatMap((result) => (result.status === "rejected" ? [String(result.reason)] : []));
}

/**
 * What the workflow does each minute, for one school alone so tests can share a database: the same steps in the
 * same order. Answers with what died on the way, and who heard of an alarm, that a family wrote or that one still waits.
 */
export async function runSchoolWork(schoolId: string) {
  const alarms: { personId: string }[] = [];
  const reminders: { personId: string }[] = [];
  const words: { personId: string }[] = [];

  const died = [
    ...(await runEach(await takeDue(schoolId, ALARM_WORK), async (row) => {
      alarms.push(...(await planAlarmToTell(row)));
    })),
    ...(await runEach(await takeDue(schoolId, WORDS_WORK), async (row) => {
      words.push(...(await planWordsToTell(row)));
    })),
    ...(await runEach(await takeDue(schoolId, TELL_WORK), (row) => tellAbsence(row))),
    ...(await runEach(await takeDue(schoolId, URGENT_WORK), (row) => deliverMessage(row))),
    ...(await runEach(await takeDue(schoolId, CONTACT_WORK), (row) => tellNewContact(row))),
    ...(await runEach(await takeDue(schoolId, REMIND_WORK), async (row) => {
      const reader = await planReminder(row);
      reminders.push(...(reader ? [reader] : []));
    })),
    ...(await runEach(await takeDue(schoolId, REPORT_WORK), (row) => tellReport(row))),
    ...(await runEach(await takeDue(schoolId, YEAR_WORK), (row) => tellYear(row))),
    ...(await runEach(await takeDue(schoolId, PREPARE_WORK), async (row) => {
      for (const language of await listLanguagesToWrite(row)) {
        // oxlint-disable-next-line no-await-in-loop -- As the workflow's own steps.
        await translateMessage({ ...row, language });
      }

      await releaseMessage(row);
    })),
    ...(await runEach(await takeDue(schoolId, DELIVERY_WORK), (row) => deliverMessage(row))),
  ];

  const [alarmed, reminded, toRead] = [alarms, reminders, words].map((told) =>
    told.map(({ personId }) => personId),
  );

  return { alarmed, died, reminded, toRead };
}
