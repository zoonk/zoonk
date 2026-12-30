import "server-only";
import { db, sql, tables } from "@zoonk/db";
import { getProblemIdentityKey } from "../../library/identity/kinds/problem-identity";
import { getBrandProfile } from "../directory/get-brand-profile";
import { type CompanyAskInput } from "./contract";

/**
 * Sends a company what a visitor of its page looked for and didn't find, in their words. The same
 * words count as one, and nothing says who sent them.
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

  await db
    .insert(brandProblems)
    .values({
      answerable: false,
      askCount: 1,
      fromVisitor: true,
      identityKey: getProblemIdentityKey(words),
      language,
      organizationId: brand.id,
      summary: words,
      title: words,
    })
    .onConflictDoUpdate({
      set: { askCount: sql`${brandProblems.askCount} + 1` },
      target: [brandProblems.organizationId, brandProblems.language, brandProblems.identityKey],
    });

  return { status: "sent" };
}
