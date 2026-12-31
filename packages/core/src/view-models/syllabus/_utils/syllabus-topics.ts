import { toTopicKey } from "../../../library/exams/topic-key";
import { getWorkProgress, isWorkFinished } from "../../../plans/_utils/work-progress";
import { type NotPlannedReason, type SyllabusTopic } from "../syllabus-contract";
import { type KeyedChapter, chapterKeyOf, withoutKey } from "./syllabus-chapters";
import { type SyllabusInput, type SyllabusItem, type SyllabusSkill } from "./syllabus-input";

export function getNotPlannedReason({
  hasItems,
  hasSkills,
  known = false,
  pastBasics = false,
  skipped,
  skippedBase = false,
}: {
  hasItems: boolean;
  hasSkills: boolean;
  /** Every skill that teaches it is one the learner showed they know: practice keeps it in. */
  known?: boolean;
  /** Every skill they have yet to learn is one of a subject's basics the plan starts past. */
  pastBasics?: boolean;
  skipped: boolean;
  /** Every skill they have yet to learn is a base they chose to skip. */
  skippedBase?: boolean;
}): NotPlannedReason | null {
  if (skipped) {
    return "skipped";
  }

  if (!hasSkills) {
    return "missing";
  }

  if (hasItems || known) {
    return null;
  }

  if (skippedBase) {
    return "skippedBase";
  }

  return pastBasics ? "pastBasics" : "missing";
}

function getTopicStatus(items: readonly SyllabusItem[]): SyllabusTopic["status"] {
  const done = items.filter((item) => isWorkFinished(item.status)).length;

  if (items.every((item) => getWorkProgress(item.status) === "testedOut")) {
    return "known";
  }

  if (done === items.length) {
    return "studied";
  }

  return done > 0 ? "inProgress" : "toStudy";
}

type TopicSkills = ReadonlyMap<string, readonly SyllabusSkill[]>;

export function indexTopicSkills(skills: readonly SyllabusSkill[]): TopicSkills {
  const index = new Map<string, SyllabusSkill[]>();

  for (const skill of skills) {
    const keys = new Set(skill.topics.map((name) => toTopicKey(name)));

    for (const key of keys) {
      const matches = index.get(key);

      if (matches) {
        matches.push(skill);
      } else {
        index.set(key, [skill]);
      }
    }
  }

  return index;
}

/** Older notices may name no current topics. Extras alone don't establish coverage. */
export function namesAnyTopic(skills: TopicSkills, topics: readonly string[]): boolean {
  return topics.some((topic) => skills.get(toTopicKey(topic))?.some((skill) => !skill.extra));
}

/** The written test a subject is asked in, and whether the learner has answered it, or any of the exam's when it has none. */
export function readWrittenTest(part: string | null, practice: SyllabusInput["writtenPractice"]) {
  const tests = practice?.subjects ?? [];
  const test = tests.find(({ points }) => points.name === part);

  return { test, wrote: (test ? [test] : tests).some(({ answers }) => answers.length > 0) };
}

/** A written test's topics without those that only repeat one of its questions, which its page lists. */
export function withoutQuestions({
  test,
  topics,
}: Pick<ReturnType<typeof readWrittenTest>, "test"> & {
  topics: readonly string[];
}): readonly string[] {
  const questions = test?.tasks?.map(({ description }) => toTopicKey(description)) ?? [];
  return topics.filter((topic) => !questions.some((each) => each.includes(toTopicKey(topic))));
}

/** Claims status only for mapped topics; prefers the subject's own skills before other subjects. */
export function buildTopic({
  chapters,
  items,
  knownSkillIds,
  mapped,
  pastBasicsSkillIds,
  skills,
  skipped,
  skippedBaseIds = new Set(),
  topic,
  wrote,
}: {
  chapters: readonly KeyedChapter[];
  /** Fall back to all lessons only when another subject teaches the topic. */
  items: { all: readonly SyllabusItem[]; own: readonly SyllabusItem[] };
  knownSkillIds: ReadonlySet<string>;
  mapped: boolean;
  pastBasicsSkillIds: ReadonlySet<string>;
  /** Fall back to all skills only when this subject teaches none of the topic. */
  skills: { all: TopicSkills; own: ReadonlySet<SyllabusSkill> };
  skipped: boolean;
  skippedBaseIds?: ReadonlySet<string>;
  topic: string;
  /** The learner has answered the written test that asks it. */
  wrote: boolean;
}): Omit<SyllabusTopic, "frequency" | "heading"> {
  const empty = { chapters: [], name: topic };

  if (!mapped) {
    return { ...empty, notPlannedReason: null, status: null };
  }

  const matches = skills.all.get(toTopicKey(topic)) ?? [];
  const own = matches.filter((skill) => skills.own.has(skill));
  const teaching = own.length > 0 ? own : matches;
  const skillIds = new Set(teaching.map((skill) => skill.skillId));
  const lessons = own.length > 0 ? items.own : items.all;
  const taught = lessons.filter((item) => item.skillId && skillIds.has(item.skillId));

  // No lesson teaches it: writing an answer is what studies it.
  if (!skipped && teaching.length > 0 && teaching.every((skill) => skill.written)) {
    return { ...empty, notPlannedReason: null, status: wrote ? "studied" : "toStudy" };
  }

  const toLearn = teaching.filter((skill) => !knownSkillIds.has(skill.skillId));

  const reason = getNotPlannedReason({
    hasItems: taught.length > 0,
    hasSkills: teaching.length > 0,
    known: toLearn.length === 0,
    pastBasics: toLearn.every((skill) => pastBasicsSkillIds.has(skill.skillId)),
    skipped,
    skippedBase: toLearn.every((skill) => skippedBaseIds.has(skill.skillId)),
  });

  const studied = taught.filter((item) => isWorkFinished(item.status));

  // Removing a subject must not erase the lessons already studied within it.
  if (reason === "skipped" && studied.length > 0) {
    return {
      ...topicChapters({ chapters, items: studied }),
      name: topic,
      notPlannedReason: reason,
      status: getTopicStatus(studied),
    };
  }

  if (reason) {
    return { ...empty, notPlannedReason: reason, status: "notPlanned" };
  }

  // Known topics still require practice even when their lessons are skipped.
  if (taught.length === 0) {
    return { ...empty, notPlannedReason: null, status: "known" };
  }

  return {
    ...topicChapters({ chapters, items: taught }),
    name: topic,
    notPlannedReason: null,
    status: getTopicStatus(taught),
  };
}

function topicChapters({
  chapters,
  items,
}: {
  chapters: readonly KeyedChapter[];
  items: readonly SyllabusItem[];
}): Pick<SyllabusTopic, "chapters"> {
  const keys = new Set(items.map((item) => chapterKeyOf(item)));

  return {
    chapters: chapters
      .filter((chapter) => keys.has(chapter.key))
      .map((chapter) => withoutKey(chapter)),
  };
}

const ITEM_NUMBER = /^\s*(?<number>\d{1,3}(?:\.\d{1,3})*)\.?\s+\S/u;

function getTopicNumber(name: string): string | null {
  return ITEM_NUMBER.exec(name)?.groups?.number ?? null;
}

type BuiltTopic = ReturnType<typeof buildTopic>;

function getHeadingStatus(children: readonly BuiltTopic[]): SyllabusTopic["status"] {
  const planned = children.filter((child) => child.status !== "notPlanned");
  const isCovered = (child: BuiltTopic) => child.status === "studied" || child.status === "known";

  if (planned.every((child) => child.status === "known")) {
    return "known";
  }

  if (planned.every((child) => isCovered(child))) {
    return "studied";
  }

  return planned.some((child) => isCovered(child) || child.status === "inProgress")
    ? "inProgress"
    : "toStudy";
}

/** Unmapped headings inherit coverage from numbered descendants; headings with none planned retain their own status. */
export function withHeadingStatuses<TTopic extends BuiltTopic>(
  topics: readonly TTopic[],
): TTopic[] {
  const numbers = topics.map((topic) => getTopicNumber(topic.name));

  return topics.map((topic, index) => {
    const number = numbers[index];

    if (!number || topic.notPlannedReason !== "missing") {
      return topic;
    }

    const children = topics.filter((_, other) => numbers[other]?.startsWith(`${number}.`));

    if (!children.some((child) => child.status !== "notPlanned")) {
      return topic;
    }

    return { ...topic, notPlannedReason: null, status: getHeadingStatus(children) };
  });
}
