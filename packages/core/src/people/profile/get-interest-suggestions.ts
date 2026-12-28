import "server-only";
import { type MemoryFact, db, desc, jsonAt } from "@zoonk/db";
import { InterestVerb } from "@zoonk/db/enums";
import { normalizeString } from "@zoonk/utils/string";
import { cacheTag } from "next/cache";
import { z } from "zod";
import { getLearningProfileCacheTag, getMemoryCacheTag, getPersonCacheTag } from "../../cache/tags";
import { readLearningProfile } from "../../learner/facts/learning-profile";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { currentFactsWhere } from "../../memory/_utils/memory-fact-view";
import { splitProfileFavorites } from "../../profile/questions/profile-favorites";
import { PROFILE_CONTENT } from "../../profile/questions/profile-options";
import { getSession } from "../../users/get-session";
import { type InterestSuggestions } from "./contract";
import { type OwnPageRefusal } from "./get-own-page";
import { PAGE_TEXT_LIMITS } from "./page-limits";

const VERBS: Readonly<Record<string, InterestVerb>> = {
  activities: InterestVerb.do,
  listen: InterestVerb.listen,
  play: InterestVerb.play,
  read: InterestVerb.read,
  tools: InterestVerb.use,
  watch: InterestVerb.watch,
};

const sourceSchema = z.object({ id: z.string(), kind: z.literal("profile") });

const answerSchema = z.object({
  favorites: z.union([z.string(), z.array(z.string())]).default([]),
  picks: z.array(z.string()).default([]),
});

type Suggestion = { title: string; verb: InterestVerb };

function toNames(favorites: string[] | string): string[] {
  return typeof favorites === "string" ? splitProfileFavorites(favorites) : favorites;
}

/** The names someone gave, and the tools they picked by name. The rest of a list is ours, not theirs. */
function toSuggestions({ profileAnswer, sourceRef }: MemoryFact): Suggestion[] {
  const source = sourceSchema.safeParse(sourceRef).data;
  const answer = answerSchema.safeParse(profileAnswer).data;
  const verb = source && VERBS[source.id];

  if (!verb || !answer) {
    return [];
  }

  const tools = PROFILE_CONTENT.en.options.tools;
  const picked = verb === InterestVerb.use ? answer.picks.map((id) => tools[id]?.label ?? id) : [];

  return [...toNames(answer.favorites), ...picked]
    .filter((title) => title.length <= PAGE_TEXT_LIMITS.interest)
    .map((title) => ({ title, verb }));
}

function getKey({ title, verb }: Suggestion): string {
  return `${verb}:${normalizeString(title)}`;
}

/**
 * What someone told Zoonk that could go on their page, read for them alone and stored nowhere. A
 * fact still being checked for something sensitive waits, and with memory off there's nothing.
 */
export async function getInterestSuggestions(): Promise<
  OwnPageRefusal | { status: "ready"; suggestions: InterestSuggestions["suggestions"] }
> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (session.user.isAnonymous) {
    return { status: "accountNeeded" };
  }

  const userId = session.user.id;

  cacheTag(
    getLearningProfileCacheTag(userId),
    getMemoryCacheTag(userId),
    getPersonCacheTag(userId),
  );

  const [profile, now] = await Promise.all([readLearningProfile(userId), getRequestInstant()]);

  if (profile?.memoryEnabled === false) {
    return { status: "ready", suggestions: [] };
  }

  const [facts, interests] = await Promise.all([
    db.query.memoryFacts.findMany({
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: {
        AND: [
          currentFactsWhere({ now, userId }),
          { RAW: (row) => jsonAt(row.sourceRef, ["kind"]).eq("profile") },
        ],
        origin: "said",
        sensitive: false,
      },
    }),
    db.query.interests.findMany({ columns: { title: true, verb: true }, where: { userId } }),
  ]);

  const onPage = new Set(interests.map((interest) => getKey(interest)));
  const told = facts.flatMap((fact) => toSuggestions(fact));
  const unique = new Map(told.toReversed().map((suggestion) => [getKey(suggestion), suggestion]));

  return {
    status: "ready",
    suggestions: [...unique]
      .toReversed()
      .map(([key, suggestion]) => ({ ...suggestion, isOnPage: onPage.has(key) })),
  };
}
