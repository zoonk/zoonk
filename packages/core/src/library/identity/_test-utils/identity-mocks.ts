import { randomUUID } from "node:crypto";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { type LibraryIdentitySubject } from "@zoonk/ai/tasks/identity/library-identity-subject";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { vi } from "vitest";

const MATCH_PROBABILITY = 0.9;
const MISS_PROBABILITY = 0.1;

export function mockSearchTerms(terms: string[]) {
  return mockSearchTermsFor(() => terms);
}

export function mockSearchTermsFor(write: (subject: LibraryIdentitySubject) => string[]) {
  return vi.mocked(generateSearchTerms).mockImplementation(({ subjects }) =>
    Promise.resolve(
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Identity search only reads the terms, not the task's prompts or provenance.
      { data: { subjects: subjects.map((subject) => ({ terms: write(subject) })) } } as Awaited<
        ReturnType<typeof generateSearchTerms>
      >,
    ),
  );
}

/** Two saves race only when neither can find what the other saved, so both wait here for each other. */
export function holdUntilBothSearch() {
  const bothSearching = Promise.withResolvers<null>();
  const writeTerms = vi.mocked(generateSearchTerms).getMockImplementation();

  if (!writeTerms) {
    throw new Error("Mock the search terms before holding them.");
  }

  vi.mocked(generateSearchTerms).mockImplementation(async (input) => {
    if (vi.mocked(generateSearchTerms).mock.calls.length === 2) {
      bothSearching.resolve(null);
    }

    await bothSearching.promise;
    return writeTerms(input);
  });
}

export function mockDecision(matchId: string | null) {
  return vi
    .mocked(decideLibraryIdentity)
    .mockImplementation(({ candidates }) =>
      Promise.resolve({
        match:
          matchId && candidates.some((candidate) => candidate.id === matchId)
            ? { id: matchId, model: "test/jev", probability: MATCH_PROBABILITY }
            : null,
        verdicts: candidates.map((candidate) => ({
          id: candidate.id,
          model: "test/jev",
          probability: candidate.id === matchId ? MATCH_PROBABILITY : MISS_PROBABILITY,
        })),
      }),
    );
}

export function uniqueWord(): string {
  return `zq${randomUUID().replaceAll("-", "").slice(0, 10)}`;
}

export function getCandidateIds(spy: ReturnType<typeof mockDecision>): string[] {
  return spy.mock.calls[0]?.[0].candidates.map((candidate) => candidate.id) ?? [];
}
