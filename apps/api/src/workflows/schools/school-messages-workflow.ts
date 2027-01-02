import { sleep } from "workflow";
import { settle } from "../_shared/workflow-report";
import {
  deliverSchoolMessageStep,
  listMessageLanguagesStep,
  planSchoolAlarmStep,
  planSchoolReminderStep,
  planSchoolWordsStep,
  releaseSchoolMessageStep,
  sendSchoolAlarmStep,
  sendSchoolReminderStep,
  sendSchoolWordsStep,
  sendStudentWayInStep,
  takeDueMessagesStep,
  tellNewContactStep,
  tellSchoolAbsenceStep,
  tellSchoolReportStep,
  tellSchoolYearStep,
  translateSchoolMessageStep,
} from "./steps/school-message-steps";

type DueRow = Awaited<ReturnType<typeof takeDueMessagesStep>>[number];

/** Every language a message goes out in, one call each. One that fails is tried again on the next run. */
async function prepareMessage(message: DueRow): Promise<void> {
  const languages = await listMessageLanguagesStep(message);

  await Promise.all(
    languages.map((language) => translateSchoolMessageStep({ ...message, language })),
  );

  await releaseSchoolMessageStep(message);
}

/** The office first, whatever else waits: a child nobody can place comes before every other message. */
async function raiseAlarms(): Promise<void> {
  const alarms = await takeDueMessagesStep("alarms");

  const planned = await settle(
    "planSchoolAlarm",
    alarms.map((alarm) => planSchoolAlarmStep(alarm)),
  );

  const people = planned.flatMap((plan) => (plan.status === "fulfilled" ? plan.value : []));

  await settle(
    "sendSchoolAlarm",
    people.map((person) => sendSchoolAlarmStep(person)),
  );
}

/** That a family wrote about a child who isn't there, once and to the office alone. */
async function tellWords(): Promise<void> {
  const words = await takeDueMessagesStep("words");

  const planned = await settle(
    "planSchoolWords",
    words.map((one) => planSchoolWordsStep(one)),
  );

  const people = planned.flatMap((plan) => (plan.status === "fulfilled" ? plan.value : []));

  await settle(
    "sendSchoolWords",
    people.map((person) => sendSchoolWordsStep(person)),
  );
}

/** Whoever leads a school asked somebody there to open what a family wrote. */
async function remindReaders(): Promise<void> {
  const reminders = await takeDueMessagesStep("reminders");

  const planned = await settle(
    "planSchoolReminder",
    reminders.map((reminder) => planSchoolReminderStep(reminder)),
  );

  const readers = planned.flatMap((plan) =>
    plan.status === "fulfilled" ? (plan.value ?? []) : [],
  );

  await settle(
    "sendSchoolReminder",
    readers.map((reader) => sendSchoolReminderStep(reader)),
  );
}

/** Copies go out fifty at a time until none is due. */
async function deliverCopies(line: "copies" | "urgent"): Promise<number> {
  // One school's letter to everyone is many batches, and a child missing at another school waits for none of them.
  if (line === "copies") {
    await findMissing();
  }

  const copies = await takeDueMessagesStep(line);

  await settle(
    "deliverSchoolMessage",
    copies.map((copy) => deliverSchoolMessageStep(copy)),
  );

  return copies.length === 0 ? 0 : copies.length + (await deliverCopies(line));
}

/** Everything about a child who isn't at school, in every school, before any other message. */
async function findMissing(): Promise<number> {
  await raiseAlarms();
  await tellWords();

  const absences = await takeDueMessagesStep("absences");

  await settle(
    "tellSchoolAbsence",
    absences.map((absence) => tellSchoolAbsenceStep(absence)),
  );

  return deliverCopies("urgent");
}

/**
 * Sends what schools owe families right now, and looks after what went out before. `at` waits for something
 * that's due in a moment, such as an absence, so it goes on time and not at the next minute's check. What each
 * step does is written down before anything leaves, so two runs, or one that dies, never say it twice.
 */
export async function schoolMessagesWorkflow({ at }: { at?: string } = {}): Promise<{
  copies: number;
}> {
  "use workflow";

  if (at) {
    // oxlint-disable-next-line zoonk/no-long-wait -- It is under two minutes: what its sender may still take back.
    await sleep(new Date(at));
  }

  const urgent = await findMissing();
  const copies = await deliverCopies("copies");
  const contacts = await takeDueMessagesStep("contacts");

  await settle(
    "tellNewContact",
    contacts.map((contact) => tellNewContactStep(contact)),
  );

  await remindReaders();

  const waysIn = await takeDueMessagesStep("waysIn");

  await settle(
    "sendStudentWayIn",
    waysIn.map((email) => sendStudentWayInStep(email)),
  );

  const reports = await takeDueMessagesStep("reports");

  await settle(
    "tellSchoolReport",
    reports.map((report) => tellSchoolReportStep(report)),
  );

  const years = await takeDueMessagesStep("years");

  await settle(
    "tellSchoolYear",
    years.map((year) => tellSchoolYearStep(year)),
  );

  const messages = await takeDueMessagesStep("messages");

  await settle(
    "prepareSchoolMessage",
    messages.map((message) => prepareMessage(message)),
  );

  const prepared = messages.length > 0 ? await deliverCopies("copies") : 0;
  return { copies: urgent + copies + prepared };
}
