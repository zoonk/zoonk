/** What's said of a team is said of this many people or more. */
export const FEWEST_PEOPLE = 5;

const STEPS = ["notYet", "nearly", "yes"] as const;

export type TeamStep = (typeof STEPS)[number];

/** One person's subjects, each from 0, all wrong the first time, to 1, all right. */
export type PersonScores = ReadonlyMap<string, number>;

function everyoneAndWithoutEach(people: readonly PersonScores[]): (readonly PersonScores[])[] {
  return [people, ...people.map((_, left) => people.filter((__, index) => index !== left))];
}

function meanOf(people: readonly PersonScores[], subject: string): number | null {
  const scores = people.flatMap((person) => person.get(subject) ?? []);
  return scores.length > 0 ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null;
}

/** Subjects at least this many people met, so none is about one of them. */
function sharedSubjects(people: readonly PersonScores[]): string[] {
  const subjects = [...new Set(people.flatMap((person) => [...person.keys()]))].toSorted();

  return subjects.filter(
    (subject) => people.filter((person) => person.has(subject)).length >= FEWEST_PEOPLE,
  );
}

function orderFor(people: readonly PersonScores[], subjects: readonly string[]): string[] {
  return subjects
    .map((subject) => ({ mean: meanOf(people, subject) ?? 1, subject }))
    .toSorted((a, b) => a.mean - b.mean || a.subject.localeCompare(b.subject))
    .map(({ subject }) => subject);
}

function isSamePlace(orders: readonly string[][], place: number): boolean {
  return new Set(orders.map((order) => order[place])).size === 1;
}

/**
 * What's hard for a team, the hardest first, as far as the order stays the same whoever is taken out. Nothing
 * below five people. So nobody learns who missed what, or how one person did, by looking twice.
 */
export function findHardest(people: readonly PersonScores[]): string[] {
  if (people.length < FEWEST_PEOPLE) {
    return [];
  }

  const subjects = sharedSubjects(people);
  const orders = everyoneAndWithoutEach(people).map((some) => orderFor(some, subjects));
  const moved = subjects.findIndex((_, place) => !isSamePlace(orders, place));
  return (orders[0] ?? []).slice(0, moved === -1 ? undefined : moved);
}

/** One of three steps for each subject, only where it's the same whoever is taken out. */
export function findSteps(people: readonly PersonScores[]): Map<string, TeamStep> {
  if (people.length < FEWEST_PEOPLE) {
    return new Map();
  }

  const everyone = everyoneAndWithoutEach(people);

  return new Map(
    sharedSubjects(people).flatMap((subject) => {
      const steps = new Set(everyone.map((some) => toStep(meanOf(some, subject) ?? 0)));
      const [step] = steps;
      return step && steps.size === 1 ? [[subject, step] as const] : [];
    }),
  );
}

const NEARLY = 0.5;
const YES = 0.8;

/**
 * The last day whose words a company may read: one by which five people or more had finished since the day before
 * it that was. A sentence never comes out alone, right after the one person who could have written it.
 */
export function findSharedDay(finishes: readonly { day: Date; personId: string }[]): Date | null {
  const days = [...Map.groupBy(finishes, ({ day }) => day.getTime())].toSorted(([a], [b]) => a - b);

  const { shared } = days.reduce<{ shared: number | null; since: ReadonlySet<string> }>(
    ({ shared: last, since }, [day, them]) => {
      const people = new Set([...since, ...them.map(({ personId }) => personId)]);

      return people.size >= FEWEST_PEOPLE
        ? { shared: day, since: new Set() }
        : { shared: last, since: people };
    },
    { shared: null, since: new Set() },
  );

  return shared === null ? null : new Date(shared);
}

function toStep(mean: number): TeamStep {
  if (mean >= YES) {
    return "yes";
  }

  return mean >= NEARLY ? "nearly" : "notYet";
}
