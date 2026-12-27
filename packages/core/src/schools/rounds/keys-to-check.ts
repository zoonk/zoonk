import { z } from "zod";
import { localizedSchema } from "../places/place-schema";
import { type RoundCopies } from "./list-copies";
import { isUnread } from "./round-rules";
import { type SeenRound } from "./see-round";

/** A test with a question whose key a teacher says is wrong. */
export const keyToCheckSchema = z
  .object({
    gradeName: localizedSchema,
    languages: z.array(z.string()),
    roundId: z.string(),
    roundTestId: z.string(),
    subjectName: localizedSchema,
  })
  .meta({ id: "KeyToCheck" });

export type KeyToCheck = z.output<typeof keyToCheckSchema>;

/** The keys teachers say are wrong and their office has yet to look at. */
export function listSaidWrong({
  copies,
  tests,
}: {
  copies: RoundCopies;
  tests: SeenRound["tests"];
}): { questionId: string; roundTestId: string }[] {
  const keptOf = new Map(tests.map(({ id, kept }) => [id, kept]));

  return copies.flatMap(({ roundTestId, saysWrong }) =>
    saysWrong
      .filter((said) => isUnread(said, keptOf.get(roundTestId) ?? []))
      .map(({ questionId }) => ({ questionId, roundTestId })),
  );
}

/** The grades and subjects of a test with a key to look at, by the names its place gives them. */
export function listKeysToCheck({
  round: { grades, id: roundId, languages, subjects, tests },
  wrongTestIds,
}: {
  round: Pick<SeenRound, "grades" | "id" | "languages" | "subjects" | "tests">;
  wrongTestIds: ReadonlySet<string>;
}): KeyToCheck[] {
  return tests
    .filter(({ id }) => wrongTestIds.has(id))
    .map(({ gradeKey, id, subjectKey }) => ({
      gradeName: grades.find(({ key }) => key === gradeKey)?.name ?? { en: gradeKey },
      languages,
      roundId,
      roundTestId: id,
      subjectName: subjects.find(({ key }) => key === subjectKey)?.name ?? { en: subjectKey },
    }));
}
