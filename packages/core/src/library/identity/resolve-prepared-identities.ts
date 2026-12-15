import { splitEvenly } from "@zoonk/utils/split-evenly";
import {
  type LibraryIdentityResolution,
  type decideIdentity,
  type findIdentityChoices,
  type prepareLibraryIdentities,
} from "./resolve-library-identity";
import { type writeSearchTerms, type writeTermBatch } from "./write-search-terms";

const MAX_SUBJECTS_PER_CALL = 8;

export async function writeTermBatches(
  { analytics, serviceTier, subjects }: Parameters<typeof writeSearchTerms>[0],
  write: typeof writeTermBatch,
) {
  const chunks = splitEvenly({ items: subjects, size: MAX_SUBJECTS_PER_CALL });

  const batches = await Promise.all(
    chunks.map((chunk) => write({ analytics, serviceTier, subjects: chunk })),
  );

  return batches.flat();
}

export async function resolvePreparedIdentities(
  batch: Awaited<ReturnType<typeof prepareLibraryIdentities>>,
  {
    decide,
    find,
    write,
  }: {
    decide: typeof decideIdentity;
    find: typeof findIdentityChoices;
    write: typeof writeTermBatch;
  },
): Promise<LibraryIdentityResolution[]> {
  const { analytics, known, requests, searchTerms } = batch;

  if (requests.length === 0) {
    return known.filter((resolution) => resolution !== null);
  }

  const terms = searchTerms ?? (await writeTermBatches(batch, write));
  const choices = await find({ requests, terms });

  const results = await Promise.all(
    choices.map(async (choice): Promise<LibraryIdentityResolution> =>
      choice.candidates.length > 0
        ? decide({ ...choice, analytics })
        : {
            identityKey: choice.search.identityKey,
            kind: "generate",
            searchTerms: choice.searchTerms,
            verdicts: [],
          },
    ),
  );

  const searched = results.values();

  return known.map((resolution) => {
    const result = resolution ?? searched.next().value;

    if (!result) {
      throw new Error("Missing Library identity decision.");
    }

    return result;
  });
}

export function withResolutions<T>(
  items: readonly T[],
  resolutions: readonly LibraryIdentityResolution[],
): { item: T; resolution: LibraryIdentityResolution }[] {
  return items.map((item, index) => {
    const resolution = resolutions[index];

    if (!resolution) {
      throw new Error("Missing Library resolution.");
    }

    return { item, resolution };
  });
}
