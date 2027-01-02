import { toMinutes } from "@zoonk/core/schools/day/clock-time";
import { type PlanPage } from "@zoonk/core/schools/teaching/get-plan";
import { type NextClass } from "@zoonk/core/schools/teaching/next-class";
import { type PlanClass, type SeenPlan } from "@zoonk/core/schools/teaching/see-plan";
import { type PictureKind } from "../look/kind-stickers";

export type PlanTime = PlanClass["times"][number];

export type PlanView = {
  back: { href: string; label: string };
  /** Another class of theirs that could have it next. */
  next: NextClass | null;
  page: PlanPage;
  seen: SeenPlan;
};

export type PlanContent = NonNullable<PlanPage["content"]>;
export type PlanStep = PlanContent["plan"]["steps"][number];

/** What each kind of step looks like, on the plan and in front of the class. */
export const STEP_PICTURES = {
  activity: "activity",
  check: "askClass",
  discuss: "wall",
  practice: "worksheet",
  start: "talk",
} as const satisfies Readonly<Record<PlanStep["kind"], PictureKind>>;

/** How long the class lasts then. Null for one nobody gave a time. */
export function getLength(at: { ends: string | null; starts: string | null }): number | null {
  return at.starts && at.ends ? toMinutes(at.ends) - toMinutes(at.starts) : null;
}

/** Whether somebody else reads it before class, and it still waits for their answer. */
export function isToRead({ may, review }: SeenPlan): boolean {
  return may.read && review !== null && review.state !== "approved";
}

/** Whether a teacher has something new for whoever reads the plans. */
export function isToSend(seen: SeenPlan): boolean {
  return (
    seen.planId !== null &&
    seen.class.readsPlans &&
    seen.may.change &&
    !seen.may.read &&
    (seen.review === null || (seen.review.state === "asked" && seen.review.changedSince))
  );
}

/** Somebody asked for a change that isn't made yet. */
export function isSentBack({ may, review }: SeenPlan): boolean {
  return may.change && !may.read && review?.state === "asked" && !review.changedSince;
}

/** Its day hasn't come and nothing is asked of its teacher first, so what there is to do is prepare it. */
export function isToPrepare({ page, seen }: PlanView): boolean {
  return (
    seen.day > seen.class.today &&
    seen.may.change &&
    !seen.may.read &&
    page.content !== null &&
    !isSentBack(seen) &&
    !(seen.review && isToSend(seen)) &&
    seen.state !== "taught"
  );
}

/** What this room has that changes how a step goes. */
export function findRoomChange({
  index,
  plan,
  room,
}: {
  index: number;
  plan: PlanContent["plan"];
  room: readonly string[];
}): string | null {
  const own = [
    ...(room.includes("tablets") ? plan.rooms.tablets : []),
    ...(room.includes("projector") ? plan.rooms.projector : []),
  ];

  return (
    own
      .filter(({ step }) => step === index + 1)
      .map(({ change }) => change)
      .join(" ") || null
  );
}
