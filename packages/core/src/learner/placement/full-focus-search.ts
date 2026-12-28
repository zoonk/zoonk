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

export type FullTestAnswer = { correct: boolean; skillId: string };

type FullTest = {
  answers: readonly FullTestAnswer[];
  /** A test on the learner's own material: only a topic's own answers settle it. */
  everyTopic: boolean;
  graph: SkillGraph;
  /** In plan order. */
  topics: readonly FullTestTopic[];
};

function readAnswers(answers: readonly FullTestAnswer[]) {
  return {
    missed: new Set(answers.filter((answer) => !answer.correct).map((answer) => answer.skillId)),
    right: Map.groupBy(
      answers.filter((answer) => answer.correct),
      (answer) => answer.skillId,
    ),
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

/** The topics whose lessons the plan can leave out until practice says otherwise. */
export function listShownTopicIds(test: FullTest): string[] {
  const { missed, right } = readAnswers(test.answers);

  const shown = test.topics.filter(
    (topic) => !missed.has(topic.id) && (right.get(topic.id)?.length ?? 0) >= ANSWERS_PER_TOPIC,
  );

  return [
    ...new Set(
      shown.flatMap((topic) => [
        topic.id,
        ...readBasics({ ...test, topic }).shown.map((basic) => basic.id),
      ]),
    ),
  ];
}

function listClosedSubjects({ answers, everyTopic, topics }: FullTest): Set<string> {
  const { missed, right } = readAnswers(answers);

  const closed = [...Map.groupBy(topics, (topic) => topic.subject)].filter(
    ([, own]) =>
      own.filter((topic) => missed.has(topic.id)).length >= OPENING_MISSES &&
      !own.some((topic) => right.has(topic.id)),
  );

  return new Set(everyTopic ? [] : closed.map(([subject]) => subject));
}

/** Topics the sitting can still open, the ones with the most lessons to gain first. */
export function listOpenTopics(test: FullTest): FullTestTopic[] {
  const { missed, right } = readAnswers(test.answers);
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
        !right.has(topic.id) &&
        !closed.has(topic.subject),
    )
    .map((topic) => ({ gain: gain(topic), topic }))
    .toSorted((a, b) => b.gain - a.gain)
    .map(({ topic }) => topic);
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
  isAskable: (topic: FullTestTopic) => boolean;
  shares: ReadonlyMap<string, number>;
};

/** The topic to ask now: the one just answered right until it's shown, then the next subject's best. */
export function chooseFullTestTopic({ isAskable, shares, ...test }: NextInput): string | null {
  const { missed, right } = readAnswers(test.answers);
  const last = test.topics.find((topic) => topic.id === test.answers.at(-1)?.skillId);

  if (
    last &&
    last.questions > 0 &&
    !missed.has(last.id) &&
    (right.get(last.id)?.length ?? 0) < ANSWERS_PER_TOPIC
  ) {
    return last.id;
  }

  const open = listOpenTopics(test).filter((topic) => isAskable(topic));
  const subject = pickSubject({ answers: test.answers, open, shares, topics: test.topics });

  return open.find((topic) => topic.subject === subject)?.id ?? null;
}

/** The topics a sitting of `questions` would reach if every answer were right. */
export function listFullTestTopics({
  questions,
  shares,
  ...test
}: FullTest & { questions: number; shares: ReadonlyMap<string, number> }): string[] {
  const reach = (picked: readonly string[]): string[] => {
    if (picked.length * ANSWERS_PER_TOPIC >= questions) {
      return [...picked];
    }

    const answers = picked.flatMap((skillId) =>
      Array.from({ length: ANSWERS_PER_TOPIC }, () => ({ correct: true, skillId })),
    );

    const next = chooseFullTestTopic({ ...test, answers, isAskable: () => true, shares });
    return next ? reach([...picked, next]) : [...picked];
  };

  return reach([]);
}
