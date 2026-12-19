import { namesMatchAcrossSpellings } from "@zoonk/utils/name-words";
import { normalizeString } from "@zoonk/utils/string";

type ExamSubject = {
  /** For one of several subjects candidates pick from: no other skill builds on an option's. */
  choiceGroup?: string | null;
  /** How many of the choice's options each candidate takes; one when absent. */
  choiceTake?: number;
  /** The least each takes when candidates choose how many, up to `choiceTake`. */
  choiceFewest?: number;
  name: string;
  /** The options whose candidates alone sit it: like an option's, no other skill builds on its. */
  onlyFor?: string[];
  /**
   * What learners call a long-named subject ("Professional Ethics"): an area by it is this subject.
   */
  shortName?: string | null;
  group: string | null;
  questions: number | null;
  /** Share of the final score, 0 to 1. */
  weight: number | null;
  /** In the learner's language, in the notice's order. */
  topics: string[];
  topicGroups?: { name: string; share: number; topics: string[] }[];
  writtenTasks?: string[];
};

export type ExamOutline = {
  name: string;
  notes: string[];
  subjects: ExamSubject[];
  topicFrequency: { level: string; subject: string; topic: string }[];
  writtenTasks?: { description: string; section: string; subjects: string[] }[];
};

const PERCENT = 100;
const TOPIC_ID_PATTERN = /^S(?<subject>\d+)\.(?<topic>\d+)$/u;

export function hasWrittenOptions(outline?: ExamOutline): boolean {
  return Boolean(
    outline?.writtenTasks?.some((task) =>
      outline.subjects.some(({ choiceGroup, name }) => choiceGroup && task.subjects.includes(name)),
    ),
  );
}

function toTopicId({ subject, topic }: { subject: number; topic: number }): string {
  return `S${subject + 1}.${topic + 1}`;
}

function countTaken({ choiceFewest, choiceTake = 1 }: ExamSubject): string {
  if (choiceFewest !== undefined && choiceFewest < choiceTake) {
    return `from ${choiceFewest} to ${choiceTake} of its options, as they choose`;
  }

  return choiceTake > 1 ? `${choiceTake} of its options` : "only one option";
}

function describeChoice(subject: ExamSubject): string {
  return `an option of "${subject.choiceGroup}": each candidate takes ${countTaken(subject)}`;
}

function describeSubject({
  index,
  subject,
  taskList,
}: {
  index: number;
  subject: ExamSubject;
  taskList: boolean;
}): string {
  const details = [
    subject.group,
    subject.choiceGroup ? describeChoice(subject) : null,
    subject.onlyFor
      ? `only candidates of ${subject.onlyFor.map((name) => `"${name}"`).join(", ")} sit it`
      : null,
    subject.questions === null ? null : `${subject.questions} questions`,
    subject.weight === null ? null : `weight ${Math.round(subject.weight * PERCENT)}%`,
  ].filter(Boolean);

  const heading = `S${index + 1}. ${subject.name}${details.length > 0 ? ` (${details.join("; ")})` : ""}`;

  const topics = subject.topics.map(
    (topic, topicIndex) => `  ${toTopicId({ subject: index, topic: topicIndex })} ${topic}`,
  );

  const domains = (subject.topicGroups ?? []).map(({ name, share, topics: inDomain }) => {
    const ids = inDomain.flatMap((topic) => {
      const position = subject.topics.indexOf(topic);
      return position === -1 ? [] : [toTopicId({ subject: index, topic: position })];
    });

    return `  Domain: ${name} | ${Math.round(share * PERCENT)}% of this subject | ${ids.join(", ")}`;
  });

  return [
    heading,
    ...topics,
    ...domains,
    ...(taskList ? [] : (subject.writtenTasks ?? []).map((task) => `  Written task: ${task}`)),
  ].join("\n");
}

export function formatExamOutline(outline: ExamOutline): string {
  const tasks = outline.writtenTasks ?? [];

  const subjects = outline.subjects.map((subject, index) =>
    describeSubject({ index, subject, taskList: tasks.length > 0 }),
  );

  const written = tasks.map(
    ({ description, section, subjects: allowed }) =>
      `- ${section} | ${description}${allowed.length > 0 ? ` | Subjects: ${allowed.join(" / ")}` : ""}`,
  );

  const frequency = outline.topicFrequency.map(
    (topic) => `- ${topic.subject} / ${topic.topic}: ${topic.level}`,
  );

  return [
    `EXAM: ${outline.name}`,
    outline.notes.length > 0
      ? `NOTES:\n${outline.notes.map((note) => `- ${note}`).join("\n")}`
      : null,
    subjects.length > 0 ? `SUBJECTS:\n${subjects.join("\n")}` : null,
    written.length > 0 ? `WRITTEN_TASKS:\n${written.join("\n")}` : null,
    frequency.length > 0 ? `TOPIC_FREQUENCY:\n${frequency.join("\n")}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");
}

type TopicRef = { subject: number; topic: string };

function findTopic({ outline, value }: { outline: ExamOutline; value: string }): TopicRef | null {
  const [id = ""] = value
    .trim()
    .replace(/^[-*+•]\s+/u, "")
    .split(/\s/u, 1);

  const match = TOPIC_ID_PATTERN.exec(id)?.groups;

  if (match) {
    const subject = Number(match.subject) - 1;
    const topic = outline.subjects[subject]?.topics[Number(match.topic) - 1];
    return topic === undefined ? null : { subject, topic };
  }

  const wanted = normalizeString(value);

  return outline.subjects.reduce<TopicRef | null>((found, subject, index) => {
    const topic = subject.topics.find((item) => normalizeString(item) === wanted);
    return found ?? (topic === undefined ? null : { subject: index, topic });
  }, null);
}

function toComparable(text: string): string {
  return normalizeString(text)
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * A written task's line describes the task, its lines and points, so an area copied from it goes to
 * the subject that is that written test. A task an ordinary subject lists keeps an area of its own,
 * named by the model, since the plan schedules a written test by its area.
 */
function findWrittenTestByTask({ name, outline }: { name: string; outline: ExamOutline }): number {
  const wanted = toComparable(name);

  const listing = outline.subjects.flatMap((subject, index) =>
    isWrittenTestSubject(subject) &&
    (subject.writtenTasks ?? []).some((task) => toComparable(task) === wanted)
      ? [index]
      : [],
  );

  return listing.length === 1 ? (listing[0] ?? -1) : -1;
}

function findSubjectByName({ name, outline }: { name: string; outline: ExamOutline }) {
  const wanted = normalizeString(name);

  if (!wanted) {
    return -1;
  }

  const names = outline.subjects.map((subject) => normalizeString(subject.name));
  const exact = names.indexOf(wanted);

  if (exact !== -1) {
    return exact;
  }

  const short = outline.subjects.findIndex(
    (subject) => subject.shortName && normalizeString(subject.shortName) === wanted,
  );

  if (short !== -1) {
    return short;
  }

  const writtenTest = findWrittenTestByTask({ name, outline });

  if (writtenTest !== -1) {
    return writtenTest;
  }

  const partial = names.flatMap((subject, index) =>
    subject.includes(wanted) || wanted.includes(subject) ? [index] : [],
  );

  if (partial.length > 0) {
    return partial.length === 1 ? (partial[0] ?? -1) : -1;
  }

  const respelled = outline.subjects.flatMap((subject, index) =>
    namesMatchAcrossSpellings(name, subject.name) ? [index] : [],
  );

  return respelled.length === 1 ? (respelled[0] ?? -1) : -1;
}

function findMainSubject(refs: readonly TopicRef[]): number {
  const counts = refs.reduce(
    (total, ref) => total.set(ref.subject, (total.get(ref.subject) ?? 0) + 1),
    new Map<number, number>(),
  );

  return (
    [...counts]
      .toSorted(([subjectA, countA], [subjectB, countB]) => countB - countA || subjectA - subjectB)
      .map(([subject]) => subject)[0] ?? -1
  );
}

/**
 * Never on another option of a choice, or on a subject only some options sit: a learner may take
 * another and never study it.
 */
export function canBuildOn({
  area,
  outline,
  prerequisiteArea,
}: {
  area: string;
  outline: ExamOutline;
  prerequisiteArea: string;
}): boolean {
  const isOption = outline.subjects.some(
    (subject) => (subject.choiceGroup || subject.onlyFor) && subject.name === prerequisiteArea,
  );

  return !isOption || area === prerequisiteArea;
}

/**
 * Word for word, so the syllabus reads skills by plain equality. An area the notice doesn't have
 * (answer strategy) stays as written, with no topics.
 */
export function placeInExam({
  area,
  outline,
  topics,
}: {
  area: string;
  outline: ExamOutline;
  topics: readonly string[];
}): { area: string; topics: string[] } {
  const refs = topics.flatMap((value) => findTopic({ outline, value }) ?? []);
  const byTopics = findMainSubject(refs);
  const written = byTopics === -1 && findWrittenTaskArea({ area, outline });

  if (written && !outline.subjects.some((subject) => subject.name === written.area)) {
    return { area: written.area, topics: [] };
  }

  const subjectIndex =
    byTopics === -1
      ? findSubjectByName({ name: written ? written.area : area, outline })
      : byTopics;

  const subject = outline.subjects[subjectIndex];

  if (!subject) {
    return { area: area.trim(), topics: [] };
  }

  const own = new Set(refs.filter((ref) => ref.subject === subjectIndex).map((ref) => ref.topic));

  return { area: subject.name, topics: subject.topics.filter((topic) => own.has(topic)) };
}

export function findWrittenTaskArea({ area, outline }: { area: string; outline: ExamOutline }) {
  const wanted = toComparable(area);
  const tasks = outline.writtenTasks ?? [];
  const sections = tasks.filter((task) => toComparable(task.section) === wanted);

  const matches =
    sections.length > 0
      ? sections
      : tasks.filter((task) => toComparable(task.description) === wanted);

  const [first] = matches;

  return first && matches.every((task) => task.section === first.section)
    ? {
        area: first.section,
        subjects: first.subjects.filter((name) =>
          matches.every((task) => task.subjects.includes(name)),
        ),
      }
    : null;
}

const TOPIC_NUMBER_PATTERN = /^(?<number>\d+(?:\.\d+)*)[.)]?\s/u;

function getTopicNumber(topic: string): string | null {
  return TOPIC_NUMBER_PATTERN.exec(topic)?.groups?.number ?? null;
}

function isSubTopic({ parent, topic }: { parent: string; topic: string }): boolean {
  const parentNumber = getTopicNumber(parent);
  const number = getTopicNumber(topic);

  return parentNumber !== null && number !== null && number.startsWith(`${parentNumber}.`);
}

/**
 * An item split into numbered sub-items is taught through them, so only the sub-items are listed.
 */
export function findUncoveredTopics({
  outline,
  skills,
}: {
  outline: ExamOutline;
  skills: readonly { area: string | null; topics: readonly string[] }[];
}): { subject: string; topic: string }[] {
  return outline.subjects.flatMap((subject) => {
    const covered = new Set(
      skills.flatMap((skill) => (skill.area === subject.name ? skill.topics : [])),
    );

    const hasSubTopics = (topic: string) =>
      subject.topics.some((other) => isSubTopic({ parent: topic, topic: other }));

    return subject.topics
      .filter((topic) => !covered.has(topic) && !hasSubTopics(topic))
      .map((topic) => ({ subject: subject.name, topic }));
  });
}

export function isTopicId(value: string): boolean {
  return TOPIC_ID_PATTERN.test(value.trim());
}

export function getTopicId({
  outline,
  subject,
  topic,
}: {
  outline: ExamOutline;
  subject: string;
  topic: string;
}): string | null {
  const subjectIndex = outline.subjects.findIndex((item) => item.name === subject);
  const topicIndex = outline.subjects[subjectIndex]?.topics.indexOf(topic) ?? -1;

  return topicIndex === -1 ? null : toTopicId({ subject: subjectIndex, topic: topicIndex });
}

/** How a Portuguese notice names a test answered in writing: discursive, essay, legal brief. */
const WRITTEN_TEST = /discursiv|reda[cç][aã]o|pe[cç]a t[eé]cnica/iu;

/**
 * Every candidate sits it and it's scored apart, so a plan short on time keeps its skills whole.
 */
export function isWrittenTestSubject(subject: Pick<ExamSubject, "group" | "name">): boolean {
  return WRITTEN_TEST.test(`${subject.name} ${subject.group ?? ""}`);
}
