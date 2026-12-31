import { type SkillGraph, collectRelated } from "./placement-graph";

/** Two answers a guess rarely gets right, as the course test asks before it skips a topic. */
export const ANSWERS_PER_TOPIC = 2;

/** A topic built on a missed one is rarely known. */
const SHAKY_BASICS = 0.2;

/** A subject whose first answers are all misses is one to study, so the test moves on. */
const OPENING_MISSES = 3;

export type FullTestTopic = {
  /** 0 to 1, from the learner's own answers on it and the level they gave. */
  belief: number;
  id: string;
  /** Lessons still to do on it; 0 once the plan has none left. */
  lessons: number;
  /** Missed before this sitting: `today` in any answer, `before` in the last one. */
  missed: "before" | "today" | null;
  /** Unseen questions a guess rarely gets right. */
  questions: number;
  subject: string;
};

type FullTestAnswer = { correct: boolean; skillId: string };

type FullTest = {
  answers: readonly FullTestAnswer[];
  /** A test on the learner's own material: only a topic's own answers settle it. */
  everyTopic: boolean;
  graph: SkillGraph;
  /** In plan order. */
  topics: readonly FullTestTopic[];
};

function readAnswers(answers: readonly FullTestAnswer[]) {
  const right = Map.groupBy(
    answers.filter((answer) => answer.correct),
    (answer) => answer.skillId,
  );

  return {
    missed: new Set(answers.filter((answer) => !answer.correct).map((answer) => answer.skillId)),
    rightOn: (skillId: string) => right.get(skillId)?.length ?? 0,
  };
}

/** What a topic builds on in its own subject: right answers on it also show the basics never missed. */
function readBasics({
  answers,
  everyTopic,
  graph,
  topic,
  topics,
}: FullTest & { topic: FullTestTopic }) {
  if (everyTopic) {
    return { shaky: false, shown: [] };
  }

  const { missed } = readAnswers(answers);
  const related = collectRelated({ direction: "prerequisites", graph, skillId: topic.id });

  const basics = topics.filter((other) => related.has(other.id) && other.subject === topic.subject);

  const shown = basics.filter((basic) => !basic.missed && !missed.has(basic.id));
  return { shaky: shown.length < basics.length, shown };
}

/** `proven`: by their own answers. `inferred`: only by a topic that builds on them. */
function readShown(test: FullTest) {
  const { missed, rightOn } = readAnswers(test.answers);

  const proven = test.topics.filter(
    (topic) => !missed.has(topic.id) && rightOn(topic.id) >= ANSWERS_PER_TOPIC,
  );

  const provenIds = new Set(proven.map((topic) => topic.id));
  const basics = proven.flatMap((topic) => readBasics({ ...test, topic }).shown);
  const inferred = new Set(basics.filter((basic) => !provenIds.has(basic.id)));

  return { inferred: [...inferred], proven };
}

/** The topics whose lessons the plan can leave out until practice says otherwise. */
export function listShownTopicIds(test: FullTest): string[] {
  const { inferred, proven } = readShown(test);
  return [...proven, ...inferred].map((topic) => topic.id);
}

function listClosedSubjects({ answers, everyTopic, topics }: FullTest): Set<string> {
  const { missed, rightOn } = readAnswers(answers);

  const closed = [...Map.groupBy(topics, (topic) => topic.subject)].filter(
    ([, own]) =>
      own.filter((topic) => missed.has(topic.id)).length >= OPENING_MISSES &&
      !own.some((topic) => rightOn(topic.id) > 0),
  );

  return new Set(everyTopic ? [] : closed.map(([subject]) => subject));
}

/** Topics nothing shows yet, the ones with the most lessons to gain first. */
export function listOpenTopics(test: FullTest): FullTestTopic[] {
  const { missed, rightOn } = readAnswers(test.answers);
  const shown = new Set(listShownTopicIds(test));
  const closed = listClosedSubjects(test);

  const gain = (topic: FullTestTopic) => {
    const basics = readBasics({ ...test, topic });

    const lessons = [topic, ...basics.shown.filter((basic) => !shown.has(basic.id))].reduce(
      (sum, covered) => sum + covered.lessons,
      0,
    );

    return lessons * topic.belief * (basics.shaky ? SHAKY_BASICS : 1);
  };

  return test.topics
    .filter(
      (topic) =>
        topic.lessons > 0 &&
        topic.missed !== "today" &&
        !shown.has(topic.id) &&
        !missed.has(topic.id) &&
        rightOn(topic.id) === 0 &&
        !closed.has(topic.subject),
    )
    .map((topic) => ({ gain: gain(topic), topic }))
    .toSorted((a, b) => b.gain - a.gain)
    .map(({ topic }) => topic);
}

/** What the test asks about, in order; `needs` is how many questions the topic still takes. */
function listSteps(test: FullTest): { needs: number; topics: FullTestTopic[] }[] {
  const { missed, rightOn } = readAnswers(test.answers);
  const { inferred } = readShown(test);
  const inferredIds = new Set(inferred.map((topic) => topic.id));

  const halfway = test.topics.filter(
    (topic) =>
      !missed.has(topic.id) &&
      !inferredIds.has(topic.id) &&
      rightOn(topic.id) > 0 &&
      rightOn(topic.id) < ANSWERS_PER_TOPIC,
  );

  const unchecked = inferred
    .filter((topic) => topic.lessons > 0 && rightOn(topic.id) === 0)
    .toSorted((a, b) => b.lessons - a.lessons);

  return [
    { needs: 1, topics: halfway },
    { needs: ANSWERS_PER_TOPIC, topics: listOpenTopics(test) },
    // Questions left over check what was only inferred, so a miss keeps those lessons.
    { needs: 1, topics: unchecked },
  ];
}

/** Topics an answer still counts for, whichever of them the test would ask now. */
export function listAnswerableTopicIds(test: FullTest): string[] {
  return listSteps(test).flatMap((step) => step.topics.map((topic) => topic.id));
}

/** Subjects take turns by their share of the exam, each asked once before any again. */
function pickSubject({
  answers,
  open,
  shares,
  topics,
}: Pick<FullTest, "answers" | "topics"> & {
  open: readonly FullTestTopic[];
  shares: ReadonlyMap<string, number>;
}): string | null {
  const subjectOf = new Map(topics.map((topic) => [topic.id, topic.subject]));
  const asked = Map.groupBy(answers, (answer) => subjectOf.get(answer.skillId) ?? "");
  const countOf = (subject: string) => asked.get(subject)?.length ?? 0;
  const shareOf = (subject: string) => shares.get(subject) || Number.EPSILON;

  return (
    [...new Set(open.map((topic) => topic.subject))].toSorted(
      (a, b) =>
        Math.min(countOf(a), 1) - Math.min(countOf(b), 1) ||
        countOf(a) / shareOf(a) - countOf(b) / shareOf(b) ||
        shareOf(b) - shareOf(a),
    )[0] ?? null
  );
}

type NextInput = FullTest & {
  /** `needs`: how many unseen questions the topic takes from here. */
  isAskable: (topic: FullTestTopic, needs: number) => boolean;
  shares: ReadonlyMap<string, number>;
};

/** The topic to ask now: one answered right once, then the next subject's best, then the inferred. */
export function chooseFullTestTopic({ isAskable, shares, ...test }: NextInput): string | null {
  for (const { needs, topics } of listSteps(test)) {
    const open = topics.filter((topic) => isAskable(topic, needs));
    const subject = pickSubject({ answers: test.answers, open, shares, topics: test.topics });
    const next = open.find((topic) => topic.subject === subject);

    if (next) {
      return next.id;
    }
  }

  return null;
}

/**
 * The topics a sitting of `questions` can reach: every answer right, and each subject's first ones
 * for a learner who misses them.
 */
export function listFullTestTopics({
  questions,
  shares,
  ...test
}: FullTest & { questions: number; shares: ReadonlyMap<string, number> }): string[] {
  const reach = (answers: readonly FullTestAnswer[]): string[] => {
    const next =
      answers.length < questions
        ? chooseFullTestTopic({ ...test, answers, isAskable: () => true, shares })
        : null;

    return next
      ? reach([...answers, { correct: true, skillId: next }])
      : answers.map((answer) => answer.skillId);
  };

  const openings = [
    ...Map.groupBy(listOpenTopics(test), (topic) => topic.subject).values(),
  ].flatMap((topics) => topics.slice(0, OPENING_MISSES).map((topic) => topic.id));

  return [...new Set([...reach([]), ...openings])];
}
