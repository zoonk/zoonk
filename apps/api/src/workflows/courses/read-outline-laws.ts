import { type BandPlan, listLawSkills } from "@zoonk/core/library/curriculum/band-outline";
import { getSourceLookupToken } from "@zoonk/core/library/sources/source-lookup-identity";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { sleep } from "workflow";
import { lookUpSource } from "../research/look-up-source";
import { toNamedSources } from "../research/named-sources";
import { type CourseOutlineContext } from "./course-outline-run";
import { nameSkillLawsStep } from "./steps/outline-laws-step";

/** Finding and storing a law took 45 seconds; the chapters written without one stay for everyone. */
const LEARNERS_LOOKUP_WAIT = "60s";

type SkillLaws = { laws: Awaited<ReturnType<typeof nameSkillLawsStep>>; skillId: string };

/** Never rejects: a skill whose laws can't be named is outlined without their text. */
export async function nameOutlineLaws({
  context,
  plan,
}: {
  context: CourseOutlineContext;
  plan: BandPlan;
}): Promise<SkillLaws[]> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A skill whose laws can't be named is outlined without their text.
  const named = await Promise.allSettled(
    listLawSkills({ plan, scope: context.scope }).map(async (skill) => ({
      laws: await nameSkillLawsStep({ ...context, plan, skill }),
      skillId: skill.id,
    })),
  );

  return named.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
}

/**
 * The stored texts of the laws the plan's skills name, which their lessons read later anyway. A law
 * that can't be found or read in time leaves the outline to go on without it, and its lookup ends
 * on its own.
 */
export async function lookUpOutlineLaws({
  context,
  named,
  plan,
}: {
  context: CourseOutlineContext;
  named: readonly SkillLaws[];
  plan: BandPlan;
}): Promise<string[]> {
  const skillIds = new Set(listLawSkills({ plan, scope: context.scope }).map(({ id }) => id));
  const laws = named.flatMap((entry) => (skillIds.has(entry.skillId) ? entry.laws : []));

  const sources = uniqueBy(
    toNamedSources({ guidelines: [], laws }).map(({ lookup }) => lookup),
    (lookup) => getSourceLookupToken(lookup),
  );

  if (sources.length === 0) {
    return [];
  }

  const deadline =
    context.waitedSkillId && !context.background
      ? [sleep(LEARNERS_LOOKUP_WAIT).then(() => null)]
      : [];

  // oxlint-disable-next-line zoonk/no-silent-catch -- A law whose text can't be found or read leaves the outline to go on without it.
  const looked = await Promise.allSettled(
    sources.map((source) =>
      Promise.race([
        lookUpSource({ isPrivate: context.scope.ownerId !== null, source }),
        ...deadline,
      ]),
    ),
  );

  const found = looked.flatMap((result) =>
    result.status === "fulfilled" && result.value ? [result.value] : [],
  );

  return [...new Set(found)];
}
