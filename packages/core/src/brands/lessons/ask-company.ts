import "server-only";
import { db, lt, matching, sql, tables } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { getProblemKey } from "../problems/problem-key";
import { toVisibleWords } from "./_utils/visible-words";
import { type CompanyAskInput } from "./contract";
import { liveCompanyWhere } from "./page-lesson-where";

/** Far past what a page's visitors ask in a day, so a script's never bury theirs. */
const NEW_A_DAY = 300;

/** Apart from every problem's own key, so a visitor's words are never taken for one of those. */
const toAskKey = (words: string) => `visitor:${getProblemKey(words)}`;

/**
 * Sends a company what a visitor of its page looked for and didn't find, in their words. The same
 * words count as one row, and nothing says who sent them, so a press sent again is told from another
 * visitor's only by coming within a minute. Only the company's team reads them (`FOR_OUR_MODELS`).
 * `empty`: there was nothing to see in them, so nothing was sent. `full`: too many new ones today.
 */
export async function askCompany({
  brandSlug,
  input: { language, words },
}: {
  brandSlug: string;
  input: CompanyAskInput;
}): Promise<{ status: "empty" | "full" | "notFound" | "sent" }> {
  const company = await db.query.organizations.findFirst({
    columns: { id: true },
    where: liveCompanyWhere(brandSlug),
  });

  if (!company) {
    return { status: "notFound" };
  }

  const asked = toVisibleWords(words);

  if (!asked) {
    return { status: "empty" };
  }

  const { brandProblems } = tables;
  const now = new Date();
  const key = { identityKey: toAskKey(asked), language, organizationId: company.id };

  return db.transaction(async (tx) => {
    // One at a time, so many at once never pass the day's limit.
    await tx.execute(
      sql`SELECT id FROM organizations WHERE id = ${company.id}::uuid FOR NO KEY UPDATE`,
    );

    const [known, today] = await Promise.all([
      tx.$count(brandProblems, matching.brandProblems(key)),
      tx.$count(
        brandProblems,
        matching.brandProblems({
          createdAt: { gt: new Date(now.getTime() - MS_PER_DAY) },
          fromVisitor: true,
          organizationId: company.id,
        }),
      ),
    ]);

    if (known === 0 && today >= NEW_A_DAY) {
      return { status: "full" };
    }

    await tx
      .insert(brandProblems)
      .values({ ...key, askCount: 1, fromVisitor: true, summary: asked, title: asked })
      .onConflictDoUpdate({
        set: { askCount: sql`${brandProblems.askCount} + 1`, updatedAt: now },
        setWhere: lt(brandProblems.updatedAt, new Date(now.getTime() - MS_PER_MINUTE)),
        target: [brandProblems.organizationId, brandProblems.language, brandProblems.identityKey],
      });

    return { status: "sent" };
  });
}
