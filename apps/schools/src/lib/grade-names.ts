import { findPlace } from "@zoonk/core/schools/places/find-place";
import { readName } from "@zoonk/core/schools/places/read-name";

/** What a place calls each of its grades, by key. */
export function getGradeNames({
  language,
  place,
}: {
  language: string;
  place: string;
}): Record<string, string> {
  const { languages, stages } = findPlace({ code: place });

  return Object.fromEntries(
    stages
      .flatMap(({ grades }) => grades)
      .map(({ key, name }) => [key, readName({ language, languages, name })]),
  );
}
