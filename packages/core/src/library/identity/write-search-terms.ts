import "server-only";
import { type LibraryIdentitySubject } from "@zoonk/ai/tasks/identity/library-identity-subject";
import {
  type SearchTermsParams,
  generateSearchTerms,
} from "@zoonk/ai/tasks/identity/library-search-terms";
import { writeTermBatches } from "./resolve-prepared-identities";

export async function writeTermBatch(input: SearchTermsParams) {
  const { data } = await generateSearchTerms(input);
  return data.subjects.map((entry) => entry.terms);
}

export async function writeSearchTerms({
  analytics,
  serviceTier,
  subjects,
}: Pick<SearchTermsParams, "analytics" | "serviceTier"> & {
  subjects: readonly LibraryIdentitySubject[];
}): Promise<string[][]> {
  return writeTermBatches({ analytics, serviceTier, subjects }, writeTermBatch);
}

export async function writeSourceSearchTerms({
  analytics,
  subjects,
}: Pick<SearchTermsParams, "analytics"> & { subjects: [LibraryIdentitySubject] }) {
  const [terms] = await writeSearchTerms({ analytics, subjects });
  return terms ?? [];
}
