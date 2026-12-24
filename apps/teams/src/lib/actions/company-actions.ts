"use server";

import { changeOwn } from "@zoonk/core/teams/access/run-own-capability";
import { changeTeams, readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { changeCompanySettings } from "@zoonk/core/teams/company/change-company";
import { sendLogo } from "@zoonk/core/teams/company/change-logo";
import { approvePeople, declinePeople } from "@zoonk/core/teams/joining/answer-people";
import {
  addPeopleFromList,
  readPeopleFrom,
  undoPeopleFromList,
} from "@zoonk/core/teams/joining/import-people";
import { makeJoinLink, stopJoinLink } from "@zoonk/core/teams/joining/join-links";
import { changeLastDay } from "@zoonk/core/teams/leaving/change-last-day";
import { changeGroupPeople } from "@zoonk/core/teams/people/change-group-people";
import { changeRole } from "@zoonk/core/teams/people/change-role";
import { makeGroup, renameGroup } from "@zoonk/core/teams/people/groups";
import { inviteAgain } from "@zoonk/core/teams/people/invite-again";
import { listPeople } from "@zoonk/core/teams/people/list-people";
import { pickLanguage } from "@zoonk/core/teams/people/pick-language";
import { bringBackPerson, takeOutPerson } from "@zoonk/core/teams/people/take-out";
import { changeNoticeLine, sendNotice } from "@zoonk/core/teams/settings/notice";
import { markNoticeRead } from "@zoonk/core/teams/settings/own-notice";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";
import { getMyCompany } from "../my-company";
import { writeNotice } from "../notice-words";

type Input<Capability extends { input: z.ZodObject }> = z.input<Capability["input"]>;

const NOT_FOUND = { status: "notFound" } as const;

/** What's sent is anything: the capability's own schema reads it, and its runner who may. */
function trust<Sent>(input: Unchecked<Sent>): Sent {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See above.
  return input as Sent;
}

export async function changeCompanyAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeCompanySettings>>,
) {
  return typeof company === "string"
    ? changeTeams(changeCompanySettings, { company, input: trust(input) })
    : NOT_FOUND;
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
  return typeof company === "string"
    ? changeTeams(approvePeople, { company, input: { personIds: trust(personIds) } })
    : NOT_FOUND;
}

export async function declinePeopleAction(
  company: Unchecked<string>,
  personIds: Unchecked<string[]>,
) {
  return typeof company === "string"
    ? changeTeams(declinePeople, { company, input: { personIds: trust(personIds) } })
    : NOT_FOUND;
}

export async function makeLinkAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof makeJoinLink>>,
) {
  return typeof company === "string"
    ? changeTeams(makeJoinLink, { company, input: trust(input) })
    : NOT_FOUND;
}

export async function stopLinkAction(company: Unchecked<string>, linkId: Unchecked<string>) {
  return typeof company === "string"
    ? changeTeams(stopJoinLink, { company, input: { linkId: trust(linkId) } })
    : NOT_FOUND;
}

export async function changeRoleAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeRole>>,
) {
  return typeof company === "string"
    ? changeTeams(changeRole, { company, input: trust(input) })
    : NOT_FOUND;
}

export async function changeGroupPeopleAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeGroupPeople>>,
) {
  return typeof company === "string"
    ? changeTeams(changeGroupPeople, { company, input: trust(input) })
    : NOT_FOUND;
}

export async function makeGroupAction(company: Unchecked<string>, name: Unchecked<string>) {
  return typeof company === "string"
    ? changeTeams(makeGroup, { company, input: { name: trust(name) } })
    : NOT_FOUND;
}

export async function renameGroupAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof renameGroup>>,
) {
  return typeof company === "string"
    ? changeTeams(renameGroup, { company, input: trust(input) })
    : NOT_FOUND;
}

/** Whom a name finds and whether each is in the team. With nothing typed, whoever is in it comes first. */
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

export async function inviteAgainAction(company: Unchecked<string>, personId: Unchecked<string>) {
  return typeof company === "string"
    ? changeTeams(inviteAgain, { company, input: { personId: trust(personId) } })
    : NOT_FOUND;
}

export async function changeLastDayAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeLastDay>>,
) {
  return typeof company === "string"
    ? changeTeams(changeLastDay, { company, input: trust(input) })
    : NOT_FOUND;
}

export async function bringBackAction(company: Unchecked<string>, personId: Unchecked<string>) {
  return typeof company === "string"
    ? changeTeams(bringBackPerson, { company, input: { personId: trust(personId) } })
    : NOT_FOUND;
}

export async function takeOutAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof takeOutPerson>>,
) {
  return typeof company === "string"
    ? changeTeams(takeOutPerson, { company, input: trust(input) })
    : NOT_FOUND;
}

export async function changeNoticeLineAction(company: Unchecked<string>, line: Unchecked<string>) {
  return typeof company === "string"
    ? changeTeams(changeNoticeLine, { company, input: { line: trust(line) } })
    : NOT_FOUND;
}

export async function sendNoticeAction(company: Unchecked<string>) {
  return typeof company === "string" ? changeTeams(sendNotice, { company, input: {} }) : NOT_FOUND;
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

  const file = form.get("file");
  const text = form.get("text");

  if (file instanceof File) {
    return readPeopleFrom({
      company,
      list: {
        bytes: new Uint8Array(await file.arrayBuffer()),
        contentType: file.type,
        fileName: file.name,
      },
    });
  }

  return readPeopleFrom({
    company,
    list: { fileName: null, text: typeof text === "string" ? text : "" },
  });
}

export async function addListAction(
  company: Unchecked<string>,
  input: Unchecked<{ answers: Record<string, boolean>; left: string[]; listId: string }>,
) {
  return typeof company === "string" ? addPeopleFromList({ company, ...trust(input) }) : NOT_FOUND;
}

export async function undoListAction(company: Unchecked<string>, listId: Unchecked<string>) {
  return typeof company === "string"
    ? undoPeopleFromList({ company, listId: trust(listId) })
    : NOT_FOUND;
}

/** People to pick from by name, as somebody types. */
export async function findPeopleAction(
  company: Unchecked<string>,
  search: Unchecked<string>,
): Promise<{ id: string; name: string }[] | null> {
  if (typeof company !== "string" || typeof search !== "string") {
    return null;
  }

  const found = await readTeams(listPeople, { company, input: { search } });
  return found.status === "ready" ? found.data.people.map(({ id, name }) => ({ id, name })) : null;
}

export async function pickLanguageAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof pickLanguage>>,
) {
  return typeof company === "string"
    ? changeOwn(pickLanguage, { company, input: trust(input) })
    : NOT_FOUND;
}
