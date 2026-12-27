import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { type ContractPlan } from "../../contracts/contract-terms";
import { type PlanNow } from "../../contracts/find-plans";
import { type SchoolAction, type SchoolArea } from "../access/areas";
import { type SchoolAudience } from "../access/grants";

/**
 * How long everything goes on after a plan ends, while a school and our team agree on the next one. A card pays by
 * the month and is asked for two weeks when it fails, so nothing goes on after it.
 */
const READ_ONLY_AFTER_DAYS = 30;
/** How long a school can still read and take its records after that. */
const DOWNLOAD_DAYS = 90;

export type SchoolPlanName = ContractPlan<"schools">;

export type SchoolPlan = {
  /** When it ends or ended. Null for one that renews by itself, or for none. */
  endsAt: Date | null;
  /** Paid by card or another way Stripe takes, so it renews by itself. */
  isCard: boolean;
  isTrial: boolean;
  /** What it has now. Null for a teacher alone, or a school that never had one. */
  name: SchoolPlanName | null;
  /** When the first plan agreed for later starts. */
  nextStartsAt: Date | null;
  /** The school or network that signed. */
  signedById: string | null;
  /**
   * `notice`: over, and everything still works. `readOnly`: nothing changes, and everything can be read and
   * taken, for as long as another plan is on its way. `closed`: past that too.
   */
  state: "active" | "closed" | "none" | "notice" | "readOnly";
  subscriptionId: string | null;
};

/** Everything until its last day, whatever was picked for after it. */
const TRIAL_HAS: SchoolPlanName = "schoolAndLessons";

const NO_PLAN: SchoolPlan = {
  endsAt: null,
  isCard: false,
  isTrial: false,
  name: null,
  nextStartsAt: null,
  signedById: null,
  state: "none",
  subscriptionId: null,
};

export function isSchoolPlanName(name: string): name is SchoolPlanName {
  return name === "school" || name === "schoolAndLessons";
}

/** Whole days by the school's own clock, which are the ones its page says. */
export function getLastDays({
  endsAt,
  isCard,
  timeZone,
}: Pick<SchoolPlan, "isCard"> & { endsAt: Date; timeZone: string }) {
  const endedOn = getIsoDay({ now: new Date(endsAt.getTime() - 1), timeZone });
  const worksUntil = isCard ? endedOn : addIsoDays({ day: endedOn, days: READ_ONLY_AFTER_DAYS });
  return { endedOn, readUntil: addIsoDays({ day: worksUntil, days: DOWNLOAD_DAYS }), worksUntil };
}

function getEndedState({
  endsAt,
  hasNext,
  isCard,
  now,
  timeZone,
}: Pick<SchoolPlan, "isCard"> & { endsAt: Date; hasNext: boolean; now: Date; timeZone: string }) {
  const { readUntil, worksUntil } = getLastDays({ endsAt, isCard, timeZone });
  const today = getIsoDay({ now, timeZone });

  if (today <= worksUntil) {
    return "notice" as const;
  }

  return hasNext || today <= readUntil ? ("readOnly" as const) : ("closed" as const);
}

export function toSchoolPlan({
  now,
  plan,
  timeZone,
}: {
  now: Date;
  plan: PlanNow | undefined;
  timeZone: string;
}): SchoolPlan {
  const held = plan?.current ?? plan?.last;
  const nextStartsAt = plan?.next?.startsAt ?? null;

  if (!plan || !held || !isSchoolPlanName(held.plan)) {
    return { ...NO_PLAN, nextStartsAt };
  }

  const isCard = held.provider === "stripe";

  return {
    endsAt: held.endsAt,
    isCard,
    isTrial: held.isTrial,
    name: held.isTrial ? TRIAL_HAS : held.plan,
    nextStartsAt,
    signedById: held.referenceId,
    state:
      plan.current || !held.endsAt
        ? "active"
        : getEndedState({
            endsAt: held.endsAt,
            hasNext: nextStartsAt !== null,
            isCard,
            now,
            timeZone,
          }),
    subscriptionId: held.id,
  };
}

/** What running a school adds to a teacher alone. */
const SCHOOL_ONLY: ReadonlySet<SchoolArea> = new Set([
  "attendance",
  "marks",
  "messages",
  "results",
  "rounds",
]);

/**
 * What a school that left may still change: who has access, which adult may see a child, who a child asked
 * for, its contract and its own copy of everything.
 */
const NEVER_READ_ONLY: ReadonlySet<SchoolArea> = new Set([
  "care",
  "custody",
  "exports",
  "money",
  "roles",
]);

/** What's left to whoever answers for a school whose records are about to go. */
const NEVER_CLOSED: ReadonlySet<SchoolArea> = new Set(["exports", "money", "settings"]);

type Asked = { action: SchoolAction; area: SchoolArea; audiences: readonly SchoolAudience[] };

/** Lessons a student does alone are what School and lessons adds. */
export function hasLessons({ name }: Pick<SchoolPlan, "name">): boolean {
  return name === "schoolAndLessons";
}

function needsLessons({ area, audiences }: Asked): boolean {
  return area === "learning" && audiences.every((audience) => audience === "student");
}

/**
 * Whether the school's plan has this. `absent` is answered as if it weren't there, and `readOnly` is said,
 * since the person can see what they tried to change.
 */
export function checkPlan(
  { name, state }: Pick<SchoolPlan, "name" | "state">,
  asked: Asked,
): "absent" | "open" | "readOnly" {
  const { action, area } = asked;

  if (
    state === "closed" &&
    !(NEVER_CLOSED.has(area) && (action === "see" || area !== "settings"))
  ) {
    return "absent";
  }

  if ((name === null && SCHOOL_ONLY.has(area)) || (!hasLessons({ name }) && needsLessons(asked))) {
    return "absent";
  }

  return state === "readOnly" && action === "change" && !NEVER_READ_ONLY.has(area)
    ? "readOnly"
    : "open";
}
