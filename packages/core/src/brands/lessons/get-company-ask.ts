import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getLearnerSession } from "../../users/get-session";

export type CompanyAsk = {
  company: {
    color: string | null;
    domain: string | null;
    logo: string | null;
    name: string;
    slug: string;
  };
  id: string;
  language: string;
  words: string;
};

/**
 * What a visitor sent a company with `askCompany`, by the id it was saved under. Nothing says who sent
 * it, so whoever holds the id reads it back.
 */
export async function getCompanyAsk({
  askId,
}: {
  askId: string;
}): Promise<{ ask: CompanyAsk; status: "ready" } | { status: "notFound" | "unauthorized" }> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const asked = isUuid(askId)
    ? await db.query.brandProblems.findFirst({
        columns: { id: true, language: true, title: true },
        where: {
          fromVisitor: true,
          id: askId,
          organization: {
            brandSite: {
              claimedAt: { isNotNull: true },
              removedAt: { isNull: true },
              state: "ready",
            },
          },
          ...(session.site && { organizationId: session.site.organizationId }),
        },
        with: {
          organization: {
            columns: { domain: true, logo: true, name: true, slug: true },
            with: { brandSite: { columns: { color: true } } },
          },
        },
      })
    : null;

  if (!asked?.organization) {
    return { status: "notFound" };
  }

  const { brandSite, ...company } = asked.organization;

  return {
    ask: {
      company: { ...company, color: brandSite?.color ?? null },
      id: asked.id,
      language: asked.language,
      words: asked.title,
    },
    status: "ready",
  };
}
