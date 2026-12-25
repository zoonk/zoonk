import "server-only";
import { askOwn } from "@zoonk/core/teams/access/run-own-capability";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { seeDayOne } from "@zoonk/core/teams/company/day-one";
import { seeChat } from "@zoonk/core/teams/giving/send-to-chat";
import { seeNewPeopleToMe } from "@zoonk/core/teams/path/for-new-people";
import { listNewPeople } from "@zoonk/core/teams/path/see-first-month";
import { seeQuestionsToMe } from "@zoonk/core/teams/required/questions";
import { listToKeepRight } from "@zoonk/core/teams/results/list-to-keep-right";
import { seeHome } from "@zoonk/core/teams/results/see-home";
import { seeToday } from "@zoonk/core/teams/today/see-today";
import { readyOrMissing } from "./ready-or-missing";

/**
 * Whatever Today shows. A new server loads this whole file before its first page, so another page's
 * reads go in a file of their own.
 */

export async function getToday(company: string) {
  "use cache: private";
  return askOwn(seeToday, { company, input: {} });
}

export async function getHome(company: string) {
  "use cache: private";
  return askTeams(seeHome, { company, input: {} });
}

export async function getDayOne(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(seeDayOne, { company, input: {} }));
}

export async function isForChat(company: string): Promise<boolean> {
  "use cache: private";
  const seen = await askTeams(seeChat, { company, input: {} });
  return seen.status === "ready" && seen.data.isOpen;
}

export async function getNewPeople(company: string) {
  "use cache: private";
  return askTeams(listNewPeople, { company, input: {} });
}

export async function getNewPeopleToMe(company: string) {
  "use cache: private";
  return askOwn(seeNewPeopleToMe, { company, input: {} });
}

export async function getQuestionsToMe(company: string) {
  "use cache: private";
  return readyOrMissing(await askOwn(seeQuestionsToMe, { company, input: {} }));
}

export async function getToKeepRight(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(listToKeepRight, { company, input: {} }));
}

(globalThis as any).probeMark?.("today reads loaded");
