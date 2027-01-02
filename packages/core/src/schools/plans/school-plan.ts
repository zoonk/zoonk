import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { type ContractPlan } from "../../contracts/contract-terms";
import { type SchoolAction, type SchoolArea } from "../access/areas";
import { AI_TOOLS, type SchoolSettings } from "../schools/school-settings";
import { type PlanNow } from "./find-plans";

/**
 * How long everything goes on after a contract ends, while a school and our team agree on the next one. A trial
 * says its last day a week before, and a card is asked for two weeks when it fails, so nothing goes on after them.
 */
const READ_ONLY_AFTER_DAYS = 30;
/** How long a school can still read and take its records after that. */
const DOWNLOAD_DAYS = 90;

export type SchoolPlanName = ContractPlan<"schools">;

export type SchoolPlan = {
  /** When it ends or ended. Null for one that renews by itself, or for none. */
  endsAt: Date | null;
  /** Its trial was over from the start: whoever opened it had their days with another school. */
  hadNoDays: boolean;
  /** Paid by card or another way Stripe takes, so it renews by itself. */
  isCard: boolean;
  isTrial: boolean;
  /** Its trial is over and its card never paid: what costs us is still the trial's. */
  isUnpaid: boolean;
  /** What it has now. Null for a school that never had one. */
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
  hadNoDays: false,
  isCard: false,
  isTrial: false,
  isUnpaid: false,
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
  isTrial,
  timeZone,
}: Pick<SchoolPlan, "isCard" | "isTrial"> & { endsAt: Date; timeZone: string }) {
  const endedOn = getIsoDay({ now: new Date(endsAt.getTime() - 1), timeZone });

  const worksUntil =
    isCard || isTrial ? endedOn : addIsoDays({ day: endedOn, days: READ_ONLY_AFTER_DAYS });

  return { endedOn, readUntil: addIsoDays({ day: worksUntil, days: DOWNLOAD_DAYS }), worksUntil };
}

function getEndedState({
  endsAt,
  hasNext,
  isCard,
  isTrial,
  now,
  timeZone,
}: Pick<SchoolPlan, "isCard" | "isTrial"> & {
  endsAt: Date;
  hasNext: boolean;
  now: Date;
  timeZone: string;
}) {
  const { readUntil, worksUntil } = getLastDays({ endsAt, isCard, isTrial, timeZone });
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

  return {
    endsAt: held.endsAt,
    hadNoDays: held.hadNoDays,
    isCard: held.isCard,
    isTrial: held.isTrial,
    isUnpaid: held.isUnpaid && !held.isTrial,
    name: held.isTrial ? TRIAL_HAS : held.plan,
    nextStartsAt,
    signedById: held.referenceId,
    state:
      plan.current || !held.endsAt
        ? "active"
        : getEndedState({
            endsAt: held.endsAt,
            hasNext: nextStartsAt !== null,
            isCard: held.isCard,
            isTrial: held.isTrial,
            now,
            timeZone,
          }),
    subscriptionId: held.id,
  };
}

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
  "schools",
]);

/** Nobody is in a school that never had a plan: whoever comes in first starts its trial. */
const IS_CLOSED: ReadonlySet<SchoolPlan["state"]> = new Set(["closed", "none"]);

/** What's left to whoever answers for a school whose records are about to go. */
const NEVER_CLOSED: ReadonlySet<SchoolArea> = new Set(["exports", "money", "settings"]);

/** Our lessons, plans, worksheets and questions, what students do on a screen, and what a model does for anyone. */
export function hasLessons({ name }: Pick<SchoolPlan, "name">): boolean {
  return name === "schoolAndLessons";
}

/**
 * What a school set for itself, as its plan lets it: without lessons a model only puts messages in a family's
 * language. What it chose is kept, and is back with the other plan.
 */
export function limitToPlan(settings: SchoolSettings, plan: SchoolPlan): SchoolSettings {
  if (hasLessons(plan)) {
    return settings;
  }

  const { messages } = settings.aiTools;
  const off = Object.fromEntries(AI_TOOLS.map((tool) => [tool, false]));

  return {
    ...settings,
    ai: {},
    aiTools: { ...off, messages: messages ?? true },
    readsPlans: false,
  };
}

type Asked = { action: SchoolAction; area: SchoolArea; needsLessons?: boolean };

/**
 * Whether the school's plan has this. `absent` is answered as if it weren't there, and `readOnly` is said,
 * since the person can see what they tried to change.
 */
export function checkPlan(
  { name, state }: Pick<SchoolPlan, "name" | "state">,
  { action, area, needsLessons = false }: Asked,
): "absent" | "open" | "readOnly" {
  // A town may have no plan while its schools try for themselves, and still brings them and invites who runs each.
  if (state === "none" && area === "schools") {
    return "open";
  }

  if (
    IS_CLOSED.has(state) &&
    !(NEVER_CLOSED.has(area) && (action === "see" || area !== "settings"))
  ) {
    return "absent";
  }

  if (needsLessons && !hasLessons({ name })) {
    return "absent";
  }

  return state === "readOnly" && action === "change" && !NEVER_READ_ONLY.has(area)
    ? "readOnly"
    : "open";
}
