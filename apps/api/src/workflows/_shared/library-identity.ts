import {
  decideIdentity,
  findIdentityChoices,
  prepareLibraryIdentities,
  type resolveLibraryIdentity,
} from "@zoonk/core/library/identity/resolve-library-identity";
import { resolvePreparedIdentities } from "@zoonk/core/library/identity/resolve-prepared-identities";
import { writeTermBatch } from "@zoonk/core/library/identity/write-search-terms";

async function writeTermBatchStep(input: Parameters<typeof writeTermBatch>[0]) {
  "use step";
  return writeTermBatch(input);
}

async function findIdentityChoicesStep(input: Parameters<typeof findIdentityChoices>[0]) {
  "use step";
  return findIdentityChoices(input);
}

async function decideIdentityStep(input: Parameters<typeof decideIdentity>[0]) {
  "use step";
  return decideIdentity(input);
}

async function prepareIdentitiesStep(input: Parameters<typeof prepareLibraryIdentities>[0]) {
  "use step";
  return prepareLibraryIdentities(input);
}

export async function resolveIdentities(input: Parameters<typeof prepareLibraryIdentities>[0]) {
  if (input.requests.length === 0) {
    return [];
  }

  const prepared = await prepareIdentitiesStep(input);

  return resolvePreparedIdentities(prepared, {
    decide: decideIdentityStep,
    find: findIdentityChoicesStep,
    write: writeTermBatchStep,
  });
}

export async function resolveIdentity({
  request,
  ...input
}: Parameters<typeof resolveLibraryIdentity>[0]) {
  const [resolution] = await resolveIdentities({
    ...input,
    requests: [request],
    searchTerms: input.searchTerms && [input.searchTerms],
  });

  if (!resolution) {
    throw new Error("Missing Library decision.");
  }

  return resolution;
}
