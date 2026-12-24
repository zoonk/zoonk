import { type ContractPlan } from "../../contracts/contract-terms";
import { type PlanNow } from "../../contracts/find-plans";
import { type SchoolAction, type SchoolArea } from "../access/areas";
import { type SchoolAudience } from "../access/grants";

const DAY_MS = 86_400_000;
/** How long everything goes on after a plan ends. */
export const READ_ONLY_AFTER_DAYS = 30;
const DOWNLOAD_DAYS = 90;
/** How long a school can still read and take its records. */
export const TAKEN_AFTER_DAYS = READ_ONLY_AFTER_DAYS + DOWNLOAD_DAYS;

export type SchoolPlanName = ContractPlan<"schools">;

export type SchoolPlan = {
  /** When it ends or ended. Null for one that renews by itself, or for none. */
  endsAt: Date | null;
  /** Paid by card or another way Stripe takes, so it renews by itself. */
  isCard: boolean;
  isTrial: boolean;
  /** Null for a teacher alone, or a school that never had one. */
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

function getEndedState({ endsAt, hasNext, now }: { endsAt: Date; hasNext: boolean; now: Date }) {
  const days = (now.getTime() - endsAt.getTime()) / DAY_MS;

  if (days < READ_ONLY_AFTER_DAYS) {
    return "notice" as const;
  }

  return hasNext || days < TAKEN_AFTER_DAYS ? ("readOnly" as const) : ("closed" as const);
}

export function toSchoolPlan({ now, plan }: { now: Date; plan: PlanNow | undefined }): SchoolPlan {
  const held = plan?.current ?? plan?.last;
  const nextStartsAt = plan?.next?.startsAt ?? null;

  if (!plan || !held || !isSchoolPlanName(held.plan)) {
    return { ...NO_PLAN, nextStartsAt };
  }

  return {
    endsAt: held.endsAt,
    isCard: held.provider === "stripe",
    isTrial: held.isTrial,
    name: held.plan,
    nextStartsAt,
    signedById: held.referenceId,
    state:
      plan.current || !held.endsAt
        ? "active"
        : getEndedState({ endsAt: held.endsAt, hasNext: nextStartsAt !== null, now }),
    subscriptionId: held.id,
  };
}

/** What running a school adds to a teacher alone. */
const SCHOOL_ONLY: ReadonlySet<SchoolArea> = new Set([
  "attendance",
  "marks",
  "messages",
  "results",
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

  if (
    (name === null && SCHOOL_ONLY.has(area)) ||
    (name !== "schoolAndLessons" && needsLessons(asked))
  ) {
    return "absent";
  }

  return state === "readOnly" && action === "change" && !NEVER_READ_ONLY.has(area)
    ? "readOnly"
    : "open";
}
