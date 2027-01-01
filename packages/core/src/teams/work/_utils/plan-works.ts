import { addDays, daysBetween, earliest, latest } from "@zoonk/utils/calendar-day";
import { type HeldRow, findMonthStart, findRowDay } from "../../path/_utils/month-start";
import { addDueIn, getDueForThere, readDueIn } from "../due-for-there";
import { findNextDay } from "./find-next-day";
import { type Finish, finishesOf, isNews } from "./finishes";
import { isFirstClass } from "./first-class";
import { type Offer, type WorkPlan, nextRound, planOpen } from "./plan-open";
import { type PlannedAssignment, type PlannedPerson, type PlannedWork } from "./planned";

export const ROUND_AHEAD_DAYS = 30;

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

/**
 * Whoever joins after its day was picked has as many days as everybody had then, but for somebody it was picked for by
 * name, while it's still ahead when they start. A number of days or months counts from somebody's first one, for whoever is new.
 */
function firstDue(
  { datedOn, dueInDays, dueInMonths, dueOn, personIds }: PlannedAssignment,
  { from, person: { id, since: firstDay, toldOn } }: { from: Date; person: PlannedPerson },
): Date | null {
  const since = latest(from, datedOn);

  const dueIn = readDueIn({ dueInDays, dueInMonths });

  if (dueIn) {
    return firstDay < datedOn ? getDueForThere({ dueIn, toldOn }) : addDueIn(since, dueIn);
  }

  const isTheirDay = dueOn !== null && personIds.has(id) && dueOn >= since;

  return dueOn && since > datedOn && !isTheirDay
    ? addDays(since, Math.max(0, daysBetween(datedOn, dueOn)))
    : dueOn;
}

/** The next time comes from each person's own finish, and is there a month before its day. */
function nextOffer({
  assignment,
  finish,
  from,
  isFirst,
  person,
  today,
}: {
  assignment: PlannedAssignment;
  finish: Finish;
  from: Date;
  isFirst: boolean;
  person: PlannedPerson;
  today: Date;
}): Offer | null {
  const next = findNextDay({
    ...finish,
    everyMonths: assignment.everyMonths,
    isFirst,
    law: assignment.law,
  });

  if (!next || addDays(next, -ROUND_AHEAD_DAYS) > today) {
    return null;
  }

  const given = firstDue(assignment, { from, person });
  const late = given && given >= today ? given : addDays(today, ROUND_AHEAD_DAYS);
  return { assignment, dueOn: next >= today ? next : late, isAgain: true };
}

/**
 * The version each course was asked of everybody again, for who wasn't there to be asked. What they took before it
 * doesn't answer the course they're given now.
 */
function findMissed(
  assignments: readonly PlannedAssignment[],
  person: PlannedPerson,
): ReadonlyMap<string, number> {
  const asked = assignments.flatMap((assignment) => {
    const { kind, newsVersion, trainingId } = assignment;

    return kind === "training" &&
      newsVersion !== null &&
      trainingId &&
      !reachesFrom(assignment, person)
      ? [{ newsVersion, trainingId }]
      : [];
  });

  return new Map(
    [...Map.groupBy(asked, ({ trainingId }) => trainingId)].map(([trainingId, versions]) => [
      trainingId,
      Math.max(...versions.map(({ newsVersion }) => newsVersion)),
    ]),
  );
}

function toOffer(
  assignment: PlannedAssignment,
  {
    missed,
    person,
    redatedId,
    today,
  }: {
    missed: ReadonlyMap<string, number>;
    person: PlannedPerson;
    redatedId: string | null;
    today: Date;
  },
): Offer | null {
  const from = reachesFrom(assignment, person);
  const isRedated = assignment.id === redatedId;

  if (!from || (assignment.newsVersion !== null && !isNews(assignment, person))) {
    return null;
  }

  const [last] = finishesOf(assignment, { missed, person }).toSorted(
    (a, b) => Number(b.doneOn) - Number(a.doneOn),
  );

  if (last) {
    const { lawGroup, trainingId } = assignment;
    const isFirst = isFirstClass({ doneOn: last.doneOn, lawGroup, trainingId }, person.records);
    const next = nextOffer({ assignment, finish: last, from, isFirst, person, today });
    // A number of days counts from when they were given it, so another round keeps its own.
    return next && isRedated && assignment.dueOn
      ? { ...next, dueOn: assignment.dueOn, isRedated }
      : next;
  }

  if (assignment.month) {
    const dueOn = findRowDay(assignment.month, {
      cameOn: assignment.cameOn,
      givenOn: assignment.datedOn,
      held: person.works,
      person,
      start: from,
      today,
    });

    return dueOn && { assignment, dueOn };
  }

  return { assignment, dueOn: firstDue(assignment, { from, person }), isRedated };
}

/** The group a class is only for, which is a thing of its own beside the others somebody is in. */
function groupOf({ apart, lawGroup }: Pick<PlannedAssignment, "apart" | "lawGroup">) {
  return apart ? lawGroup : null;
}

/** What two assignments can both give: one of each is open for a person, whoever gave it. */
function thingOf({
  assignmentId,
  kind,
  language,
  lawGroup,
  row,
  situationId,
  trainingId,
}: Pick<
  PlannedWork,
  "assignmentId" | "kind" | "language" | "lawGroup" | "situationId" | "trainingId"
> & { row: Pick<HeldRow, "rowId"> | null }): string {
  const shared = new Map<typeof kind, string | null>([
    ["language", language],
    ["situation", situationId],
    ["training", lawGroup ? `${trainingId}:${lawGroup}` : trainingId],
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

function planNew(person: PlannedPerson, offers: readonly Offer[]): Partial<WorkPlan> {
  const [best] = offers;

  if (!best) {
    return {};
  }

  const { id: assignmentId, kind, month, situationId, trainingId } = best.assignment;

  return {
    create: [
      {
        assignmentId,
        // Nothing is due before they heard of it or started. A first month's days are its own (`findRowDay`).
        dueOn: best.dueOn && (month ? best.dueOn : latest(best.dueOn, person.toldOn, person.since)),
        kind,
        lawGroup: groupOf(best.assignment),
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
  rescheduledId = null,
  today,
}: {
  assignments: readonly PlannedAssignment[];
  person: PlannedPerson;
  redatedId?: string | null;
  /** One whose law just changed its dates here. */
  rescheduledId?: string | null;
  today: Date;
}): WorkPlan {
  const reaching = new Set(
    assignments.filter((each) => reachesFrom(each, person)).map(({ id }) => id),
  );

  const missed = findMissed(assignments, person);

  const offers = assignments
    .map((assignment) => toOffer(assignment, { missed, person, redatedId, today }))
    .filter((offer) => offer !== null)
    .toSorted((a, b) => byDue(a, b));

  const offersOf = Map.groupBy(offers, ({ assignment: { id, month, ...assignment } }) =>
    thingOf({ ...assignment, assignmentId: id, lawGroup: groupOf(assignment), row: month }),
  );

  const rescheduled = assignments.find(({ id }) => id === rescheduledId);

  const isAgain =
    rescheduled !== undefined && finishesOf(rescheduled, { missed, person }).length > 0;

  const open = person.works.filter(({ doneOn }) => !doneOn);
  const isOpen = new Set(open.map((work) => thingOf(work)));

  const plans = [
    ...open.map((work) =>
      planOpen({
        isAgain: isAgain && work.assignmentId === rescheduledId,
        offers: offersOf.get(thingOf(work)) ?? [],
        person,
        reaching,
        work,
      }),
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
