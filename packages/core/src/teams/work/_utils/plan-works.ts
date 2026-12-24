import { type TeamsAssignment, type TeamsWork } from "@zoonk/db";
import {
  type HeldRow,
  type MonthRow,
  type NewPerson,
  findMonthStart,
  findRowDay,
} from "../../path/_utils/month-start";
import { addDays, addMonths, daysBetween, earliest, latest } from "./days";

/** A new round is there this many days before its own day. */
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
  /** The day it was given, where the company is. */
  givenOn: Date;
  groupIds: ReadonlySet<string>;
  /** The row of a first month it gives. */
  month: MonthRow | null;
  personIds: ReadonlySet<string>;
};

export type PlannedWork = Pick<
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
  /** The language given, for a work of that kind. */
  language: string | null;
  /** The row of a first month it came from. */
  row: HeldRow | null;
};

/** Something they did that isn't a work here, such as last year's training from another place. */
type PlannedProof = { doneOn: Date; trainingId: string; validUntil: Date | null };

export type PlannedPerson = NewPerson & {
  proofs: readonly PlannedProof[];
  /** Since when they work there now: the day they came in, or came back. */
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

type Finish = { doneOn: Date; validUntil: Date | null; version: number | null };

type Offer = {
  assignment: PlannedAssignment;
  dueOn: Date | null;
  /** Its day comes from when it was given, never from the last time they did it. */
  isFirstTime?: boolean;
};

/** The day something starts to count for somebody, or null when it isn't for them. */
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

/** Whoever joins after it was given has as many days as everybody had. */
function firstDue({ dueInDays, dueOn, givenOn }: PlannedAssignment, from: Date): Date | null {
  if (dueInDays !== null) {
    return addDays(from, dueInDays);
  }

  return dueOn && from > givenOn ? addDays(from, Math.max(0, daysBetween(givenOn, dueOn))) : dueOn;
}

function toFinish({ doneOn, trainingVersion }: PlannedWork): Finish[] {
  return doneOn ? [{ doneOn, validUntil: null, version: trainingVersion }] : [];
}

/** What of theirs answers this assignment. A course done for any reason does; a practice, only since it was given. */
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
        .map(({ doneOn, validUntil }) => ({ doneOn, validUntil, version: null })),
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

/** The next time comes from each person's own finish, and is there a month before its day. */
function nextOffer({
  assignment,
  finish: { doneOn, validUntil },
  from,
  today,
}: {
  assignment: PlannedAssignment;
  finish: Finish;
  from: Date;
  today: Date;
}): Offer | null {
  if (assignment.everyMonths === null) {
    return null;
  }

  const next = validUntil ?? addMonths(doneOn, assignment.everyMonths);

  if (addDays(next, -ROUND_AHEAD_DAYS) > today) {
    return null;
  }

  if (next >= today) {
    return { assignment, dueOn: next };
  }

  const given = firstDue(assignment, from);
  return { assignment, dueOn: given && given >= today ? given : addDays(today, ROUND_AHEAD_DAYS) };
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
  { person, today }: { person: PlannedPerson; today: Date },
): Offer | null {
  const from = reachesFrom(assignment, person);

  if (!from || (assignment.newsVersion !== null && !isNews(assignment, person))) {
    return null;
  }

  const [last] = finishesOf(assignment, person).toSorted(
    (a, b) => Number(b.doneOn) - Number(a.doneOn),
  );

  if (last) {
    return nextOffer({ assignment, finish: last, from, today });
  }

  if (assignment.month) {
    const dueOn = findRowDay(assignment.month, { held: person.works, person, start: from, today });
    return dueOn && { assignment, dueOn };
  }

  return { assignment, dueOn: firstDue(assignment, from), isFirstTime: true };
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

function nextRound({ works }: PlannedPerson, assignmentId: string): number {
  const rounds = works.filter((work) => work.assignmentId === assignmentId);
  return Math.max(0, ...rounds.map(({ round }) => round)) + 1;
}

function isSooner(a: Date | null, b: Date | null): boolean {
  return a !== null && (b === null || a < b);
}

function planOpen({
  offers,
  person,
  reaching,
  redatedId,
  work,
}: {
  offers: readonly Offer[];
  person: PlannedPerson;
  reaching: ReadonlySet<string>;
  redatedId: string | null;
  work: PlannedWork;
}): Partial<WorkPlan> {
  const [best] = offers;
  const isStillGiven = reaching.has(work.assignmentId);

  const isRedated = offers.some(
    ({ assignment, isFirstTime }) =>
      isFirstTime && assignment.id === redatedId && assignment.id === work.assignmentId,
  );

  if (best && isRedated && best.assignment.id === work.assignmentId) {
    const { dueOn } = best;
    return { move: [{ assignmentId: work.assignmentId, dueOn, id: work.id, round: work.round }] };
  }

  // Only something given since, or given a new day, may bring its day closer: what was there already lost to this one.
  const isSince =
    best && (best.assignment.createdAt > work.createdAt || best.assignment.id === redatedId);

  const isBetter =
    best &&
    best.assignment.id !== work.assignmentId &&
    (!isStillGiven || isRedated || (isSince && isSooner(best.dueOn, work.dueOn)));

  if (isBetter) {
    const { id: assignmentId, month } = best.assignment;
    // Both teams give the same month, so it goes on where it was.
    const isSameRow = month !== null && month.rowId === work.row?.rowId;
    const dueOn = isSameRow ? work.dueOn : best.dueOn;

    return { move: [{ assignmentId, dueOn, id: work.id, round: nextRound(person, assignmentId) }] };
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
        round: nextRound(person, assignmentId),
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
 * What somebody's list has to become: everything that reaches them today, less what they have. The same answer
 * however many times it's asked, so giving, joining, moving, coming back and next year are one question.
 */
export function planWorks({
  assignments,
  person,
  redatedId = null,
  today,
}: {
  /** Live ones, of the whole company. */
  assignments: readonly PlannedAssignment[];
  person: PlannedPerson;
  /** The one whose day just changed. */
  redatedId?: string | null;
  today: Date;
}): WorkPlan {
  const reaching = new Set(
    assignments.filter((each) => reachesFrom(each, person)).map(({ id }) => id),
  );

  const offers = assignments
    .map((assignment) => toOffer(assignment, { person, today }))
    .filter((offer) => offer !== null)
    .toSorted((a, b) => byDue(a, b));

  const offersOf = Map.groupBy(offers, ({ assignment: { id, month, ...assignment } }) =>
    thingOf({ ...assignment, assignmentId: id, row: month }),
  );

  const open = person.works.filter(({ doneOn }) => !doneOn);
  const isOpen = new Set(open.map((work) => thingOf(work)));

  const plans = [
    ...open.map((work) =>
      planOpen({ offers: offersOf.get(thingOf(work)) ?? [], person, reaching, redatedId, work }),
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
