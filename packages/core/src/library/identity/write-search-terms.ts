import "server-only";
import { type LibraryIdentitySubject } from "@zoonk/ai/tasks/identity/library-identity-subject";
import {
  type SearchTermsParams,
  generateSearchTerms,
} from "@zoonk/ai/tasks/identity/library-search-terms";
import { splitEvenly } from "@zoonk/utils/split-evenly";

const MAX_SUBJECTS_PER_CALL = 8;

export async function writeSearchTerms({
  analytics,
  serviceTier,
  subjects,
}: Pick<SearchTermsParams, "analytics" | "serviceTier"> & {
  subjects: readonly LibraryIdentitySubject[];
}): Promise<string[][]> {
  const chunks = splitEvenly({ items: subjects, size: MAX_SUBJECTS_PER_CALL });

  const written = await Promise.all(
    chunks.map((chunk) => generateSearchTerms({ analytics, serviceTier, subjects: chunk })),
  );

  return written.flatMap(({ data }) => data.subjects.map((subject) => subject.terms));
}

export async function writeSourceSearchTerms({
  analytics,
  subjects,
}: Pick<SearchTermsParams, "analytics"> & { subjects: [LibraryIdentitySubject] }) {
  const [terms] = await writeSearchTerms({ analytics, subjects });
  return terms ?? [];
}
