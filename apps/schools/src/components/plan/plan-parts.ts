import { toMinutes } from "@zoonk/core/schools/day/clock-time";
import { type PlanPage } from "@zoonk/core/schools/teaching/get-plan";
import { type NextClass } from "@zoonk/core/schools/teaching/next-class";
import { type PlanClass, type SeenPlan } from "@zoonk/core/schools/teaching/see-plan";

export type PlanTime = PlanClass["times"][number];

/** A class about to be planned, before anything is saved. */
type PlanDraft = {
  /** Null for the whole class. */
  gradeKey: string | null;
  /** The class did it before. */
  isAgain: boolean;
  itemId: string;
  /** Null when the class has no free time ahead. */
  time: PlanTime | null;
};

export type PlanView = {
  back: { href: string; label: string };
  draft: PlanDraft | null;
  /** Another class of theirs that could have it next. */
  next: NextClass | null;
  page: PlanPage;
  schoolClass: PlanClass;
  seen: SeenPlan | null;
};

/** How long the class lasts then. Null for one nobody gave a time. */
export function getLength(
  at: { ends: string | null; starts: string | null } | null,
): number | null {
  return at?.starts && at.ends ? toMinutes(at.ends) - toMinutes(at.starts) : null;
}

/** Whether a teacher has something new for whoever reads the plans. */
export function isToSend({ schoolClass, seen }: Pick<PlanView, "schoolClass" | "seen">): boolean {
  return (
    seen !== null &&
    seen.planId !== null &&
    schoolClass.readsPlans &&
    seen.may.change &&
    !seen.may.read &&
    (seen.review === null || (seen.review.state === "asked" && seen.review.changedSince))
  );
}

/** A class about to be planned whose lesson nobody has written: its one action has it written. */
export function isToCreate({ draft, page }: Pick<PlanView, "draft" | "page">): boolean {
  return draft !== null && !page.content && page.wait?.kind === "notWritten";
}
