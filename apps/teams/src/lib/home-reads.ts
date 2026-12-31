import "server-only";
import { askOwn } from "@zoonk/core/teams/access/run-own-capability";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { seeDayOne } from "@zoonk/core/teams/company/day-one";
import { seeChat } from "@zoonk/core/teams/giving/send-to-chat";
import { seeNewPeopleToMe } from "@zoonk/core/teams/path/for-new-people";
import { seeQuestionsToMe } from "@zoonk/core/teams/required/questions";
import { seeDaysAhead } from "@zoonk/core/teams/results/see-days-ahead";
import { seeHome } from "@zoonk/core/teams/results/see-home";
import { seeMyTeam } from "@zoonk/core/teams/results/see-my-team";
import { orderQueue } from "@zoonk/core/teams/today/order-queue";
import { seeToday } from "@zoonk/core/teams/today/see-today";
import { readyOrMissing } from "./ready-or-missing";

/**
 * Whatever Home shows. A new server loads this whole file before its first page, so another page's
 * reads go in a file of their own.
 */

async function getToday(company: string) {
  "use cache: private";
  return askOwn(seeToday, { company, input: {} });
}

async function getHome(company: string) {
  "use cache: private";
  return askTeams(seeHome, { company, input: {} });
}

async function getNewPeopleToMe(company: string) {
  "use cache: private";
  return askOwn(seeNewPeopleToMe, { company, input: {} });
}

async function getQuestionsToMe(company: string) {
  "use cache: private";
  return askOwn(seeQuestionsToMe, { company, input: {} });
}

/** All that waits for whoever is reading, in the order to take it, with what's theirs beside it. */
export async function getQueue(company: string) {
  const [home, mine, newPeople, questions] = await Promise.all([
    getHome(company).then(readyOrMissing),
    getToday(company).then(readyOrMissing),
    getNewPeopleToMe(company).then(readyOrMissing),
    getQuestionsToMe(company).then(readyOrMissing),
  ]);

  return {
    entries: orderQueue({
      home,
      mine,
      newPeople: newPeople.rows,
      questions: questions.questions,
    }),
    mine,
  };
}

export async function getDaysAhead(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(seeDaysAhead, { company, input: {} }));
}

export async function getMyTeam(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(seeMyTeam, { company, input: {} }));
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
