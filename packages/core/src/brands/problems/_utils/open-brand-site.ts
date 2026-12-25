import "server-only";
import { db, getAddressWhere } from "@zoonk/db";
import { type LearnerSession } from "../../../users/get-session";

export type OpenBrandSite = { languages: string[]; name: string; organizationId: string };

/**
 * The page a person is on: claimed, or one nobody claimed that they opened with its private link,
 * and never one taken down. On a company's own site only that company's exists, and a session there
 * means the request held the link's key, which is checked with it and never sent here, or, before the
 * company goes live, that they're on its team (`siteIdentity`).
 */
export async function findOpenBrandSite({
  brandSlug,
  session,
}: {
  brandSlug: string;
  session: LearnerSession;
}): Promise<OpenBrandSite | null> {
  const organization = await db.query.organizations.findFirst({
    columns: { id: true, name: true },
    where: {
      ...getAddressWhere(brandSlug),
      brandSite: {
        OR: [
          { claimedAt: { isNotNull: true }, state: "ready" },
          ...(session.site
            ? [
                {
                  organizationId: session.site.organizationId,
                  state: { in: ["draft" as const, "ready" as const] },
                },
              ]
            : []),
        ],
        removedAt: { isNull: true },
      },
    },
    with: { brandSite: { columns: { languages: true } } },
  });

  const isElsewhere = session.site !== null && session.site.organizationId !== organization?.id;

  return organization?.brandSite && !isElsewhere
    ? {
        languages: organization.brandSite.languages,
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
