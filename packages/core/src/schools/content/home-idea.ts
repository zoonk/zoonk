import "server-only";
import { type AtHome, atHomeSchema } from "@zoonk/ai/tasks/schools/school-class-schema";
import { type ContentStage } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { readSharedLibrary } from "../access/shared-library";
import { READY_PLAN, planContentSchema } from "../library/plan-content";

/** `TeachingPlan.atHomeIn`: the plan's own words in each language a family reads. */
const translatedSchema = z.record(z.string(), atHomeSchema);

export const homeIdeaSchema = atHomeSchema.extend({ language: z.string() });
export type HomeIdea = z.output<typeof homeIdeaSchema>;

type Found = {
  id: string;
  idea: AtHome;
  itemIds: string[];
  language: string;
  said: Record<string, AtHome>;
};

/** What there is to do at home about each of these items, the newest version of each. */
async function readHomeIdeas({
  itemIds,
  stage,
}: {
  itemIds: readonly string[];
  stage: ContentStage | null;
}): Promise<Found[]> {
  const plans = await readSharedLibrary((db) =>
    db.teachingPlan.findMany({
      orderBy: { version: "desc" },
      select: { atHomeIn: true, content: true, id: true, itemIds: true, language: true },
      where: { ...READY_PLAN, itemIds: { hasSome: [...itemIds] }, schoolId: SHARED_LIBRARY, stage },
    }),
  );

  const newest = new Map(
    plans.toReversed().map((plan) => [`${plan.itemIds.join(" ")}:${plan.language}`, plan]),
  );

  return [...newest.values()].flatMap(({ atHomeIn, content, ...plan }) => {
    const idea = planContentSchema.parse(content).atHome;
    return idea ? [{ ...plan, idea, said: translatedSchema.parse(atHomeIn) }] : [];
  });
}

/**
 * One thing a parent and their child can do about the first of these skills that has one, in the language
 * they read when somebody put it there. The same for every family, so nothing here is about a child.
 */
export async function getHomeIdea({
  language,
  skillIds,
  stage,
  taughtIn,
}: {
  language: string;
  /** The one that matters most first. */
  skillIds: string[];
  stage: ContentStage | null;
  /** The language the school teaches in, whose words come when there are none in theirs. */
  taughtIn: string;
}): Promise<HomeIdea | null> {
  "use cache";
  cacheLife("catalog");
  cacheTag(SCHOOL_LIBRARY_CACHE_TAG);

  if (skillIds.length === 0) {
    return null;
  }

  const links = await readSharedLibrary((db) =>
    db.curriculumItemSkill.findMany({
      select: { itemId: true, skillId: true },
      where: { skillId: { in: skillIds } },
    }),
  );

  const ideas = await readHomeIdeas({ itemIds: links.map(({ itemId }) => itemId), stage });

  const fits = skillIds
    .flatMap((skillId) => links.filter((link) => link.skillId === skillId))
    .flatMap(({ itemId }) => ideas.filter((idea) => idea.itemIds.includes(itemId)));

  const found = fits.find((idea) => idea.language === taughtIn) ?? fits[0];

  if (!found) {
    return null;
  }

  const theirs = found.said[language];
  return theirs ? { ...theirs, language } : { ...found.idea, language: found.language };
}

export type HomeTranslation = { from: string; idea: AtHome; planId: string; to: string };

/** The languages these ideas aren't in yet, of the ones the families of a class read. */
export async function listHomeTranslations({
  itemIds,
  languages,
  stage,
}: {
  itemIds: readonly string[];
  languages: readonly string[];
  stage: ContentStage | null;
}): Promise<HomeTranslation[]> {
  if (itemIds.length === 0 || languages.length === 0) {
    return [];
  }

  const ideas = await readHomeIdeas({ itemIds, stage });

  return ideas.flatMap(({ id, idea, language, said }) =>
    languages
      .filter((to) => to !== language && !said[to])
      .map((to) => ({ from: language, idea, planId: id, to })),
  );
}
