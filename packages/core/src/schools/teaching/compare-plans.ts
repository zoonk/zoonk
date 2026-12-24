import { type SchoolClass } from "@zoonk/ai/tasks/schools/school-class-schema";
import { type OwnClass } from "./own-plan";

type Step = SchoolClass["steps"][number];

export type StepChange = {
  /** What it said before, when its words changed. */
  isNew: boolean;
  /** Its minutes before, when they changed. */
  minutes: number | null;
  /** Whether what's done, said or written on the board changed. */
  words: boolean;
};

export type PlanChanges = {
  activity: boolean;
  /** Things to bring that weren't there. */
  bring: string[];
  /** Steps that left the class. */
  gone: { minutes: number; title: string }[];
  /** One for each step of the class as it is now. */
  steps: (StepChange | null)[];
};

function isSame(first: unknown, second: unknown): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

/** The step it was: by its title, or by being the only one of its kind on both sides. */
function findEarlier({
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
    bring: after.plan.bring.filter((thing) => !before.plan.bring.includes(thing)),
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
