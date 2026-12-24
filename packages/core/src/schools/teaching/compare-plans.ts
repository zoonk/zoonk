import { type SchoolClass } from "@zoonk/ai/tasks/schools/school-class-schema";
import { z } from "zod";
import { classPlanSchema } from "../library/plan-content";
import { type OwnClass } from "./own-plan";

type Step = SchoolClass["steps"][number];

const stepChangeSchema = z.object({
  isNew: z.boolean(),
  /** Its minutes before, when they changed. */
  minutes: z.number().nullable(),
  /** Whether what's done, said or written on the board changed. */
  words: z.boolean(),
});

export const planChangesSchema = z
  .object({
    activity: z.boolean(),
    /** Things to bring that weren't there. */
    bring: classPlanSchema.shape.bring,
    /** Steps that left the class. */
    gone: z.array(z.object({ minutes: z.number(), title: z.string() })),
    /** One for each step of the class as it is now. */
    steps: z.array(stepChangeSchema.nullable()),
  })
  .meta({ id: "PlanChanges" });
export type PlanChanges = z.output<typeof planChangesSchema>;

function isSame(first: unknown, second: unknown): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

/** The step it was: by its title, or by being the only one of its kind on both sides. */
export function findEarlier({
  before,
  now,
  step,
}: {
  before: readonly Step[];
  now: readonly Step[];
  step: Step;
}): Step | undefined {
  const named = before.find(({ title }) => title === step.title);
  const alike = before.filter(({ kind }) => kind === step.kind);
  const isOnly = now.filter(({ kind }) => kind === step.kind).length === 1;
  return named ?? (alike.length === 1 && isOnly ? alike[0] : undefined);
}

/** What moved between two copies of one class, worked out from both: what a model says it changed is never shown. */
export function comparePlans({
  after,
  before,
}: {
  after: Pick<OwnClass, "plan">;
  before: Pick<OwnClass, "plan">;
}): PlanChanges {
  const earlier = before.plan.steps;
  const now = after.plan.steps;
  const matched = now.map((step) => findEarlier({ before: earlier, now, step }));

  return {
    activity: !isSame(after.plan.activity, before.plan.activity),
    bring: after.plan.bring.filter((thing) => !before.plan.bring.some((old) => isSame(old, thing))),
    gone: earlier
      .filter((step) => !matched.includes(step))
      .map(({ minutes, title }) => ({ minutes, title })),
    steps: now.map((step, index) => {
      const old = matched[index];

      if (!old) {
        return { isNew: true, minutes: null, words: false };
      }

      const { minutes: _before, ...oldWords } = old;
      const { minutes, ...words } = step;
      const changed = !isSame(oldWords, words);

      return changed || minutes !== old.minutes
        ? { isNew: false, minutes: minutes === old.minutes ? null : old.minutes, words: changed }
        : null;
    }),
  };
}
