import { type BandPlan, listLawSkills } from "@zoonk/core/library/curriculum/band-outline";
import { lookUpSource } from "../research/look-up-source";
import { toNamedSources } from "../research/named-sources";
import { type CourseOutlineContext } from "./course-outline-run";
import { nameSkillLawsStep } from "./steps/outline-laws-step";

/**
 * The stored texts of the laws an exam's skills name, which their lessons read later anyway. A law
 * that can't be named, found or read leaves the outline to go on without it.
 */
export async function readOutlineLaws({
  context,
  plan,
}: {
  context: CourseOutlineContext;
  plan: BandPlan;
}): Promise<string[]> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A skill whose laws can't be named is outlined without their text.
  const named = await Promise.allSettled(
    listLawSkills({ plan, scope: context.scope }).map((skill) =>
      nameSkillLawsStep({ ...context, plan, skill }),
    ),
  );

  const laws = named.flatMap((result) => (result.status === "fulfilled" ? result.value : []));

  // oxlint-disable-next-line zoonk/no-silent-catch -- A law whose text can't be found or read leaves the outline to go on without it.
  const looked = await Promise.allSettled(
    toNamedSources({ guidelines: [], laws }).map(({ lookup }) =>
      lookUpSource({ isPrivate: context.scope.ownerId !== null, source: lookup }),
    ),
  );

  const found = looked.flatMap((result) =>
    result.status === "fulfilled" && result.value ? [result.value] : [],
  );

  return [...new Set(found)];
}
