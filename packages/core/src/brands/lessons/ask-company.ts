import "server-only";
import { db, foundRow, sql, tables } from "@zoonk/db";
import { getBrandProfile } from "../directory/get-brand-profile";
import { getProblemKey } from "../problems/problem-key";
import { type CompanyAskInput } from "./contract";

const SPACES_AND_CONTROLS = /[\s\p{Cc}\p{Cf}]+/gu;

/** Apart from every problem's own key, so a visitor's words are never taken for one of those. */
const toAskKey = (words: string) => `visitor:${getProblemKey(words)}`;

/**
 * Sends a company what a visitor of its page looked for and didn't find, in their words. The same
 * words count as one, and nothing says who sent them. Only the company's team reads them: anything
 * that gives a model its problems leaves out `fromVisitor`.
 */
export async function askCompany({
  brandSlug,
  input: { language, words },
}: {
  brandSlug: string;
  input: CompanyAskInput;
}): Promise<{ askId: string; status: "sent" } | { status: "notFound" }> {
  const brand = await getBrandProfile({ brandSlug, language });

  if (!brand?.isClaimed) {
    return { status: "notFound" };
  }

  const { brandProblems } = tables;
  const asked = words.replaceAll(SPACES_AND_CONTROLS, " ").trim();

  const { id: askId } = await db
    .insert(brandProblems)
    .values({
      answerable: false,
      askCount: 1,
      fromVisitor: true,
      identityKey: toAskKey(asked),
      language,
      organizationId: brand.id,
      summary: asked,
      title: asked,
    })
    .onConflictDoUpdate({
      set: { askCount: sql`${brandProblems.askCount} + 1` },
      target: [brandProblems.organizationId, brandProblems.language, brandProblems.identityKey],
    })
    .returning({ id: brandProblems.id })
    .then(foundRow);

  return { askId, status: "sent" };
}
