import { z } from "zod";
import { type PlanContent, classPlanSchema } from "../library/plan-content";
import { findEarlier } from "./compare-plans";

/** How far "Undo" goes back. */
const MOST_BACK = 5;

const MOST_LINKS = 20;
const MOST_TITLE = 120;
const MOST_ADDRESS = 2000;

/** Something of the teacher's own to open beside a step, such as a video. The board never shows one. */
export const planLinksSchema = z
  .array(
    z
      .object({
        /** Its place among the steps, from 0. */
        step: z.int().min(0),
        title: z.string().trim().min(1).max(MOST_TITLE),
        url: z.url({ hostname: z.regexes.domain, protocol: /^https?$/u }).max(MOST_ADDRESS),
      })
      .meta({ id: "OwnPlanLink" }),
  )
  .max(MOST_LINKS);
export type PlanLink = z.infer<typeof planLinksSchema>[number];

/** What a teacher may change of a class. Its questions stay the checked ones: a class has them or it doesn't. */
export const ownClassSchema = z
  .object({
    hasCheck: z.boolean(),
    hasWorksheet: z.boolean(),
    links: planLinksSchema.default([]),
    minutes: z.int().positive(),
    plan: classPlanSchema,
  })
  .meta({ id: "OwnClass" });
export type OwnClass = z.infer<typeof ownClassSchema>;

const placeSchema = z.object({
  /** Everybody whose changes are in it, by their id at this school. */
  byIds: z.array(z.string()).default([]),
  /** Null while it's the shared one, word for word. */
  content: ownClassSchema.nullable(),
  /** The shared version it's about, and what the teacher asked for to get here. */
  planId: z.string().nullable(),
  said: z.string().nullable(),
});

/** `ClassSession.ownPlan`: the school's own copy. The shared plan never changes for anyone else. */
const ownPlanSchema = z.object({
  byIds: placeSchema.shape.byIds,
  content: ownClassSchema.nullable(),
  /** Goes up with each change, so one made from an older page is asked about instead of lost. */
  revision: z.int().min(0),
  said: z.string().nullable(),
  /** The latest last. */
  was: z.array(placeSchema),
  /**
   * What the teacher wrote themselves for one topic, where there's no plan of ours. It stays with its topic: taken off
   * and put back, the class has it again, and another topic never shows it.
   */
  words: z.object({ itemId: z.string(), text: z.string() }).nullable().default(null),
});
export type OwnPlan = z.infer<typeof ownPlanSchema>;

/** What a teacher wrote for what a class has now. Another topic's words aren't its own. */
export function getOwnWords({ words }: OwnPlan, itemIds: readonly string[]): string {
  return words && itemIds.includes(words.itemId) ? words.text : "";
}

const NOTHING: OwnPlan = {
  byIds: [],
  content: null,
  revision: 0,
  said: null,
  was: [],
  words: null,
};

export function readOwnPlan(stored: unknown): OwnPlan {
  return stored === null ? NOTHING : ownPlanSchema.parse(stored);
}

/** The next copy, which remembers the one before it. */
export function stepOwnPlan({
  byId,
  content,
  own,
  planId,
  said,
}: {
  /** Who changed it. Null for a mistake of ours put right, which leaves it theirs. */
  byId: string | null;
  content: OwnClass | null;
  own: OwnPlan;
  /** The version it was about until now. */
  planId: string | null;
  said: string | null;
}): OwnPlan {
  const { byIds, content: before, said: saidBefore } = own;

  return {
    byIds: content ? [...new Set([...byIds, ...(byId ? [byId] : [])])] : [],
    content,
    revision: own.revision + 1,
    said,
    was: [...own.was, { byIds, content: before, planId, said: saidBefore }].slice(-MOST_BACK),
    words: own.words,
  };
}

/** The same copy with its count one further, so a change asked about it before is never saved over what's next. */
export function moveOn(own: OwnPlan): OwnPlan {
  return { ...own, revision: own.revision + 1 };
}

/** What's left of a copy when another plan takes its place. */
export function clearOwnPlan({ revision, words }: OwnPlan): OwnPlan {
  return { ...NOTHING, revision, words };
}

/** Back to the one before, and the version that was about. Null when there's nothing to go back to. */
export function stepBack(own: OwnPlan): { own: OwnPlan; planId: string | null } | null {
  const last = own.was.at(-1);

  return last
    ? {
        own: {
          byIds: last.byIds,
          content: last.content,
          revision: own.revision + 1,
          said: last.said,
          was: own.was.slice(0, -1),
          words: own.words,
        },
        planId: last.planId,
      }
    : null;
}

export function toOwnClass({ minutes, plan }: Pick<PlanContent, "minutes" | "plan">): OwnClass {
  return { hasCheck: true, hasWorksheet: true, links: [], minutes, plan };
}

export type ClassContent = PlanContent & Pick<OwnClass, "hasCheck" | "hasWorksheet" | "links">;

/** The class as this school gives it: the shared version, with what its teacher changed. */
export function toClassContent({
  content,
  own,
}: {
  content: PlanContent;
  own: OwnClass | null;
}): ClassContent {
  return { ...content, ...(own ?? toOwnClass(content)) };
}

type Steps = OwnClass["plan"]["steps"];

/** A teacher's links after the class changed: each goes with its step, or with whatever is in its place now. */
export function moveLinks({
  before,
  links,
  now,
}: {
  before: Steps;
  links: readonly PlanLink[];
  now: Steps;
}): PlanLink[] {
  const earlier = now.map((step) => findEarlier({ before, now, step }));

  return links.map((link) => {
    const old = before[link.step];
    const place = old ? earlier.indexOf(old) : -1;
    return { ...link, step: place === -1 ? Math.min(link.step, now.length - 1) : place };
  });
}
