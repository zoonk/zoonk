import { chunk } from "@zoonk/utils/chunk";
import { settle } from "../_shared/workflow-report";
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

/** On Mondays only: what's hard for each team, then a note to whoever leads one that needs them. */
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

/**
 * What a company's morning brings before anybody starts: who's out, who's back, next year's round of what comes around,
 * the certificates people earned alone before it covered them, who has something due in a week or in two days,
 * whoever keeps a course right, once half a year passed, and what new people need from others. A closed one only has who's out. Run twice the same day, it changes nothing.
 */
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

  if (isClosed) {
    return;
  }

  await bringBackWhoIsDueStep(company);

  const lots = await listRenewalLotsStep(organizationId);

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
  await prepareFirstDaysStep(company);
  await oweNewPeopleNotesStep(company);
  const monday = await findMondayStep(company);

  if (monday) {
    await openWeek({ ...company, monday });
  }
}
