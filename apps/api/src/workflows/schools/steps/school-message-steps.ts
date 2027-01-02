import { runWithAiClosed } from "@zoonk/ai/ai-lock";
import { sendSchoolAlarm, sendSchoolReminder, sendSchoolWords } from "@zoonk/auth/school-ask-email";
import { planAlarmToTell, planWordsToTell } from "@zoonk/core/schools/absences/raise-alarm";
import { tellAbsence } from "@zoonk/core/schools/absences/tell-absence";
import { tellNewContact } from "@zoonk/core/schools/families/own-contacts";
import { tellReport } from "@zoonk/core/schools/families/tell-report";
import { tellYear } from "@zoonk/core/schools/families/tell-year";
import { sendWayIn } from "@zoonk/core/schools/keys/email-class";
import { deliverMessage } from "@zoonk/core/schools/messages/deliver-message";
import {
  listLanguagesToWrite,
  releaseMessage,
  translateMessage,
} from "@zoonk/core/schools/messages/prepare-message";
import { type ReaderToRemind, planReminder } from "@zoonk/core/schools/messages/remind-reader";
import {
  type DueMessages,
  type DueRow,
  takeDueMessages,
} from "@zoonk/core/schools/messages/run-due-messages";
import { readHelperAddress } from "@zoonk/core/schools/safety/helper-address";
import { SCHOOLS_URL } from "@zoonk/utils/url";

/**
 * Ids alone go in and out of every step, since a run's log keeps both. Each runs with every way to a model
 * closed, and only the messages' own gate opens one.
 */
export async function takeDueMessagesStep(what: DueMessages): Promise<DueRow[]> {
  "use step";

  return takeDueMessages(what);
}

export async function tellSchoolAbsenceStep(absence: DueRow): Promise<void> {
  "use step";

  await runWithAiClosed(() => tellAbsence(absence));
}

export async function deliverSchoolMessageStep(copy: DueRow): Promise<void> {
  "use step";

  await runWithAiClosed(() => deliverMessage(copy));
}

export async function listMessageLanguagesStep(message: DueRow): Promise<string[]> {
  "use step";

  return runWithAiClosed(() => listLanguagesToWrite(message));
}

export async function translateSchoolMessageStep(
  input: DueRow & { language: string },
): Promise<void> {
  "use step";

  await runWithAiClosed(() => translateMessage(input));
}

export async function releaseSchoolMessageStep(message: DueRow): Promise<void> {
  "use step";

  await runWithAiClosed(() => releaseMessage(message));
}

export async function tellNewContactStep(contact: DueRow): Promise<void> {
  "use step";

  await runWithAiClosed(() => tellNewContact(contact));
}

export async function sendStudentWayInStep(email: DueRow): Promise<void> {
  "use step";

  await runWithAiClosed(() => sendWayIn(email));
}

export async function tellSchoolReportStep(report: DueRow): Promise<void> {
  "use step";

  await runWithAiClosed(() => tellReport(report));
}

export async function tellSchoolYearStep(year: DueRow): Promise<void> {
  "use step";

  await runWithAiClosed(() => tellYear(year));
}

type Person = { personId: string; schoolId: string };

export async function planSchoolAlarmStep(alarm: DueRow): Promise<Person[]> {
  "use step";

  return runWithAiClosed(() => planAlarmToTell(alarm));
}

export async function planSchoolWordsStep(words: DueRow): Promise<Person[]> {
  "use step";

  return runWithAiClosed(() => planWordsToTell(words));
}

const toAbsences = ({ schoolId }: Person) => `${SCHOOLS_URL}/absences?school=${schoolId}`;

export async function sendSchoolAlarmStep(person: Person): Promise<void> {
  "use step";

  const address = await readHelperAddress(person);

  if (address) {
    await sendSchoolAlarm({ ...address, url: toAbsences(person) });
  }
}

export async function sendSchoolWordsStep(person: Person): Promise<void> {
  "use step";

  const address = await readHelperAddress(person);

  if (address) {
    await sendSchoolWords({ ...address, url: toAbsences(person) });
  }
}

export async function planSchoolReminderStep(reminder: DueRow): Promise<ReaderToRemind | null> {
  "use step";

  return runWithAiClosed(() => planReminder(reminder));
}

export async function sendSchoolReminderStep(reader: ReaderToRemind): Promise<void> {
  "use step";

  const address = await readHelperAddress(reader);

  if (address) {
    await sendSchoolReminder({ ...address, url: `${SCHOOLS_URL}/messages/${reader.deliveryId}` });
  }
}
