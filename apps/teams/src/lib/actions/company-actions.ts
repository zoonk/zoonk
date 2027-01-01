"use server";

import { changeOwn } from "@zoonk/core/teams/access/run-own-capability";
import { readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { changeCompanySettings } from "@zoonk/core/teams/company/change-company";
import { sendLogo } from "@zoonk/core/teams/company/change-logo";
import { approvePeople, declinePeople } from "@zoonk/core/teams/joining/answer-people";
import {
  addPeopleFromList,
  bringPeople,
  readPeopleFrom,
  undoPeopleFromList,
} from "@zoonk/core/teams/joining/import-people";
import { makeJoinLink, stopJoinLink } from "@zoonk/core/teams/joining/join-links";
import { writeListEmails } from "@zoonk/core/teams/joining/people-list";
import { changeLastDay } from "@zoonk/core/teams/leaving/change-last-day";
import { changeEmail } from "@zoonk/core/teams/people/change-email";
import { changeGroupPeople } from "@zoonk/core/teams/people/change-group-people";
import { changeRole } from "@zoonk/core/teams/people/change-role";
import { makeGroup, renameGroup } from "@zoonk/core/teams/people/groups";
import { inviteAgain } from "@zoonk/core/teams/people/invite-again";
import { listPeople } from "@zoonk/core/teams/people/list-people";
import { pickFace } from "@zoonk/core/teams/people/pick-face";
import { pickLanguage } from "@zoonk/core/teams/people/pick-language";
import { renamePerson } from "@zoonk/core/teams/people/rename-person";
import { sendInvitations } from "@zoonk/core/teams/people/send-invitations";
import { bringBackPerson, takeOutPerson } from "@zoonk/core/teams/people/take-out";
import { seeMyTeam } from "@zoonk/core/teams/results/see-my-team";
import { changeNoticeLine, sendNotice } from "@zoonk/core/teams/settings/notice";
import { markNoticeRead } from "@zoonk/core/teams/settings/own-notice";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";
import { findPeople } from "../find-people";
import { getMyCompany } from "../my-company";
import { writeNotice } from "../notice-words";
import { type Input, NOT_FOUND, changeFor, changeOwnFor } from "./change-for";
import { readSentList } from "./sent-list";

/** What's sent is anything: the capability's own schema reads it, and its runner who may. */
function trust<Sent>(input: Unchecked<Sent>): Sent {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See above.
  return input as Sent;
}

export async function changeCompanyAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeCompanySettings>>,
) {
  return changeFor(changeCompanySettings, company, input);
}

/** Null takes it off. */
export async function sendLogoAction(company: Unchecked<string>, file: Unchecked<File | null>) {
  if (typeof company !== "string" || (file !== null && !(file instanceof File))) {
    return NOT_FOUND;
  }

  return sendLogo({ company, image: file && new Uint8Array(await file.arrayBuffer()) });
}

export async function approvePeopleAction(
  company: Unchecked<string>,
  personIds: Unchecked<string[]>,
) {
  return changeFor(approvePeople, company, { personIds });
}

export async function declinePeopleAction(
  company: Unchecked<string>,
  personIds: Unchecked<string[]>,
) {
  return changeFor(declinePeople, company, { personIds });
}

export async function makeLinkAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof makeJoinLink>>,
) {
  return changeFor(makeJoinLink, company, input);
}

export async function stopLinkAction(company: Unchecked<string>, linkId: Unchecked<string>) {
  return changeFor(stopJoinLink, company, { linkId });
}

export async function changeRoleAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeRole>>,
) {
  return changeFor(changeRole, company, input);
}

export async function changeGroupPeopleAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeGroupPeople>>,
) {
  return changeFor(changeGroupPeople, company, input);
}

export async function makeGroupAction(company: Unchecked<string>, name: Unchecked<string>) {
  return changeFor(makeGroup, company, { name });
}

export async function renamePersonAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof renamePerson>>,
) {
  return changeFor(renamePerson, company, input);
}

export async function changeEmailAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeEmail>>,
) {
  return changeFor(changeEmail, company, input);
}

export async function renameGroupAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof renameGroup>>,
) {
  return changeFor(renameGroup, company, input);
}

export async function findGroupPeopleAction(
  company: Unchecked<string>,
  asked: Unchecked<{ groupId: string; search: string }>,
): Promise<{ id: string; isIn: boolean; name: string }[] | null> {
  if (typeof company !== "string") {
    return null;
  }

  const { groupId, search } = trust(asked);

  const [members, everybody] = await Promise.all([
    readTeams(listPeople, { company, input: { groupId, search } }),
    readTeams(listPeople, { company, input: { search } }),
  ]);

  if (members.status !== "ready" || everybody.status !== "ready") {
    return null;
  }

  return [
    ...members.data.people.map(({ id, name }) => ({ id, isIn: true, name })),
    ...everybody.data.people
      .filter(({ groups }) => !groups.some(({ id }) => id === groupId))
      .map(({ id, name }) => ({ id, isIn: false, name })),
  ];
}

export async function sendInvitationsAction(company: Unchecked<string>) {
  return changeFor(sendInvitations, company, {});
}

export async function inviteAgainAction(company: Unchecked<string>, personId: Unchecked<string>) {
  return changeFor(inviteAgain, company, { personId });
}

export async function changeLastDayAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeLastDay>>,
) {
  return changeFor(changeLastDay, company, input);
}

export async function bringBackAction(company: Unchecked<string>, personId: Unchecked<string>) {
  return changeFor(bringBackPerson, company, { personId });
}

export async function takeOutAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof takeOutPerson>>,
) {
  return changeFor(takeOutPerson, company, input);
}

export async function changeNoticeLineAction(company: Unchecked<string>, line: Unchecked<string>) {
  return changeFor(changeNoticeLine, company, { line });
}

export async function sendNoticeAction(company: Unchecked<string>) {
  return changeFor(sendNotice, company, {});
}

/** The words kept are the ones our server writes for the page they had on screen, never any that are sent. */
export async function markNoticeReadAction(
  company: Unchecked<string>,
  seen: Unchecked<{ locale: SupportedLocale; version: string }>,
) {
  if (typeof company !== "string" || typeof seen !== "object" || !("version" in seen)) {
    return NOT_FOUND;
  }

  const { locale, version } = seen;

  if (typeof version !== "string" || !isValidLocale(locale)) {
    return NOT_FOUND;
  }

  const mine = await getMyCompany(Promise.resolve({ company }));

  if (!mine) {
    return NOT_FOUND;
  }

  const words = await writeNotice({ company, companyName: mine.name, locale });
  return changeOwn(markNoticeRead, { company, input: { language: locale, version, words } });
}

export async function readListAction(company: Unchecked<string>, form: Unchecked<FormData>) {
  if (typeof company !== "string" || !(form instanceof FormData)) {
    return NOT_FOUND;
  }

  return readPeopleFrom({ company, list: await readSentList(form) });
}

const broughtSchema = z.object({
  company: z.string(),
  people: z.array(z.object({ email: z.string(), name: z.string() })),
});

export async function bringPeopleAction(sent: Unchecked<z.input<typeof broughtSchema>>) {
  const { data } = broughtSchema.safeParse(sent);
  return data ? bringPeople(data) : NOT_FOUND;
}

export async function addListAction(
  company: Unchecked<string>,
  input: Unchecked<{
    answers: Record<string, boolean>;
    left: string[];
    listId: string;
    out: string[];
  }>,
) {
  return typeof company === "string" ? addPeopleFromList({ company, ...trust(input) }) : NOT_FOUND;
}

export async function writeListEmailsAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof writeListEmails>>,
) {
  return changeFor(writeListEmails, company, input);
}

export async function undoListAction(company: Unchecked<string>, listId: Unchecked<string>) {
  return typeof company === "string"
    ? undoPeopleFromList({ company, listId: trust(listId) })
    : NOT_FOUND;
}

export async function findPeopleAction(company: Unchecked<string>, search: Unchecked<string>) {
  return findPeople({ company, search });
}

/** Of the team somebody leads, with what each of them has, where the page couldn't hold them all. */
export async function findInMyTeamAction(company: Unchecked<string>, search: Unchecked<string>) {
  if (typeof company !== "string") {
    return null;
  }

  const seen = await readTeams(seeMyTeam, { company, input: { search: trust(search) } });
  return seen.status === "ready" ? seen.data : null;
}

const moreSchema = z.object({
  after: z.string(),
  company: z.string(),
  search: z.string().optional(),
});

/** The next ones of a long list, after the last one on the screen. */
export async function findMorePeopleAction(
  sent: Unchecked<z.input<typeof moreSchema>>,
): Promise<Pick<z.output<typeof listPeople.output>, "next" | "people"> | null> {
  const { data } = moreSchema.safeParse(sent);

  if (!data) {
    return null;
  }

  const { company, ...input } = data;
  const found = await readTeams(listPeople, { company, input });
  return found.status === "ready" ? { next: found.data.next, people: found.data.people } : null;
}

export async function pickLanguageAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof pickLanguage>>,
) {
  return changeOwnFor(pickLanguage, company, input);
}

export async function pickFaceAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof pickFace>>,
) {
  return changeOwnFor(pickFace, company, input);
}
