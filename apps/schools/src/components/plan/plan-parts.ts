import { type PlanPage } from "@zoonk/core/schools/teaching/get-plan";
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
  page: PlanPage;
  schoolClass: PlanClass;
  seen: SeenPlan | null;
};

const MINUTES_IN_AN_HOUR = 60;

function toMinutes(time: string): number {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * MINUTES_IN_AN_HOUR + minutes;
}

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
