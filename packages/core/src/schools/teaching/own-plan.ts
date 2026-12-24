import { z } from "zod";
import { type PlanContent, classPlanSchema, planContentSchema } from "../library/plan-content";

/** How far "Undo" goes back. */
const MOST_BACK = 5;

/** What a teacher may change of a class. Its questions stay the checked ones: a class has them or it doesn't. */
export const ownClassSchema = z
  .object({
    hasCheck: z.boolean(),
    hasWorksheet: z.boolean(),
    minutes: z.int().positive(),
    plan: classPlanSchema,
  })
  .meta({ id: "OwnClass" });
export type OwnClass = z.infer<typeof ownClassSchema>;

const placeSchema = z.object({
  /** Null while it's the shared one, word for word. */
  content: ownClassSchema.nullable(),
  /** The shared version it's about, and what the teacher asked for to get here. */
  planId: z.string().nullable(),
  said: z.string().nullable(),
});

/** `ClassSession.ownPlan`: the school's own copy. The shared plan never changes for anyone else. */
const ownPlanSchema = z.object({
  content: ownClassSchema.nullable(),
  /** Goes up with each change, so one made from an older page is asked about instead of lost. */
  revision: z.int().min(0),
  said: z.string().nullable(),
  /** The latest last. */
  was: z.array(placeSchema),
});
export type OwnPlan = z.infer<typeof ownPlanSchema>;

const NOTHING: OwnPlan = { content: null, revision: 0, said: null, was: [] };

export function readOwnPlan(stored: unknown): OwnPlan {
  return stored === null ? NOTHING : ownPlanSchema.parse(stored);
}

/** The next copy, which remembers the one before it. */
export function stepOwnPlan({
  content,
  own,
  planId,
  said,
}: {
  content: OwnClass | null;
  own: OwnPlan;
  /** The version it was about until now. */
  planId: string | null;
  said: string | null;
}): OwnPlan {
  return {
    content,
    revision: own.revision + 1,
    said,
    was: [...own.was, { content: own.content, planId, said: own.said }].slice(-MOST_BACK),
  };
}

/** The same copy with its count one further, so a change asked about it before is never saved over what's next. */
export function moveOn(own: OwnPlan): OwnPlan {
  return { ...own, revision: own.revision + 1 };
}

/** What's left of a copy when another plan takes its place. */
export function clearOwnPlan({ revision }: OwnPlan): OwnPlan {
  return { ...NOTHING, revision };
}

/** Back to the one before, and the version that was about. Null when there's nothing to go back to. */
export function stepBack(own: OwnPlan): { own: OwnPlan; planId: string | null } | null {
  const last = own.was.at(-1);

  return last
    ? {
        own: {
          content: last.content,
          revision: own.revision + 1,
          said: last.said,
          was: own.was.slice(0, -1),
        },
        planId: last.planId,
      }
    : null;
}

export function toOwnClass({ minutes, plan }: Pick<PlanContent, "minutes" | "plan">): OwnClass {
  return { hasCheck: true, hasWorksheet: true, minutes, plan };
}

export const classContentSchema = planContentSchema
  .extend({ hasCheck: z.boolean(), hasWorksheet: z.boolean() })
  .meta({ id: "ClassContent" });

/** The class as this school gives it: the shared version, with what its teacher changed. */
export function toClassContent({
  content,
  own,
}: {
  content: PlanContent;
  own: OwnClass | null;
}): z.output<typeof classContentSchema> {
  return { ...content, ...(own ?? toOwnClass(content)) };
}
