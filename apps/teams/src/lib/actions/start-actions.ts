"use server";

import { showChange } from "@zoonk/core/cache/show-change";
import { type NewCompany, openCompany } from "@zoonk/core/teams/company/open-company";
import { readCompanySite } from "@zoonk/core/teams/company/read-company-site";
import { joinByDomain, joinWithLink } from "@zoonk/core/teams/joining/ask-to-join";
import { enterListed } from "@zoonk/core/teams/joining/enter-listed";
import { acceptInvitation, sendNewInvitation } from "@zoonk/core/teams/joining/invitation";
import { DEFAULT_LOCALE, type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function readSiteAction(typed: Unchecked<string>) {
  return typeof typed === "string" ? readCompanySite(typed) : null;
}

export async function openCompanyAction(company: Unchecked<NewCompany>) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The capability's own schema reads it.
  return openCompany(company as NewCompany);
}

/** Pages they opened before still say they aren't in. */
async function showJoined<Answer extends { status: string }>(
  joining: Promise<Answer>,
): Promise<Answer> {
  const joined = await joining;

  if (joined.status === "in") {
    showChange();
  }

  return joined;
}

type Asked = {
  /** The page's language, which an action can't read by itself. */
  locale: SupportedLocale;
  name: string;
};

function readAsked(asked: Unchecked<Asked>): Asked | null {
  if (typeof asked !== "object" || !("name" in asked) || typeof asked.name !== "string") {
    return null;
  }

  const { locale, name } = asked;
  return { locale: isValidLocale(locale) ? locale : DEFAULT_LOCALE, name };
}

export async function joinByDomainAction(address: Unchecked<string>, asked: Unchecked<Asked>) {
  const person = readAsked(asked);

  return typeof address === "string" && person
    ? showJoined(joinByDomain({ address, ...person }))
    : { status: "ended" as const };
}

export async function enterListedAction(
  address: Unchecked<string>,
  locale: Unchecked<SupportedLocale>,
) {
  return typeof address === "string" && typeof locale === "string" && isValidLocale(locale)
    ? showJoined(enterListed({ address, locale }))
    : { status: "ended" as const };
}

export async function joinWithLinkAction(token: Unchecked<string>, asked: Unchecked<Asked>) {
  const person = readAsked(asked);

  return typeof token === "string" && person
    ? showJoined(joinWithLink({ ...person, token }))
    : { status: "ended" as const };
}

export async function acceptInvitationAction(
  token: Unchecked<string>,
  locale: Unchecked<SupportedLocale>,
) {
  return typeof token === "string" && typeof locale === "string" && isValidLocale(locale)
    ? showJoined(acceptInvitation(token, locale))
    : { status: "ended" as const };
}

export async function sendNewInvitationAction(token: Unchecked<string>): Promise<boolean> {
  return typeof token === "string" && sendNewInvitation(token);
}
