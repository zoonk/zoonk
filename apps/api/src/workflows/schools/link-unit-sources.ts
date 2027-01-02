import {
  type PlannedUnit,
  type SchoolUnitInput,
  type UnitLesson,
} from "@zoonk/core/library/official-units/school-unit-contract";
import { lookUpNamedSources, toNamedSources } from "../research/named-sources";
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
  const reader = {
    chapter: input.subject,
    description: unit.items.flatMap(({ skills }) => skills).join("\n"),
    isPrivate: false,
    skills: lessons.map(({ title }) => title),
  };

  const found = await Promise.all(
    unit.sources.map(async ({ name, officialDomains, publisher, queries, terms }) => {
      const named = toNamedSources({
        guidelines: [
          {
            language: input.language,
            name,
            officialDomains,
            passageTerms: terms,
            publisher,
            queries,
            searchTerms: terms,
          },
        ],
        laws: [],
      });

      const read = await lookUpNamedSources({ analytics: input.analytics, named, reader });
      return read.found[0] ?? null;
    }),
  );

  if (found.some((source) => source !== null)) {
    await linkUnitSourcesStep({ found, input, lessons, unit });
  }
}
