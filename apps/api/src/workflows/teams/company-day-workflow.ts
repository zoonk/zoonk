import { chunk } from "@zoonk/utils/chunk";
import { settle } from "../_shared/workflow-report";
import { rereadOwedCourses } from "./reread-team-courses";
import {
  askKeepersStep,
  bringBackWhoIsDueStep,
  closeLastDaysStep,
  findMondayStep,
  issueCoveredCertificatesStep,
  listLockedCertificateOwnersStep,
  listRenewalLotsStep,
  listTopicsToMakeStep,
  makeCourseTopicsStep,
  makeTeamTopicsStep,
  oweLeadNotesStep,
  oweNewPeopleNotesStep,
  oweRemindersStep,
  prepareFirstDaysStep,
  removeForgottenFilesStep,
  renewStep,
} from "./steps/company-day-steps";

const AT_ONCE = 4;

/** A few at a time, so a company with hundreds of teams doesn't take every connection. */
async function inTurns(name: string, work: readonly (() => Promise<void>)[]): Promise<void> {
  await chunk([...work], AT_ONCE).reduce<Promise<void>>(async (earlier, batch) => {
    await earlier;

    await settle(
      name,
      batch.map((run) => run()),
    );
  }, Promise.resolve());
}

async function openWeek({
  monday,
  now,
  organizationId,
}: {
  monday: Date;
  now: Date;
  organizationId: string;
}): Promise<void> {
  const { groupIds, trainingIds } = await listTopicsToMakeStep(organizationId);
  const week = monday;

  await inTurns("teamsTopics", [
    ...trainingIds.map(
      (trainingId) => () => makeCourseTopicsStep({ organizationId, trainingId, week }),
    ),
    ...groupIds.map((groupId) => () => makeTeamTopicsStep({ groupId, organizationId, week })),
  ]);

  await oweLeadNotesStep({ monday, now, organizationId });
}

async function openDay(company: { now: Date; organizationId: string }): Promise<void> {
  const { organizationId } = company;
  await bringBackWhoIsDueStep(company);

  const lots = await listRenewalLotsStep(company);

  await inTurns(
    "teamsRenewals",
    lots.map((personIds) => () => renewStep({ ...company, personIds })),
  );

  const owners = await listLockedCertificateOwnersStep(organizationId);

  await inTurns(
    "teamsCertificates",
    owners.map((userId) => () => issueCoveredCertificatesStep(userId)),
  );

  await oweRemindersStep(company);
  await askKeepersStep(company);
  await rereadOwedCourses(organizationId);
  await prepareFirstDaysStep(company);
  await oweNewPeopleNotesStep(company);
  const monday = await findMondayStep(company);

  if (monday) {
    await openWeek({ ...company, monday });
  }
}

/** Run twice the same day, it changes nothing. */
export async function companyDayWorkflow({
  isClosed,
  now,
  organizationId,
}: {
  isClosed: boolean;
  now: Date;
  organizationId: string;
}): Promise<void> {
  "use workflow";

  const company = { now, organizationId };
  await closeLastDaysStep(company);

  if (!isClosed) {
    await openDay(company);
  }

  // Last, so nobody's day waits for our storage.
  await removeForgottenFilesStep(organizationId);
}
