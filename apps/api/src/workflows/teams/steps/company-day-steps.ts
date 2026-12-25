import {
  issueCoveredCertificates,
  listLockedCertificateOwners,
} from "@zoonk/core/certificates/issue-covered-certificates";
import { oweNewPeopleNotes, prepareFirstDays } from "@zoonk/core/teams/path/month-messages";
import { removeForgottenFiles } from "@zoonk/core/teams/proof/forgotten-files";
import {
  listTopicsToMake,
  makeCourseTopics,
  makeTeamTopics,
} from "@zoonk/core/teams/results/make-topics";
import {
  askKeepers,
  bringBackWhoIsDue,
  closeLastDays,
  findMonday,
  listRenewalLots,
  oweLeadNotes,
  oweReminders,
  renew,
} from "@zoonk/core/teams/today/company-day";

type Company = { now: Date; organizationId: string };

export async function closeLastDaysStep(company: Company) {
  "use step";
  await closeLastDays(company);
}

export async function removeForgottenFilesStep(organizationId: string) {
  "use step";
  await removeForgottenFiles(organizationId);
}

export async function bringBackWhoIsDueStep(company: Company) {
  "use step";
  await bringBackWhoIsDue(company);
}

export async function listRenewalLotsStep(company: Company) {
  "use step";
  return listRenewalLots(company);
}

export async function renewStep(input: Parameters<typeof renew>[0]) {
  "use step";
  await renew(input);
}

export async function oweRemindersStep(company: Company) {
  "use step";
  await oweReminders(company);
}

export async function askKeepersStep(company: Company) {
  "use step";
  await askKeepers(company);
}

export async function prepareFirstDaysStep(company: Company) {
  "use step";
  await prepareFirstDays(company);
}

export async function oweNewPeopleNotesStep(company: Company) {
  "use step";
  await oweNewPeopleNotes(company);
}

export async function findMondayStep(company: Company) {
  "use step";
  return findMonday(company);
}

export async function listTopicsToMakeStep(organizationId: string) {
  "use step";
  return listTopicsToMake(organizationId);
}

export async function makeCourseTopicsStep(input: Parameters<typeof makeCourseTopics>[0]) {
  "use step";
  await makeCourseTopics(input);
}

export async function makeTeamTopicsStep(input: Parameters<typeof makeTeamTopics>[0]) {
  "use step";
  await makeTeamTopics(input);
}

export async function oweLeadNotesStep(input: Parameters<typeof oweLeadNotes>[0]) {
  "use step";
  await oweLeadNotes(input);
}

export async function listLockedCertificateOwnersStep(organizationId: string) {
  "use step";
  return listLockedCertificateOwners(organizationId);
}

export async function issueCoveredCertificatesStep(userId: string) {
  "use step";
  await issueCoveredCertificates(userId);
}
