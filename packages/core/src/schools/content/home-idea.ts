import "server-only";
import { type AtHome, atHomeSchema } from "@zoonk/ai/tasks/schools/school-class-schema";
import { type ContentStage, sameAs, sql } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { changeSharedLibrary, readSharedLibrary } from "../access/shared-library";
import { IS_READY, planContentSchema } from "../library/plan-content";

/**
 * `TeachingPlan.atHomeIn`: the plan's own words in each language a family reads. `askedAt` is somebody putting
 * them in it, and null is a try nobody would send home, which isn't made again.
 */
const translatedSchema = z.record(
  z.string(),
  z.union([atHomeSchema, z.object({ askedAt: z.string() })]).nullable(),
);

/** Longer than any call: whoever asked is gone, so another may. */
const ASKED_MS = MS_PER_DAY;

export const homeIdeaSchema = atHomeSchema.extend({ language: z.string() });
export type HomeIdea = z.output<typeof homeIdeaSchema>;

type Found = {
  id: string;
  idea: AtHome;
  itemIds: string[];
  language: string;
  said: z.output<typeof translatedSchema>;
};

/** What there is to do at home about each of these items, the newest version of each. */
async function readHomeIdeas({
  itemIds,
  stage,
}: {
  itemIds: readonly string[];
  stage: ContentStage | null;
}): Promise<Found[]> {
  if (itemIds.length === 0) {
    return [];
  }

  const plans = await readSharedLibrary((db) =>
    db.query.teachingPlans.findMany({
      columns: { atHomeIn: true, content: true, id: true, itemIds: true, language: true },
      orderBy: { version: "desc" },
      where: {
        ...IS_READY,
        itemIds: { arrayOverlaps: [...itemIds] },
        schoolId: SHARED_LIBRARY,
        stage: sameAs(stage),
      },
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
    db.query.curriculumItemSkills.findMany({
      columns: { itemId: true, skillId: true },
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

  return theirs && "do" in theirs
    ? { ...theirs, language }
    : { ...found.idea, language: found.language };
}

/** Nobody tried it yet, or whoever did never came back. The claim decides. */
function isWanted(said: Found["said"][string] | undefined): boolean {
  return said === undefined || (said !== null && "askedAt" in said);
}

export type HomeTranslation = { from: string; idea: AtHome; planId: string; to: string };

/**
 * Takes each for whoever translates it next, and leaves out what somebody else has: two classes of two schools
 * may owe one idea in one language at the same second.
 */
export async function claimHomeTranslations({
  now,
  wanted,
}: {
  now: Date;
  wanted: readonly HomeTranslation[];
}): Promise<HomeTranslation[]> {
  if (wanted.length === 0) {
    return [];
  }

  const rows = wanted.map(({ planId, to }) => ({ planId, to }));
  const askedAt = now.toISOString();
  const over = new Date(now.getTime() - ASKED_MS).toISOString();

  // One row at a time, since one plan may be wanted in several languages.
  const claimed = await changeSharedLibrary(async (db) => {
    const own: string[] = [];

    for (const { planId, to } of rows) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const { rows: taken } = await db.execute<{ id: string }>(sql`
        UPDATE teaching_plans
        SET at_home_in = at_home_in || jsonb_build_object(${to}::text, jsonb_build_object('askedAt', ${askedAt}::text))
        WHERE id = ${planId}::uuid AND school_id = ${SHARED_LIBRARY}::uuid
          AND (NOT at_home_in ? ${to}::text OR at_home_in -> ${to}::text ->> 'askedAt' < ${over}::text)
        RETURNING id`);

      if (taken.length > 0) {
        own.push(`${planId}:${to}`);
      }
    }

    return new Set(own);
  });

  return wanted.filter(({ planId, to }) => claimed.has(`${planId}:${to}`));
}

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
      .filter((to) => to !== language && isWanted(said[to]))
      .map((to) => ({ from: language, idea, planId: id, to })),
  );
}
