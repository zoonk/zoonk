import {
  type PlannedUnit,
  type SchoolUnitInput,
  type UnitLesson,
} from "@zoonk/core/library/official-units/school-unit-contract";
import { fromGuideline, lookUpNamedSources } from "../research/named-sources";
import { linkUnitSourcesStep } from "./steps/school-unit-steps";

/** Official documents are read before anything is written; one that can't be read is left out. */
export async function linkUnitSources({
  input,
  lessons,
  unit,
}: {
  input: SchoolUnitInput;
  lessons: UnitLesson[];
  unit: PlannedUnit;
}): Promise<void> {
  const found = await Promise.all(
    unit.sources.map(async ({ name, officialDomains, publisher, queries, terms }) => {
      const [source] = await lookUpNamedSources({
        isPrivate: false,
        named: [
          fromGuideline({
            language: input.language,
            name,
            officialDomains,
            passageTerms: terms,
            publisher,
            queries,
            searchTerms: terms,
          }),
        ],
      });

      return source ?? null;
    }),
  );

  if (found.some((source) => source !== null)) {
    await linkUnitSourcesStep({ found, input, lessons, unit });
  }
}
