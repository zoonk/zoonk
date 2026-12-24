import "server-only";
import { and, getAddressWhere, listOf, or, prisma } from "@zoonk/db";
import { type LearnerSession } from "../../../users/get-session";

export type OpenBrandSite = { languages: string[]; name: string; organizationId: string };

/**
 * The page a person is on: claimed, or one nobody claimed that they opened with its private link,
 * and never one taken down. On a company's own site only that company's exists, and a session there
 * means the request held the link's key, which is checked with it and never sent here.
 */
export async function findOpenBrandSite({
  brandSlug,
  session,
}: {
  brandSlug: string;
  session: LearnerSession;
}): Promise<OpenBrandSite | null> {
  const { site } = session;

  const organization = await prisma.orm.public.Organization.where(getAddressWhere(brandSlug))
    .where((company) =>
      company.brandSite.some((page) =>
        and(
          or(
            page.claimedAt.isNotNull(),
            ...(site ? [page.organizationId.eq(site.organizationId)] : []),
          ),
          page.removedAt.isNull(),
          page.state.eq("ready"),
        ),
      ),
    )
    .select("id", "name")
    .include("brandSite", (page) => page.select("languages"))
    .first();

  const isElsewhere = site !== null && site.organizationId !== organization?.id;

  return organization?.brandSite && !isElsewhere
    ? {
        languages: listOf(organization.brandSite.languages),
        name: organization.name,
        organizationId: organization.id,
      }
    : null;
}

/** A company answers only in the languages it offers, the first being its main one. */
export function pickSiteLanguage({
  language,
  languages,
}: {
  language: string;
  languages: readonly string[];
}): string {
  return languages.includes(language) ? language : (languages[0] ?? language);
}
