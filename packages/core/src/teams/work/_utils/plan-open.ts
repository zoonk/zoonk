import { type TeamsWork } from "@zoonk/db";
import { latest } from "@zoonk/utils/calendar-day";
import { type PlannedAssignment, type PlannedPerson, type PlannedWork } from "./planned";

export type NewWork = Pick<
  TeamsWork,
  | "assignmentId"
  | "dueOn"
  | "kind"
  | "lawGroup"
  | "personId"
  | "round"
  | "situationId"
  | "trainingId"
>;

export type MovedWork = Pick<TeamsWork, "assignmentId" | "dueOn" | "id" | "isDayPicked" | "round">;

export type WorkPlan = { create: NewWork[]; drop: string[]; move: MovedWork[] };

export type Offer = {
  assignment: PlannedAssignment;
  dueOn: Date | null;
  /** They took it before, and it comes around again. */
  isAgain?: boolean;
  /** Its day is the one somebody just picked for everybody who has it. */
  isRedated?: boolean;
};

/** Never the first of a first month for whoever took it before: that's the month itself. */
export function nextRound(
  { works }: PlannedPerson,
  { assignment: { id, month }, isAgain }: Offer,
): number {
  const rounds = works.filter(({ assignmentId }) => assignmentId === id);
  return Math.max(month && isAgain ? 1 : 0, ...rounds.map(({ round }) => round)) + 1;
}

/** What nobody told them yet is never due before the day a message can. */
function dueOnceTold(
  dueOn: Date | null,
  { person: { toldOn }, work }: { person: PlannedPerson; work: PlannedWork },
): Date | null {
  return dueOn && work.toldAt === null ? latest(dueOn, toldOn) : dueOn;
}

function isSooner(a: Date | null, b: Date | null): boolean {
  return a !== null && (b === null || a < b);
}

/**
 * Another round nobody began, whose day came from dates that aren't its law's anymore, has the day of the ones that
 * are, or leaves the list until it has one.
 */
function planAgain({
  offers,
  person,
  work,
}: {
  offers: readonly Offer[];
  person: PlannedPerson;
  work: PlannedWork;
}): Partial<WorkPlan> {
  const [best] = offers;

  if (!best?.dueOn) {
    return { drop: [work.id] };
  }

  const { assignment, dueOn } = best;

  return {
    move: [
      {
        assignmentId: assignment.id,
        dueOn: latest(dueOn, person.toldOn, person.since),
        id: work.id,
        isDayPicked: false,
        round: assignment.id === work.assignmentId ? work.round : nextRound(person, best),
      },
    ],
  };
}

export function planOpen({
  isAgain,
  offers,
  person,
  reaching,
  work,
}: {
  /** They took it before, and the dates it comes around by just changed. */
  isAgain: boolean;
  offers: readonly Offer[];
  person: PlannedPerson;
  reaching: ReadonlySet<string>;
  work: PlannedWork;
}): Partial<WorkPlan> {
  const [best] = offers;
  const isStillGiven = reaching.has(work.assignmentId);

  if (isAgain && !work.startedOn && !work.isDayPicked) {
    return planAgain({ offers, person, work });
  }

  const isRedated = offers.some(
    (offer) => offer.isRedated && offer.assignment.id === work.assignmentId,
  );

  if (best && isRedated && best.assignment.id === work.assignmentId) {
    const { assignment } = best;
    const dueOn = dueOnceTold(best.dueOn, { person, work });
    const isDayPicked = assignment.dueOn !== null;

    return {
      move: [{ assignmentId: assignment.id, dueOn, id: work.id, isDayPicked, round: work.round }],
    };
  }

  // Only something given since, or given a new day, may bring its day closer: what was there already lost to this one.
  const isSince = best && (best.assignment.createdAt > work.createdAt || best.isRedated);

  const isBetter =
    best &&
    best.assignment.id !== work.assignmentId &&
    (!isStillGiven || isRedated || (isSince && isSooner(best.dueOn, work.dueOn)));

  if (isBetter) {
    const { id: assignmentId, month } = best.assignment;
    // Both teams give the same month, so it goes on where it was.
    const isSameRow = month !== null && month.rowId === work.row?.rowId;
    const dueOn = isSameRow ? work.dueOn : dueOnceTold(best.dueOn, { person, work });

    return {
      move: [
        { assignmentId, dueOn, id: work.id, isDayPicked: false, round: nextRound(person, best) },
      ],
    };
  }

  // What nobody gives them anymore leaves their list, unless they started it.
  return isStillGiven || work.startedOn ? {} : { drop: [work.id] };
}
