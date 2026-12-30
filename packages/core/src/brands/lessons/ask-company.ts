import "server-only";
import { db, lt, sql, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { getProblemIdentityKey } from "../../library/identity/kinds/problem-identity";
import { toVisibleWords } from "./_utils/visible-words";
import { type CompanyAskInput } from "./contract";
import { liveCompanyWhere } from "./page-lesson-where";

/** Apart from every problem's own key, so a visitor's words are never taken for one of those. */
const toAskKey = (words: string) => `visitor:${getProblemIdentityKey(words)}`;

/**
 * Sends a company what a visitor of its page looked for and didn't find, in their words. The same
 * words count as one row, and nothing says who sent them, so a press sent again is told from another
 * visitor's only by coming within a minute. Only the company's team reads them (`FOR_OUR_MODELS`).
 */
export async function askCompany({
  brandSlug,
  input: { language, words },
}: {
  brandSlug: string;
  input: CompanyAskInput;
}): Promise<{ status: "notFound" | "sent" }> {
  const company = await db.query.organizations.findFirst({
    columns: { id: true },
    where: liveCompanyWhere(brandSlug),
  });

  if (!company) {
    return { status: "notFound" };
  }

  const { brandProblems } = tables;
  const asked = toVisibleWords(words);
  const now = new Date();

  if (asked) {
    await db
      .insert(brandProblems)
      .values({
        answerable: false,
        askCount: 1,
        fromVisitor: true,
        identityKey: toAskKey(asked),
        language,
        organizationId: company.id,
        summary: asked,
        title: asked,
      })
      .onConflictDoUpdate({
        set: { askCount: sql`${brandProblems.askCount} + 1`, updatedAt: now },
        setWhere: lt(brandProblems.updatedAt, new Date(now.getTime() - MS_PER_MINUTE)),
        target: [brandProblems.organizationId, brandProblems.language, brandProblems.identityKey],
      });
  }

  return { status: "sent" };
}
