import { type ChapterLesson } from "./chapter-turns";
import {
  LESSONS_PER_STAGE,
  type Slice,
  balanceSizes,
  countLessons,
  sliceItems,
} from "./cut-visits";
import { type ExamTopic } from "./exam-order";

/** Short, so a learner with two weeks opens twice as many of the topics the exam asks most. */
const FIRST_VISIT_LESSONS = 2;

/** So few lessons are one visit: coming back for the last one would make a stage of it. */
export const ONE_VISIT_LESSONS = 3;

/** The same points take fewer lessons in a small topic or subject, though not in proportion. */
const EFFORT = 0.3;

/** Turns follow what the learner studied lately, so an old plan's leaning isn't paid back for weeks. */
const RECENT_LESSONS = 40;

const UNKNOWN_TOPIC: ExamTopic = { missed: false, subject: null, value: 0 };

type Subject = string | null;

type TopicQueue<Item> = { lessons: number; turn: number; visits: Slice<Item>[][] };

function visitSizes({ left, studied }: { left: number; studied: number }): number[] {
  if (studied >= FIRST_VISIT_LESSONS) {
    return balanceSizes(left);
  }

  return left <= ONE_VISIT_LESSONS
    ? [left]
    : [FIRST_VISIT_LESSONS, ...balanceSizes(left - FIRST_VISIT_LESSONS)];
}

/** The most lessons a topic's next visit holds, with `studied` of its lessons before it. */
export function visitRoom({ left, studied }: { left: number; studied: number }): number {
  if (studied >= FIRST_VISIT_LESSONS) {
    return LESSONS_PER_STAGE;
  }

  return left <= ONE_VISIT_LESSONS ? ONE_VISIT_LESSONS : FIRST_VISIT_LESSONS;
}

function countVisits(studied: number): number {
  return studied < FIRST_VISIT_LESSONS
    ? 0
    : 1 + Math.ceil((studied - FIRST_VISIT_LESSONS) / LESSONS_PER_STAGE);
}

function toQueue<Item extends ChapterLesson>({
  items,
  missed,
  studied,
}: {
  items: readonly Slice<Item>[];
  missed: boolean;
  studied: number;
}): TopicQueue<Item> {
  const left = countLessons(items);
  const sizes = visitSizes({ left, studied });
  const visits = Map.groupBy(sliceItems({ items, sizes }).flat(), ({ set }) => set);

  return {
    lessons: left + studied,
    turn: Math.max(0, countVisits(studied) - Number(missed)),
    visits: sizes.map((_, index) => (visits.get(index) ?? []).map(({ slice }) => slice)),
  };
}

function perEffort({ lessons, value }: { lessons: number; value: number }): number {
  return value / Math.max(1, lessons) ** EFFORT;
}

/**
 * What a topic builds on in its own subject that the learner never opened, the deepest first; asked
 * anew once one opens. Another subject's topics wait for that subject's turns: a law's topic can
 * build on most of another law, and opening it all first would make days of nothing else.
 */
function createBaseFinder({
  isLeft,
  opened,
  prerequisites,
  subjectOf,
}: {
  isLeft: (topic: string) => boolean;
  opened: ReadonlySet<string>;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  subjectOf: (topic: string) => Subject;
}) {
  const found = { bases: new Map<string, string[]>(), opened: opened.size };

  const list = (topic: string, seen: Set<string>): string[] =>
    (prerequisites.get(topic) ?? []).flatMap((base) => {
      if (
        seen.has(base) ||
        opened.has(base) ||
        !isLeft(base) ||
        subjectOf(base) !== subjectOf(topic)
      ) {
        return [];
      }

      seen.add(base);
      return [...list(base, seen), base];
    });

  return (topic: string): string[] => {
    if (opened.has(topic)) {
      return [];
    }

    if (found.opened !== opened.size) {
      found.bases.clear();
      found.opened = opened.size;
    }

    const bases = found.bases.get(topic) ?? list(topic, new Set([topic]));
    found.bases.set(topic, bases);
    return bases;
  };
}

type Studied = { lessons: number; subject: Subject };

export type Visit = { isDone: boolean; lessons: number; topic: string };

/**
 * A topic they keep missing hasn't won its points yet, so its first visit doesn't count: it comes
 * back soon, as if it were still to come. Only one visit is given back, or a topic nobody can teach
 * them would take every turn.
 */
function dropLostVisits(visits: readonly Visit[], isMissed: (topic: string) => boolean): Visit[] {
  const done = visits.filter(({ isDone, topic }) => isDone && isMissed(topic));

  const lost = new Set(
    [...Map.groupBy(done, ({ topic }) => topic).values()].map(([first]) => first),
  );

  return visits.filter((visit) => !lost.has(visit));
}

function sumLessons(stages: readonly Pick<Studied, "lessons">[]): number {
  return stages.reduce((sum, stage) => sum + stage.lessons, 0);
}

function listRecent(history: readonly Studied[]): readonly Studied[] {
  const first = history.findLastIndex(
    (_, index) => sumLessons(history.slice(index)) >= RECENT_LESSONS,
  );

  return history.slice(Math.max(0, first));
}

/**
 * Subjects take turns by what their topics can still win the learner. The exam says what a subject
 * counts for, and only an estimate says what each of its topics does, so a subject cut into a few
 * large topics never crowds out one cut into many. It goes by the lessons before it alone, so a path
 * built again goes on as it was.
 */
function pickSubject({
  history,
  open,
  weights,
}: {
  history: readonly Studied[];
  open: readonly Subject[];
  weights: ReadonlyMap<Subject, number>;
}): Subject {
  const weighed = open.filter((subject) => (weights.get(subject) ?? 0) > 0);
  const subjects = weighed.length > 0 ? weighed : open;
  const recent = Map.groupBy(listRecent(history), ({ subject }) => subject);
  const taught = new Map(subjects.map((each) => [each, sumLessons(recent.get(each) ?? [])]));
  const weight = subjects.reduce((sum, subject) => sum + (weights.get(subject) ?? 0), 0);
  const lessons = [...taught.values()].reduce((sum, own) => sum + own, FIRST_VISIT_LESSONS);

  const dueOf = (subject: Subject) =>
    lessons * ((weights.get(subject) ?? 0) / Math.max(weight, Number.MIN_VALUE)) -
    (taught.get(subject) ?? 0);

  return subjects.reduce((best, subject) => (dueOf(best) >= dueOf(subject) ? best : subject));
}

/**
 * An exam's stages, each one visit to one topic, in the order to study them. Subjects take turns,
 * and a subject's turn goes to its topic worth most to this learner now, for less each time they
 * come back to it, unless they got it wrong lately. What a topic builds on there gets its own first visit just before, and together they
 * are worth their average, so a long way in waits behind a topic that stands alone. The same order
 * serves two weeks and a year: with less time a learner only gets less far down it.
 */
export function orderVisits<Item extends ChapterLesson>({
  before,
  lessons,
  named,
  opening,
  prerequisites,
  proven,
  studied,
  topics,
}: {
  before: readonly Visit[];
  /** Each topic's lessons left, what it needs most first. Of topics worth the same, the first leads. */
  lessons: ReadonlyMap<string, readonly Slice<Item>[]>;
  /** What the learner asked for by name: each list opens with its topic worth most, before the rest. */
  named: readonly (readonly string[])[];
  /** The topic that leads whatever it's worth. */
  opening: string | null;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  proven: ReadonlySet<string>;
  studied: ReadonlyMap<string, number>;
  topics: ReadonlyMap<string, ExamTopic>;
}): Slice<Item>[][] {
  const topicOf = (id: string) => topics.get(id) ?? UNKNOWN_TOPIC;

  const queues = new Map(
    [...lessons].map(([id, items]) => [
      id,
      toQueue({ items, missed: topicOf(id).missed, studied: studied.get(id) ?? 0 }),
    ]),
  );

  const weights = new Map(
    [...Map.groupBy(topics, ([, { subject }]) => subject)].map(([subject, own]) => [
      subject,
      perEffort({
        lessons: own.reduce(
          (sum, [id]) => sum + (queues.get(id)?.lessons ?? studied.get(id) ?? 0),
          0,
        ),
        value: own.reduce((sum, [, { value }]) => sum + value, 0),
      }),
    ]),
  );

  const history = dropLostVisits(before, (id) => topicOf(id).missed).map(
    ({ lessons: count, topic }): Studied => ({ lessons: count, subject: topicOf(topic).subject }),
  );

  const opened = new Set([...proven, ...studied.keys()]);

  const listBases = createBaseFinder({
    isLeft: (id) => queues.has(id),
    opened,
    prerequisites,
    subjectOf: (id) => topicOf(id).subject,
  });

  const stages: Slice<Item>[][] = [];

  const worthOf = (id: string) => {
    const { lessons: size = 0, turn = 0 } = queues.get(id) ?? {};
    return perEffort({ lessons: size, value: topicOf(id).value }) / (turn + 1);
  };

  const averageWay = (id: string) => {
    const way = [...listBases(id), id];
    return way.reduce((sum, each) => sum + worthOf(each), 0) / way.length;
  };

  const visit = (topic: string) => {
    const {
      lessons: size = 0,
      turn = 0,
      visits: [stage = [], ...rest] = [],
    } = queues.get(topic) ?? {};

    stages.push(stage);
    history.push({ lessons: countLessons(stage), subject: topicOf(topic).subject });
    opened.add(topic);

    if (rest.length > 0) {
      queues.set(topic, { lessons: size, turn: turn + 1, visits: rest });
    } else {
      queues.delete(topic);
    }
  };

  const pickWorthMost = (ids: readonly string[]) =>
    ids
      .map((id) => ({ topic: id, worth: averageWay(id) }))
      .reduce((first, next) => (first.worth >= next.worth ? first : next)).topic;

  const findNamed = () =>
    named
      .map((ids) => ids.filter((id) => !proven.has(id)))
      .find((ids) => ids.some((id) => queues.has(id)) && !ids.some((id) => opened.has(id)))
      ?.filter((id) => queues.has(id));

  const findDue = () => {
    const left = [...queues.keys()];
    const open = [...new Set(left.map((id) => topicOf(id).subject))];
    const subject = pickSubject({ history, open, weights });
    return left.filter((id) => topicOf(id).subject === subject);
  };

  if (opening !== null && queues.has(opening)) {
    visit(opening);
  }

  while (queues.size > 0) {
    const next = pickWorthMost(findNamed() ?? findDue());
    visit(listBases(next)[0] ?? next);
  }

  return stages;
}
