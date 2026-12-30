import "server-only";
import { db, foundRow, lt, sql, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { getProblemKey } from "../problems/problem-key";
import { toVisibleWords } from "./_utils/visible-words";
import { type CompanyAskInput } from "./contract";
import { liveCompanyWhere } from "./page-lesson-where";

/** Apart from every problem's own key, so a visitor's words are never taken for one of those. */
const toAskKey = (words: string) => `visitor:${getProblemKey(words)}`;

/**
 * Sends a company what a visitor of its page looked for and didn't find, in their words. The same
 * words count as one row, and nothing says who sent them, so a press sent again is told from another
 * visitor's only by coming within a minute. Only the company's team reads them (`FOR_OUR_MODELS`).
 * `empty`: there was nothing to see in them, so nothing was sent.
 */
export async function askCompany({
  brandSlug,
  input: { language, words },
}: {
  brandSlug: string;
  input: CompanyAskInput;
}): Promise<{ askId: string; status: "sent" } | { status: "empty" | "notFound" }> {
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

  const [counted] = await db
    .insert(brandProblems)
    .values({ ...key, askCount: 1, fromVisitor: true, summary: asked, title: asked })
    .onConflictDoUpdate({
      set: { askCount: sql`${brandProblems.askCount} + 1`, updatedAt: now },
      setWhere: lt(brandProblems.updatedAt, new Date(now.getTime() - MS_PER_MINUTE)),
      target: [brandProblems.organizationId, brandProblems.language, brandProblems.identityKey],
    })
    .returning({ id: brandProblems.id });

  const { id: askId } = counted ?? foundRow(await db.query.brandProblems.findFirst({ where: key }));

  return { askId, status: "sent" };
}
