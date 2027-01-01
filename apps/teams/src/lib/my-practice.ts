import "server-only";
import { seeWhatToShow } from "@zoonk/core/practice/asked-to-show";
import { listMyPractices, seeSituation } from "@zoonk/core/practice/list-practices";
import { seeColleaguePart } from "@zoonk/core/practice/play-colleague";
import { seePractice } from "@zoonk/core/practice/see-practice";
import { seeTeamPractice, seeWhoPracticed } from "@zoonk/core/practice/see-team";
import { listMyShown, seeWhoToShow } from "@zoonk/core/practice/show-practice";
import { listShownToMe, seeShownPractice } from "@zoonk/core/practice/shown-to-me";
import { listSituations, seeSituationPage } from "@zoonk/core/practice/situations";
import { askOwn } from "@zoonk/core/teams/access/run-own-capability";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { isUuid } from "@zoonk/utils/uuid";
import { type z } from "zod";
import { missing } from "./ready-or-missing";

/** Everything written about somebody to practice with, what they hide included: for whoever writes it. */
export type PracticeWritten = z.output<typeof seeSituationPage.output>["page"];

export async function getMyPractices(company: string) {
  "use cache: private";
  return askOwn(listMyPractices, { company, input: {} });
}

export async function getSituation({
  company,
  situationId,
  workId,
}: {
  company: string;
  situationId: string;
  workId: string | null;
}) {
  "use cache: private";
  return askOwn(seeSituation, { company, input: { situationId, workId } });
}

/** For the pages of one conversation, whose address may name the work it's for. */
export async function getSituationToPractice({
  params,
  searchParams,
}: {
  params: Promise<{ company: string; situation: string }>;
  searchParams: Promise<{ work?: string | string[] }>;
}) {
  const [{ company, situation: situationId }, { work }] = await Promise.all([params, searchParams]);
  const workId = typeof work === "string" && isUuid(work) ? work : null;
  const found = await getSituation({ company, situationId, workId });

  return found.status === "ready"
    ? { company, situation: found.data, situationId, workId }
    : missing();
}

export async function getPractice({ company, runId }: { company: string; runId: string }) {
  "use cache: private";
  return askOwn(seePractice, { company, input: { runId } });
}

export async function getColleaguePart({ company, runId }: { company: string; runId: string }) {
  "use cache: private";
  return askOwn(seeColleaguePart, { company, input: { runId } });
}

export async function getWhoToShow({ company, runId }: { company: string; runId: string }) {
  "use cache: private";
  return askOwn(seeWhoToShow, { company, input: { runId } });
}

export async function getWhatToShow({ company, workId }: { company: string; workId: string }) {
  "use cache: private";
  return askOwn(seeWhatToShow, { company, input: { workId } });
}

export async function getMyShown(company: string) {
  "use cache: private";
  return askOwn(listMyShown, { company, input: {} });
}

export async function getShownToMe(company: string) {
  "use cache: private";
  return askTeams(listShownToMe, { company, input: {} });
}

export async function getShownPractice({ company, shownId }: { company: string; shownId: string }) {
  "use cache: private";
  return askTeams(seeShownPractice, { company, input: { shownId } });
}

export async function getSituations(company: string) {
  "use cache: private";
  return askTeams(listSituations, { company, input: {} });
}

export async function getSituationPage({
  company,
  situationId,
}: {
  company: string;
  situationId: string;
}) {
  "use cache: private";
  return askTeams(seeSituationPage, { company, input: { situationId } });
}

export async function getWhoPracticed({
  company,
  situationId,
}: {
  company: string;
  situationId: string;
}) {
  "use cache: private";
  return askTeams(seeWhoPracticed, { company, input: { situationId } });
}

export async function getTeamPractice(company: string) {
  "use cache: private";
  return askTeams(seeTeamPractice, { company, input: {} });
}
