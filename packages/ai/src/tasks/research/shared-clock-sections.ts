import { normalizeString } from "@zoonk/utils/string";
import { type BlueprintExtraction } from "./extract-exam-blueprint";

type Section = NonNullable<BlueprintExtraction["mock"]>["sections"][number];

function findSplitSitting(extraction: BlueprintExtraction): [Section, Section] | null {
  const sections = extraction.mock?.sections ?? [];
  const limit = extraction.mock?.timeLimitMinutes ?? null;
  const [first, second] = sections;

  if (sections.length !== 2 || !first || !second || limit === null) {
    return null;
  }

  const objective = [first, second].find((section) => section.kind === "objective");
  const written = [first, second].find((section) => section.kind === "written");

  const isSplit =
    objective !== undefined &&
    written !== undefined &&
    objective.day === written.day &&
    objective.minutes === limit &&
    written.minutes === limit &&
    normalizeString(objective.name) !== normalizeString(written.name);

  return isSplit ? [objective, written] : null;
}

/**
 * Two parts that each take the whole exam's time share its clock, so they're one sitting, named
 * as the reading names a sitting the documents give no name: both parts' names together.
 */
export function withSharedClockSitting(extraction: BlueprintExtraction): BlueprintExtraction {
  const split = findSplitSitting(extraction);

  if (!split || !extraction.mock) {
    return extraction;
  }

  const names = new Set(split.map((section) => section.name));
  const sitting = extraction.mock.sections.map((section) => section.name).join(" + ");
  const rename = (name: string) => (names.has(name) ? sitting : name);

  return {
    ...extraction,
    formats: extraction.formats.map((format) =>
      format.sections ? { ...format, sections: [...new Set(format.sections.map(rename))] } : format,
    ),
    mock: {
      ...extraction.mock,
      sections: extraction.mock.sections.map((section) => ({ ...section, name: sitting })),
    },
  };
}
