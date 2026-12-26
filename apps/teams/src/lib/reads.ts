import "server-only";
import { askOwn } from "@zoonk/core/teams/access/run-own-capability";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { readCompanySettings } from "@zoonk/core/teams/company/change-company";
import { seeClosing } from "@zoonk/core/teams/data/close-company";
import { listWaitingPeople } from "@zoonk/core/teams/joining/answer-people";
import { listJoinLinks } from "@zoonk/core/teams/joining/join-links";
import { listGroups } from "@zoonk/core/teams/people/groups";
import { listOwners } from "@zoonk/core/teams/people/list-owners";
import { listPeople } from "@zoonk/core/teams/people/list-people";
import { listWhoLeft } from "@zoonk/core/teams/people/list-who-left";
import { countWhoNeedsLink, listSamePeople } from "@zoonk/core/teams/people/same-people";
import { seeHeldInvitations } from "@zoonk/core/teams/people/send-invitations";
import { readHistory } from "@zoonk/core/teams/settings/history";
import { readNotice } from "@zoonk/core/teams/settings/notice";
import { seeNotice } from "@zoonk/core/teams/settings/own-notice";
import { type RoleRow, listRolePeople, listRoles } from "@zoonk/core/teams/settings/roles";
import { readyOrMissing } from "./ready-or-missing";

/** What each page shows is one capability's answer, read for one person and ready before their tap. */

export async function getPeople(input: { after?: string; company: string; search?: string }) {
  "use cache: private";
  const { company, ...asked } = input;
  return readyOrMissing(await askTeams(listPeople, { company, input: asked }));
}

export async function getGroups(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(listGroups, { company, input: {} }));
}

export async function getWaitingPeople(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(listWaitingPeople, { company, input: {} }));
}

export async function getWhoNeedsLink(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(countWhoNeedsLink, { company, input: {} })).people;
}

export async function getOwners(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(listOwners, { company, input: {} }));
}

export async function getSamePeople(input: { company: string; personId?: string }) {
  "use cache: private";
  const { company, personId } = input;
  return readyOrMissing(await askTeams(listSamePeople, { company, input: { personId } }));
}

export async function getWhoLeft(input: { after?: string; company: string; search?: string }) {
  "use cache: private";
  const { company, ...asked } = input;
  return readyOrMissing(await askTeams(listWhoLeft, { company, input: asked }));
}

export async function getHeldInvitations(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(seeHeldInvitations, { company, input: {} }));
}

export async function getJoinLinks(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(listJoinLinks, { company, input: {} }));
}

export async function getSettings(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(readCompanySettings, { company, input: {} }));
}

export async function getRoles(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(listRoles, { company, input: {} }));
}

export async function getRolePeople(company: string, role: Exclude<RoleRow, "learns">) {
  "use cache: private";
  return readyOrMissing(await askTeams(listRolePeople, { company, input: { role } }));
}

export async function getNotice(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(readNotice, { company, input: {} }));
}

export async function getOwnNotice(company: string) {
  "use cache: private";
  return readyOrMissing(await askOwn(seeNotice, { company, input: {} }));
}

export async function getHistory(company: string, after?: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(readHistory, { company, input: { after } }));
}

export async function getClosing(company: string) {
  "use cache: private";
  return readyOrMissing(await askTeams(seeClosing, { company, input: {} }));
}
