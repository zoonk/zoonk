"use server";

import { type NewCompany, openCompany } from "@zoonk/core/teams/company/open-company";
import { readCompanySite } from "@zoonk/core/teams/company/read-company-site";
import { joinByDomain, joinWithLink } from "@zoonk/core/teams/joining/ask-to-join";
import { acceptInvitation } from "@zoonk/core/teams/joining/invitation";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function readSiteAction(typed: Unchecked<string>) {
  return typeof typed === "string" ? readCompanySite(typed) : null;
}

export async function openCompanyAction(company: Unchecked<NewCompany>) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The capability's own schema reads it.
  return openCompany(company as NewCompany);
}

export async function joinByDomainAction(address: Unchecked<string>, name: Unchecked<string>) {
  return typeof address === "string" && typeof name === "string"
    ? joinByDomain({ address, locale: await getAppLocale(), name })
    : { status: "ended" as const };
}

export async function joinWithLinkAction(token: Unchecked<string>, name: Unchecked<string>) {
  return typeof token === "string" && typeof name === "string"
    ? joinWithLink({ locale: await getAppLocale(), name, token })
    : { status: "ended" as const };
}

export async function acceptInvitationAction(token: Unchecked<string>) {
  return typeof token === "string" ? acceptInvitation(token) : { status: "ended" as const };
}
