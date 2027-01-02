import "server-only";
import { askOwn } from "@zoonk/core/teams/access/run-own-capability";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { listInspectorLinks, readInspectorFile } from "@zoonk/core/teams/proof/inspector";
import { listPastLists } from "@zoonk/core/teams/proof/list-past-lists";
import { readPastTraining } from "@zoonk/core/teams/proof/past-training";
import { listSentCertificates, seeMyCertificates } from "@zoonk/core/teams/proof/sent-certificates";
import { seeCompanyWords, seeWhatsLeft } from "@zoonk/core/teams/required/finish-mine";
import { seeLawChange } from "@zoonk/core/teams/required/law-changes";
import { readLawList } from "@zoonk/core/teams/required/list-laws";
import { listRequired } from "@zoonk/core/teams/required/list-required";
import { readRequired } from "@zoonk/core/teams/required/read-required";
import { readSheets } from "@zoonk/core/teams/required/read-sheets";
import { seeLaw } from "@zoonk/core/teams/required/see-law";
import { readyOrMissing } from "./ready-or-missing";

export async function getRequired(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(listRequired, { company, input: {} }));
}

export async function getLawList(company: string, place?: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(readLawList, { company, input: { place } }));
}

export async function getLaw(company: string, cardId: string, place?: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(seeLaw, { company, input: { cardId, place } }));
}

export async function getRequirement(company: string, trainingId: string, language?: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(readRequired, { company, input: { language, trainingId } }));
}

export async function getSheets(company: string, trainingId: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(readSheets, { company, input: { trainingId } }));
}

export async function getLawChange(company: string, trainingId: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(seeLawChange, { company, input: { trainingId } }));
}

export async function getSentCertificates(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(listSentCertificates, { company, input: {} }));
}

export async function getPastLists(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(listPastLists, { company, input: {} }));
}

export async function getPastList(company: string, listId: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(readPastTraining, { company, input: { listId } }));
}

export async function getInspectorFile(
  company: string,
  shown: { from?: string; to?: string; trainingIds?: string[] },
) {
  "use cache: private";
  return readyOrMissing(await askTeams(readInspectorFile, { company, input: { shown } }));
}

export async function getInspectorLinks(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(listInspectorLinks, { company, input: {} }));
}

export async function getWhatsLeft(company: string, workId: string) {
  "use cache: private";
  return readyOrMissing(await askOwn(seeWhatsLeft, { company, input: { workId } }));
}

export async function getCompanyWords(company: string, workId: string) {
  "use cache: private";
  return readyOrMissing(await askOwn(seeCompanyWords, { company, input: { workId } }));
}

export async function getMyCertificates(company: string) {
  "use cache: private";
  return readyOrMissing(await askOwn(seeMyCertificates, { company, input: {} }));
}
