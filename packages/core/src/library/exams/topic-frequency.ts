import { MS_PER_DAY } from "@zoonk/utils/date";
import { normalizeString } from "@zoonk/utils/string";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { namesMatch } from "../../exams/_utils/name-match";
import { type ExamStructure, type TopicFrequency } from "./blueprint-contract";
import { toStems, toTopicKey } from "./topic-key";

type Subject = ExamStructure["subjects"][number];

export type TopicLevel = {
  level: TopicFrequency[number]["level"];
  /** What the exam's board asks in its other exams, where nobody counted this one's papers. */
  scope?: "board";
  subject: string;
  topic: string;
};

export type TopicFrequencySource = { basis: string; title: string | null; url: string };

const MIN_RANKED_TOPICS = 4;

const MIN_RATED_SHARE = 1 / 3;

const RETRY_AFTER_DAYS = 30;

function findSubject({ name, structure }: { name: string; structure: ExamStructure }) {
  const wanted = normalizeString(name);

  const exact = structure.subjects.find(
    (subject) =>
      normalizeString(subject.name) === wanted ||
      (subject.shortName && normalizeString(subject.shortName) === wanted),
  );

  const matching = structure.subjects.filter(
    (subject) =>
      namesMatch(subject.name, name) || (subject.shortName && namesMatch(subject.shortName, name)),
  );

  return exact ?? (matching.length === 1 ? matching[0] : undefined);
}

function sharesStems({ name, topic }: { name: string; topic: string }): boolean {
  const wanted = toStems(name);
  const own = new Set(toStems(topic));

  return wanted.length > 0 && wanted.every((stem) => own.has(stem));
}

function findTopic({ subject, topic }: { subject: Subject; topic: string }): string | null {
  const wanted = toTopicKey(topic);
  const exact = subject.topics.find((item) => toTopicKey(item) === wanted);

  if (exact !== undefined || !wanted) {
    return exact ?? null;
  }

  const containing = subject.topics.filter((item) => {
    const key = toTopicKey(item);
    return key.includes(wanted) || wanted.includes(key);
  });

  const found =
    containing.length > 0
      ? containing
      : subject.topics.filter((item) => sharesStems({ name: topic, topic: item }));

  return found.length === 1 ? (found[0] ?? null) : null;
}

function toLevelKey(level: Pick<TopicLevel, "subject" | "topic">): string {
  return `${normalizeString(level.subject)}|${toTopicKey(level.topic)}`;
}

/** The levels this exam's own papers or notice gave, which are the ones a screen may show. */
export function listOwnTopicLevels(input: Parameters<typeof listTopicLevels>[0]): TopicLevel[] {
  return listTopicLevels(input).filter((level) => !level.scope);
}

export function listTopicLevels({
  structure,
  topicFrequency,
}: {
  structure: ExamStructure;
  topicFrequency: TopicFrequency;
}): TopicLevel[] {
  const subjects = structure.pastTopicFrequency?.subjects ?? [];

  // This exam's own papers say more about it than its board's other exams, so they come first.
  const lookedUp = [
    ...subjects.filter((subject) => !subject.scope),
    ...subjects.filter((subject) => subject.scope),
  ].flatMap(({ name, scope, topics }) =>
    topics.map(({ level, topic }): TopicLevel => ({
      level,
      ...(scope && { scope }),
      subject: name,
      topic,
    })),
  );

  const levels = [...topicFrequency, ...lookedUp].flatMap((entry: TopicLevel): TopicLevel[] => {
    const { level, scope } = entry;
    const subject = findSubject({ name: entry.subject, structure });
    const topic = subject ? findTopic({ subject, topic: entry.topic }) : null;

    return subject && topic
      ? [{ level, ...(scope && { scope }), subject: subject.name, topic }]
      : [];
  });

  return uniqueBy(levels, (level) => toLevelKey(level));
}

function isRecent({ checkedAt, now }: { checkedAt?: string | null; now: Date }): boolean {
  return checkedAt
    ? now.getTime() - new Date(checkedAt).getTime() < RETRY_AFTER_DAYS * MS_PER_DAY
    : false;
}

/** The subjects whose topics nobody ranked: by this exam's own papers, or with `board` by its board's too. */
function listUnratedSubjects({
  board = false,
  structure,
  topicFrequency,
}: {
  board?: boolean;
  structure: ExamStructure;
  topicFrequency: TopicFrequency;
}): Subject[] {
  const listLevels = board ? listTopicLevels : listOwnTopicLevels;
  const levels = listLevels({ structure, topicFrequency });

  return structure.subjects.filter((subject) => {
    const rated = levels.filter((level) => level.subject === subject.name).length;

    return (
      subject.topics.length >= MIN_RANKED_TOPICS && rated < subject.topics.length * MIN_RATED_SHARE
    );
  });
}

/**
 * The subjects to look up now: in this exam's own papers, and in what its board asks elsewhere. Each
 * waits a month after its own last lookup, since an exam can have had one and never the other.
 */
export function listSubjectsToLookUp({
  now,
  structure,
  topicFrequency,
}: {
  now: Date;
  structure: ExamStructure;
  topicFrequency: TopicFrequency;
}): { board: Subject[]; own: Subject[] } {
  const { boardCheckedAt, checkedAt } = structure.pastTopicFrequency ?? {};

  return {
    board: isRecent({ checkedAt: boardCheckedAt, now })
      ? []
      : listUnratedSubjects({ board: true, structure, topicFrequency }),
    own: isRecent({ checkedAt, now }) ? [] : listUnratedSubjects({ structure, topicFrequency }),
  };
}

export function getTopicFrequencySource({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: Pick<Subject, "name">;
}): TopicFrequencySource | null {
  const found = structure.pastTopicFrequency?.subjects.find(
    (entry) => !entry.scope && findSubject({ name: entry.name, structure })?.name === subject.name,
  );

  return found && found.topics.length > 0
    ? { basis: found.basis, title: found.source.title, url: found.source.url }
    : null;
}
