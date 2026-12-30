import "server-only";
import { db, sql, tables } from "@zoonk/db";
import { getProblemIdentityKey } from "../../library/identity/kinds/problem-identity";
import { getBrandProfile } from "../directory/get-brand-profile";
import { type CompanyAskInput } from "./contract";

const SPACES_AND_CONTROLS = /[\s\p{Cc}\p{Cf}]+/gu;

/** Apart from every problem's own key, so a visitor's words are never taken for one of those. */
const toAskKey = (words: string) => `visitor:${getProblemIdentityKey(words)}`;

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
}): Promise<{ status: "notFound" | "sent" }> {
  const brand = await getBrandProfile({ brandSlug, language });

  if (!brand?.isClaimed) {
    return { status: "notFound" };
  }

  const { brandProblems } = tables;
  const asked = words.replaceAll(SPACES_AND_CONTROLS, " ").trim();

  await db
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
    });

  return { status: "sent" };
}
