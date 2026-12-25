import { type TeamsAssignment, type TeamsWork } from "@zoonk/db";
import {
  type HeldRow,
  type MonthRow,
  type NewPerson,
  findMonthStart,
  findRowDay,
} from "../../path/_utils/month-start";
import { addDays, addMonths, daysBetween, earliest, latest } from "./days";

export const ROUND_AHEAD_DAYS = 30;

export type PlannedAssignment = Pick<
  TeamsAssignment,
  | "createdAt"
  | "dueInDays"
  | "dueOn"
  | "everyMonths"
  | "forEveryone"
  | "id"
  | "kind"
  | "language"
  | "newsVersion"
  | "situationId"
  | "trainingId"
  | "whoeverJoins"
> & {
  /** When its day was picked, or that same day when nobody changed it. */
  datedOn: Date;
  givenOn: Date;
  groupIds: ReadonlySet<string>;
  month: MonthRow | null;
  personIds: ReadonlySet<string>;
};

type PlannedWork = Pick<
  TeamsWork,
  | "assignmentId"
  | "createdAt"
  | "doneOn"
  | "dueOn"
  | "id"
  | "kind"
  | "round"
  | "situationId"
  | "startedOn"
  | "trainingId"
  | "trainingVersion"
> & {
  language: string | null;
  row: HeldRow | null;
  /** Its certificate's last day. Null when it has none. */
  validUntil: Date | null;
};

type PlannedProof = { doneOn: Date; trainingId: string; validUntil: Date | null };

export type PlannedPerson = NewPerson & {
  proofs: readonly PlannedProof[];
  since: Date;
  /** Every time they were there, for what was only for whoever was. */
  stays: readonly { fromDay: Date; toDay: Date | null }[];
  works: readonly PlannedWork[];
};

type NewWork = Pick<
  TeamsWork,
  "assignmentId" | "dueOn" | "kind" | "personId" | "round" | "situationId" | "trainingId"
>;

export type MovedWork = Pick<TeamsWork, "assignmentId" | "dueOn" | "id" | "round">;

export type WorkPlan = { create: NewWork[]; drop: string[]; move: MovedWork[] };

type Finish = { doneOn: Date; isOurs: boolean; validUntil: Date | null; version: number | null };

type Offer = {
  assignment: PlannedAssignment;
  dueOn: Date | null;
  /** They took it before, and it comes around again. */
  isAgain?: boolean;
  /** Its day is the one somebody just picked for everybody who has it. */
  isRedated?: boolean;
};

function reachesFrom(assignment: PlannedAssignment, person: PlannedPerson): Date | null {
  const { forEveryone, givenOn, groupIds, month, personIds, whoeverJoins } = assignment;

  if (month) {
    return findMonthStart({ ...assignment, month }, person);
  }

  if (!person.stay) {
    return null;
  }

  const isNamed = personIds.has(person.id);

  const joined = [
    ...(isNamed || forEveryone ? [person.since] : []),
    ...person.groups.flatMap(({ groupId, joinedOn }) => (groupIds.has(groupId) ? [joinedOn] : [])),
  ];

  const hadItThen =
    (forEveryone || joined.some((day) => day <= givenOn)) &&
    person.stays.some(({ fromDay, toDay }) => fromDay <= givenOn && (!toDay || toDay >= givenOn));

  if (joined.length === 0 || (!whoeverJoins && !isNamed && !hadItThen)) {
    return null;
  }

  // Whoever left or was away starts again the day they're back, in the teams they were in too.
  const from = latest(earliest(...joined), person.since, givenOn);
  return person.back && from >= person.back.awayFrom ? latest(from, person.back.on) : from;
}

/** Whoever joins after its day was picked has as many days as everybody had then. */
function firstDue({ datedOn, dueInDays, dueOn }: PlannedAssignment, from: Date): Date | null {
  const since = latest(from, datedOn);
  const everybodyHad = dueOn && since > datedOn ? Math.max(0, daysBetween(datedOn, dueOn)) : null;
  const days = dueInDays ?? everybodyHad;
  return days === null ? dueOn : addDays(since, days);
}

function toFinish({ doneOn, trainingVersion, validUntil }: PlannedWork): Finish[] {
  return doneOn ? [{ doneOn, isOurs: true, validUntil, version: trainingVersion }] : [];
}

/** A course done for any reason answers it; a practice, only since it was given. */
function finishesOf(assignment: PlannedAssignment, person: PlannedPerson): Finish[] {
  const { givenOn, id, kind, month, newsVersion, situationId, trainingId } = assignment;

  if (kind === "training") {
    return [
      ...person.works
        .filter((work) => work.kind === "training" && work.trainingId === trainingId)
        .flatMap((work) => toFinish(work))
        // New words to sign, so what they signed before doesn't answer it.
        .filter(({ version }) => newsVersion === null || (version ?? 0) >= newsVersion),
      ...person.proofs
        .filter((proof) => proof.trainingId === trainingId)
        .map(({ doneOn, validUntil }) => ({ doneOn, isOurs: false, validUntil, version: null })),
    ];
  }

  return person.works
    .filter((work) =>
      kind === "situation"
        ? work.situationId === situationId &&
          (work.assignmentId === id || (work.doneOn !== null && work.doneOn >= givenOn))
        : work.assignmentId === id || (month !== null && work.row?.rowId === month.rowId),
    )
    .flatMap((work) => toFinish(work));
}

/**
 * A company may ask for it sooner than its certificate ends, and never later. One from somewhere else is good until
 * the day it says.
 */
function findNextDay(
  { doneOn, isOurs, validUntil }: Finish,
  { everyMonths }: PlannedAssignment,
): Date | null {
  const picked = everyMonths === null ? null : addMonths(doneOn, everyMonths);

  if (!validUntil || !picked) {
    return validUntil ?? picked;
  }

  return isOurs ? earliest(validUntil, picked) : validUntil;
}

/** The next time comes from each person's own finish, and is there a month before its day. */
function nextOffer({
  assignment,
  finish,
  from,
  today,
}: {
  assignment: PlannedAssignment;
  finish: Finish;
  from: Date;
  today: Date;
}): Offer | null {
  const next = findNextDay(finish, assignment);

  if (!next || addDays(next, -ROUND_AHEAD_DAYS) > today) {
    return null;
  }

  const given = firstDue(assignment, from);
  const late = given && given >= today ? given : addDays(today, ROUND_AHEAD_DAYS);
  return { assignment, dueOn: next >= today ? next : late, isAgain: true };
}

/** Only whoever took an older version hears what changed, or signs the new words. Everybody else gets the new course. */
function isNews({ newsVersion, trainingId }: PlannedAssignment, person: PlannedPerson): boolean {
  const took = person.works
    .filter((work) => work.trainingId === trainingId && work.doneOn !== null)
    .map(({ trainingVersion }) => trainingVersion ?? 0);

  return took.length > 0 && newsVersion !== null && Math.max(...took) < newsVersion;
}

function toOffer(
  assignment: PlannedAssignment,
  { person, redatedId, today }: { person: PlannedPerson; redatedId: string | null; today: Date },
): Offer | null {
  const from = reachesFrom(assignment, person);
  const isRedated = assignment.id === redatedId;

  if (!from || (assignment.newsVersion !== null && !isNews(assignment, person))) {
    return null;
  }

  const [last] = finishesOf(assignment, person).toSorted(
    (a, b) => Number(b.doneOn) - Number(a.doneOn),
  );

  if (last) {
    const next = nextOffer({ assignment, finish: last, from, today });
    // A number of days counts from when they were given it, so another round keeps its own.
    return next && isRedated && assignment.dueOn
      ? { ...next, dueOn: assignment.dueOn, isRedated }
      : next;
  }

  if (assignment.month) {
    const dueOn = findRowDay(assignment.month, { held: person.works, person, start: from, today });
    return dueOn && { assignment, dueOn };
  }

  return { assignment, dueOn: firstDue(assignment, from), isRedated };
}

/** What two assignments can both give: one of each is open for a person, whoever gave it. */
function thingOf({
  assignmentId,
  kind,
  language,
  row,
  situationId,
  trainingId,
}: Pick<PlannedWork, "assignmentId" | "kind" | "language" | "situationId" | "trainingId"> & {
  row: Pick<HeldRow, "rowId"> | null;
}): string {
  const shared = new Map<typeof kind, string | null>([
    ["language", language],
    ["situation", situationId],
    ["training", trainingId],
  ]);

  if (shared.has(kind)) {
    return `${kind}:${shared.get(kind)}`;
  }

  return row ? `row:${row.rowId}` : `given:${assignmentId}`;
}

function byDue(a: Offer, b: Offer): number {
  return (
    (a.dueOn ? Number(a.dueOn) : Infinity) - (b.dueOn ? Number(b.dueOn) : Infinity) ||
    Number(a.assignment.createdAt) - Number(b.assignment.createdAt) ||
    a.assignment.id.localeCompare(b.assignment.id)
  );
}

/** Never the first of a first month for whoever took it before: that's the month itself. */
function nextRound(
  { works }: PlannedPerson,
  { assignment: { id, month }, isAgain }: Offer,
): number {
  const rounds = works.filter(({ assignmentId }) => assignmentId === id);
  return Math.max(month && isAgain ? 1 : 0, ...rounds.map(({ round }) => round)) + 1;
}

function isSooner(a: Date | null, b: Date | null): boolean {
  return a !== null && (b === null || a < b);
}

function planOpen({
  offers,
  person,
  reaching,
  work,
}: {
  offers: readonly Offer[];
  person: PlannedPerson;
  reaching: ReadonlySet<string>;
  work: PlannedWork;
}): Partial<WorkPlan> {
  const [best] = offers;
  const isStillGiven = reaching.has(work.assignmentId);

  const isRedated = offers.some(
    (offer) => offer.isRedated && offer.assignment.id === work.assignmentId,
  );

  if (best && isRedated && best.assignment.id === work.assignmentId) {
    const { dueOn } = best;
    return { move: [{ assignmentId: work.assignmentId, dueOn, id: work.id, round: work.round }] };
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
    const dueOn = isSameRow ? work.dueOn : best.dueOn;

    return { move: [{ assignmentId, dueOn, id: work.id, round: nextRound(person, best) }] };
  }

  // What nobody gives them anymore leaves their list, unless they started it.
  return isStillGiven || work.startedOn ? {} : { drop: [work.id] };
}

function planNew(person: PlannedPerson, offers: readonly Offer[]): Partial<WorkPlan> {
  const [best] = offers;

  if (!best) {
    return {};
  }

  const { id: assignmentId, kind, situationId, trainingId } = best.assignment;

  return {
    create: [
      {
        assignmentId,
        dueOn: best.dueOn,
        kind,
        personId: person.id,
        round: nextRound(person, best),
        situationId: kind === "situation" ? situationId : null,
        trainingId: kind === "training" || kind === "news" ? trainingId : null,
      },
    ],
  };
}

function hasLanguage(person: PlannedPerson, thing: string): boolean {
  return thing.startsWith("language:") && person.works.some((work) => thingOf(work) === thing);
}

/**
 * Everything that reaches them today, less what they have. The same answer however many times it's asked, so
 * giving, joining, moving, coming back and next year are one question.
 */
export function planWorks({
  assignments,
  person,
  redatedId = null,
  today,
}: {
  assignments: readonly PlannedAssignment[];
  person: PlannedPerson;
  redatedId?: string | null;
  today: Date;
}): WorkPlan {
  const reaching = new Set(
    assignments.filter((each) => reachesFrom(each, person)).map(({ id }) => id),
  );

  const offers = assignments
    .map((assignment) => toOffer(assignment, { person, redatedId, today }))
    .filter((offer) => offer !== null)
    .toSorted((a, b) => byDue(a, b));

  const offersOf = Map.groupBy(offers, ({ assignment: { id, month, ...assignment } }) =>
    thingOf({ ...assignment, assignmentId: id, row: month }),
  );

  const open = person.works.filter(({ doneOn }) => !doneOn);
  const isOpen = new Set(open.map((work) => thingOf(work)));

  const plans = [
    ...open.map((work) =>
      planOpen({ offers: offersOf.get(thingOf(work)) ?? [], person, reaching, work }),
    ),
    ...[...offersOf]
      .filter(([thing]) => !isOpen.has(thing) && !hasLanguage(person, thing))
      .map(([, some]) => planNew(person, some)),
  ];

  return {
    create: plans.flatMap(({ create = [] }) => create),
    drop: plans.flatMap(({ drop = [] }) => drop),
    move: plans.flatMap(({ move = [] }) => move),
  };
}
