import "server-only";
import { prisma } from "@zoonk/db";
import { type LearnerSession } from "../../../users/get-session";

export type OpenBrandSite = { languages: string[]; name: string; organizationId: string };

/**
 * The page a person is on: claimed, or opened with its private link, and never one taken down. On a
 * company's own site only that company's exists.
 */
export async function findOpenBrandSite({
  brandSlug,
  previewKey,
  session,
}: {
  brandSlug: string;
  previewKey?: string;
  session: LearnerSession;
}): Promise<OpenBrandSite | null> {
  const organization = await prisma.organization.findFirst({
    select: { brandSite: { select: { languages: true } }, id: true, name: true },
    where: {
      brandSite: {
        OR: [{ claimedAt: { not: null } }, ...(previewKey ? [{ previewKey }] : [])],
        removedAt: null,
        state: "ready",
      },
      slug: brandSlug,
    },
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
