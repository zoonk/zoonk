import { sleep } from "workflow";
import { settle } from "../_shared/workflow-report";
import {
  deliverSchoolMessageStep,
  listMessageLanguagesStep,
  planSchoolAlarmStep,
  releaseSchoolMessageStep,
  sendSchoolAlarmStep,
  takeDueMessagesStep,
  tellNewContactStep,
  tellSchoolAbsenceStep,
  tellSchoolReportStep,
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

/** Copies go out fifty at a time until none is due, so a whole school's go in one run. */
async function deliverCopies(): Promise<number> {
  const copies = await takeDueMessagesStep("copies");

  await settle(
    "deliverSchoolMessage",
    copies.map((copy) => deliverSchoolMessageStep(copy)),
  );

  return copies.length === 0 ? 0 : copies.length + (await deliverCopies());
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
    await sleep(new Date(at));
  }

  await raiseAlarms();

  const absences = await takeDueMessagesStep("absences");

  await settle(
    "tellSchoolAbsence",
    absences.map((absence) => tellSchoolAbsenceStep(absence)),
  );

  const urgent = await deliverCopies();
  const contacts = await takeDueMessagesStep("contacts");

  await settle(
    "tellNewContact",
    contacts.map((contact) => tellNewContactStep(contact)),
  );

  const reports = await takeDueMessagesStep("reports");

  await settle(
    "tellSchoolReport",
    reports.map((report) => tellSchoolReportStep(report)),
  );

  const messages = await takeDueMessagesStep("messages");

  await settle(
    "prepareSchoolMessage",
    messages.map((message) => prepareMessage(message)),
  );

  return { copies: urgent + (messages.length > 0 ? await deliverCopies() : 0) };
}
