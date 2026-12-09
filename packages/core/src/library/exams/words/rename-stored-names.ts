import { isJsonObject } from "@zoonk/utils/json";
import { formatExamName } from "../../../exams/exam-name";
import { type ExamText, mapWritingSheet } from "./exam-text";
import { type ExamWords } from "./exam-words";
import { listSharedPapers, toWrittenPartText } from "./written-part-word";

/** An exam's names as plans stored them, by the name each now has. */
type Names = ReadonlyMap<string, string>;

/**
 * Before it had a wording of its own, a written part was stored under its paper's name, which the
 * paper's objective questions keep: `written` renames it only where a record means that part, and
 * `areas` where a name is a plan's group, which a paper's is only for its written part.
 */
function writtenPartRenames({
  after,
  before,
  exam,
  names,
}: {
  after: ExamWords;
  before: ExamWords;
  exam: ExamText;
  names: Names;
}): { areas: Names; written: Names } {
  const written = new Map(
    listSharedPapers(exam.structure).flatMap((paper) => {
      const text = toWrittenPartText(paper);
      const next = after[text];
      const prior = before[text] ?? before[paper] ?? paper;

      return next && next !== prior ? [[prior, next] as const] : [];
    }),
  );

  const otherNames = new Set(
    exam.structure.subjects
      .flatMap(({ choiceGroup, name, shortName }) => [choiceGroup, name, shortName])
      .flatMap((text) => (text ? [before[text] ?? text] : [])),
  );

  const groups = [...written].filter(([prior]) => !otherNames.has(prior));
  return { areas: new Map([...names, ...groups]), written };
}

export function examRenames({
  exam,
  before,
  after,
}: {
  exam: ExamText;
  before: ExamWords;
  after: ExamWords;
}) {
  const prior = (text: string) => (Object.hasOwn(before, text) ? (before[text] ?? text) : text);
  const next = (text: string) => (Object.hasOwn(after, text) ? (after[text] ?? text) : text);

  const changes = (texts: readonly string[]) =>
    new Map(
      texts.filter((text) => prior(text) !== next(text)).map((text) => [prior(text), next(text)]),
    );

  const names = changes(Object.keys(after));

  const resultName = (word: (text: string) => string) =>
    formatExamName({ name: word(exam.name), role: exam.role && word(exam.role) });

  const result = new Map([
    [prior(exam.name), next(exam.name)],
    [resultName(prior), resultName(next)],
  ]);

  const topics = new Map<string, Names>();

  for (const subject of exam.structure.subjects) {
    const words = changes([
      ...subject.topics,
      ...(subject.matrix ?? []),
      ...(subject.topicGroups ?? []).flatMap((group) => [group.name, ...group.topics]),
    ]);

    for (const label of [subject.name, subject.shortName]) {
      if (label) {
        topics.set(prior(label), words);
      }
    }
  }

  const byOldTopic = Map.groupBy(
    exam.structure.subjects
      .flatMap((subject) => subject.topics)
      .map((text) => ({ after: next(text), before: prior(text) })),
    (pair) => pair.before,
  );

  const unambiguous = new Map(
    [...byOldTopic].flatMap(([old, entries]) => {
      const [first] = entries;

      return first && entries.every((entry) => entry.after === first.after)
        ? [[old, first.after] as const]
        : [];
    }),
  );

  topics.set("", unambiguous);
  return { ...writtenPartRenames({ after, before, exam, names }), names, result, topics };
}

export type ExamRenames = ReturnType<typeof examRenames>;

export type PartNames = Pick<ExamRenames, "names" | "written">;

type Json = Record<string, unknown>;

const GRAPH_SKILL_LISTS = ["skills", "optionSkills", "extraSkills"] as const;

const SETTING_NAME_LISTS = [
  "examSubjects",
  "focusAreas",
  "pastBasicsAreas",
  "reducedAreas",
  "skippedAreas",
] as const;

export function renameText(value: unknown, names: Names): unknown {
  return typeof value === "string" ? (names.get(value) ?? value) : value;
}

export function renameList(value: unknown, names: Names): unknown {
  return Array.isArray(value) ? value.map((item: unknown) => renameText(item, names)) : value;
}

/** Rewrites only the keys a record has, so a rename adds nothing to what was stored. */
function renameKeys({
  change,
  keys,
  record,
}: {
  change: (value: unknown) => unknown;
  keys: readonly string[];
  record: Json;
}): Json {
  const changed = new Map<string, unknown>(
    keys.flatMap((key) => (key in record ? [[key, change(record[key])] as const] : [])),
  );

  return { ...record, ...Object.fromEntries(changed) };
}

function renameEach(value: unknown, change: (record: Json) => Json): unknown {
  return Array.isArray(value)
    ? value.map((item: unknown) => (isJsonObject(item) ? change(item) : item))
    : value;
}

function renameRecord(value: unknown, change: (record: Json) => Json): unknown {
  return isJsonObject(value) ? change(value) : value;
}

function renameSkill(skill: Json, { areas, topics }: Pick<ExamRenames, "areas" | "topics">): Json {
  const subject = skill.subject ?? skill.area;
  const scoped = topics.get(typeof subject === "string" ? subject : "") ?? topics.get("");

  const named = renameKeys({
    change: (value) => renameText(value, areas),
    keys: ["area", "subject"],
    record: skill,
  });

  const withTopics = renameKeys({
    change: (value) => (scoped ? renameList(value, scoped) : value),
    keys: ["topics"],
    record: named,
  });

  return renameKeys({
    change: (domain) =>
      isJsonObject(domain)
        ? renameKeys({
            change: (value) => (scoped ? renameText(value, scoped) : value),
            keys: ["name"],
            record: domain,
          })
        : domain,
    keys: ["domain"],
    record: withTopics,
  });
}

/**
 * A plan graph, or an exam's shared one, with each area, subject, topic and syllabus heading under
 * its new name: taken, set-aside and extra skills alike.
 */
export function renameGraphNames(
  graph: unknown,
  names: Pick<ExamRenames, "areas" | "topics">,
): unknown {
  return isJsonObject(graph)
    ? renameKeys({
        change: (skills) => renameEach(skills, (skill) => renameSkill(skill, names)),
        keys: GRAPH_SKILL_LISTS,
        record: graph,
      })
    : graph;
}

function renameChoice(choice: Json, names: Names): Json {
  const grouped = renameKeys({
    change: (value) => renameText(value, names),
    keys: ["group"],
    record: choice,
  });

  return renameKeys({
    change: (value) => renameList(value, names),
    keys: ["subjects"],
    record: grouped,
  });
}

/** A plan's settings with its picks and its focused, skipped and reduced areas renamed. */
export function renameSettingNames(settings: unknown, names: Names): unknown {
  if (!isJsonObject(settings)) {
    return settings;
  }

  const listed = renameKeys({
    change: (value) => renameList(value, names),
    keys: SETTING_NAME_LISTS,
    record: settings,
  });

  const picked = renameKeys({
    change: (choices) => renameEach(choices, (choice) => renameChoice(choice, names)),
    keys: ["examChoices"],
    record: listed,
  });

  const focused = renameKeys({
    change: (parts) =>
      renameEach(parts, (part) =>
        renameKeys({ change: (value) => renameText(value, names), keys: ["area"], record: part }),
      ),
    keys: ["focusParts"],
    record: picked,
  });

  return renameKeys({
    change: (schedule) => renameEach(schedule, (entry) => renameScheduledWriting(entry, names)),
    keys: ["writingSchedule"],
    record: focused,
  });
}

/** A title can join several names, as a written test that takes two parts. */
export function renameJoined(value: unknown, names: Names): unknown {
  return typeof value === "string"
    ? value
        .split(" / ")
        .map((part) => names.get(part) ?? part)
        .join(" / ")
    : value;
}

function renameTitle(record: Json, names: Names): Json {
  return renameKeys({ change: (title) => renameJoined(title, names), keys: ["title"], record });
}

function renameScheduledWriting(entry: Json, names: Names): Json {
  return renameKeys({
    change: (tasks) => renameEach(tasks, (task) => renameTitle(task, names)),
    keys: ["tasks"],
    record: renameKeys({
      change: (test) => renameRecord(test, (written) => renameTitle(written, names)),
      keys: ["test"],
      record: entry,
    }),
  });
}

function renameCriteria(record: Json, key: string, names: Names): Json {
  return renameKeys({
    change: (criteria) =>
      renameEach(criteria, (criterion) =>
        renameKeys({ change: (value) => renameText(value, names), keys: [key], record: criterion }),
      ),
    keys: ["criteria"],
    record,
  });
}

function renameWritingPlacement(writing: Json, { names, written }: PartNames): Json {
  const named = renameKeys({
    change: (value) => renameText(value, names),
    keys: ["subject"],
    record: renameKeys({
      change: (part) => renameText(part, new Map([...names, ...written])),
      keys: ["part"],
      record: writing,
    }),
  });

  return renameKeys({
    change: (value) =>
      Array.isArray(value) && value.every((subject) => typeof subject === "string")
        ? value.map((subject) => names.get(subject) ?? subject).toSorted()
        : value,
    keys: ["chosenSubjects"],
    record: named,
  });
}

export function renameWritingNames(content: unknown, { names, written }: PartNames): unknown {
  return renameRecord(content, (item) => {
    const withRubric = renameKeys({
      change: (rubric) =>
        renameEach(rubric, (entry) =>
          renameKeys({
            change: (value) => renameText(value, names),
            keys: ["criterion", "description"],
            record: entry,
          }),
        ),
      keys: ["rubric"],
      record: item,
    });

    return renameKeys({
      change: (value) =>
        renameRecord(value, (writing) =>
          renameKeys({
            change: (grading) =>
              renameRecord(grading, (sheet) =>
                mapWritingSheet(sheet, ({ text }) => names.get(text) ?? text),
              ),
            keys: ["grading"],
            record: renameCriteria(
              renameWritingPlacement(writing, { names, written }),
              "name",
              names,
            ),
          }),
        ),
      keys: ["writing"],
      record: withRubric,
    });
  });
}
