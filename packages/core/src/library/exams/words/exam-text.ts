import { isJsonObject } from "@zoonk/utils/json";
import {
  type BlueprintContent,
  type ExamDate,
  type ExamEdition,
  type ExamStructure,
  type TopicFrequency,
} from "../blueprint-contract";
import { listSharedPapers, listTaskTexts, toWrittenPartWord } from "./written-part-word";

/** What a string of an exam's record is, so a translator knows how a candidate would say it. */
const EXAM_WORD_KINDS = [
  "examName",
  "role",
  "subject",
  "shortName",
  "group",
  "choiceGroup",
  "topicHeading",
  "topic",
  "section",
  "writtenPart",
  "session",
  "part",
  "scale",
  "task",
  "criterion",
  "criterionPart",
  "award",
  "gradingRule",
  "format",
  "order",
  "basis",
  "rule",
  "tools",
  "scoringNote",
  "dateLabel",
  "changeNotice",
  "cutoffCaption",
] as const;

export type ExamWordKind = (typeof EXAM_WORD_KINDS)[number];

/**
 * `asks` is what a written section asks of the candidate, so a name that only numbers it can say.
 * `sameAs` is the text whose wording this one takes, so nobody has to write it.
 */
export type ExamWord = {
  asks?: readonly string[];
  kind: ExamWordKind;
  sameAs?: string;
  text: string;
};

/** An exam's record as its documents word it, or the same record in a learner's language. */
export type ExamText = BlueprintContent & {
  name: string;
  role: string | null;
  captions?: readonly ExamWord[];
};

/** Null leaves a name as the documents word it and leaves a sentence out. */
export type SayExamWord = (word: ExamWord) => string | null;

type Subject = ExamStructure["subjects"][number];
type Mock = NonNullable<ExamStructure["mock"]>;
type Section = Mock["sections"][number];
type Scoring = Mock["scoring"];

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function toNamer(say: SayExamWord) {
  return (kind: ExamWordKind) =>
    <Value extends string | null | undefined>(value: Value): Value | string =>
      isText(value) ? (say({ kind, text: value }) ?? value) : value;
}

type Namer = ReturnType<typeof toNamer>;

type Rewrites<Row> = { [Key in keyof Row]?: (value: NonNullable<Row[Key]>) => Row[Key] };

/** Rewrites only the fields a record has, so an absent field stays absent. */
function rewrite<Row extends object>(row: Row, fields: Rewrites<Row>): Row {
  const changed = Object.keys(fields).flatMap((key) => {
    const value: unknown = Reflect.get(row, key);
    const change: unknown = Reflect.get(fields, key);

    if (value === undefined || value === null || typeof change !== "function") {
      return [];
    }

    const next: unknown = Reflect.apply(change, null, [value]);
    return [[key, next] as const];
  });

  return { ...row, ...Object.fromEntries(changed) };
}

function mapSubject(subject: Subject, name: Namer): Subject {
  const topic = name("topic");

  return rewrite(subject, {
    choiceGroup: name("choiceGroup"),
    group: name("group"),
    matrix: (lines) => lines.map((line) => topic(line)),
    name: name("subject"),
    onlyFor: (options) => options.map((option) => name("subject")(option)),
    otherGroups: (groups) => groups.map((group) => name("group")(group)),
    partNumbers: (entries) =>
      entries.map((entry) => ({ ...entry, part: name("group")(entry.part) })),
    partOf: name("subject"),
    partShares: (entries) =>
      entries.map((entry) => ({ ...entry, part: name("group")(entry.part) })),
    shortName: name("shortName"),
    topicGroups: (groups) =>
      groups.map((group) => ({
        ...group,
        name: name("topicHeading")(group.name),
        topics: group.topics.map((item) => topic(item)),
      })),
    topics: (topics) => topics.map((item) => topic(item)),
  });
}

const SHEET_FIELDS: ReadonlyMap<string, ExamWordKind> = new Map([
  ["criteria", "criterion"],
  ["awards", "award"],
  ["parts", "criterionPart"],
  ...["combination", "conventions", "language", "limits", "rounding", "zeroing"].map(
    (key) => [key, "gradingRule"] as const,
  ),
]);

/** Both an exam task and its stored writing item carry this sheet, including older partial sheets. */
export function mapWritingSheet<Row extends object>(sheet: Row, say: SayExamWord): Row {
  const entry = (value: unknown, kind: ExamWordKind): unknown => {
    if (Array.isArray(value)) {
      return value.map((item: unknown) => entry(item, kind));
    }

    if (!isJsonObject(value)) {
      return value;
    }

    const nested = kind === "criterion" ? mapWritingSheet(value, say) : value;
    const text = value.text;
    return isText(text) ? { ...nested, text: say({ kind, text }) ?? text } : nested;
  };

  const fields = Object.entries(sheet).flatMap(([key, value]): [string, unknown][] => {
    const kind = SHEET_FIELDS.get(key);
    return kind ? [[key, entry(value, kind)]] : [];
  });

  return { ...sheet, ...Object.fromEntries(fields) };
}

function mapSection({
  name,
  say,
  section,
  structure,
}: {
  name: Namer;
  say: SayExamWord;
  section: Section;
  structure: ExamStructure;
}): Section {
  const isWritten = section.kind === "written";
  const sharesName = isWritten && listSharedPapers(structure).includes(section.name);
  const ownName = sharesName ? say(toWrittenPartWord({ paper: section.name, structure })) : null;
  const asks = isWritten && !sharesName ? listTaskTexts(section) : [];

  const worded = rewrite(section, {
    name: (text) =>
      isText(text)
        ? (say({ kind: "section", text, ...(asks.length > 0 && { asks }) }) ?? text)
        : text,
    session: name("session"),
    tasks: (tasks) =>
      tasks.map((task) =>
        rewrite(task, {
          description: name("task"),
          grading: (sheet) => mapWritingSheet(sheet, say),
          subjects: (subjects) => subjects.map((subject) => name("subject")(subject)),
        }),
      ),
    tools: (tools) => (isText(tools) ? say({ kind: "tools", text: tools }) : tools),
  });

  return ownName ? { ...worded, ownName } : worded;
}

function mapScoring({
  name,
  say,
  scoring,
}: {
  name: Namer;
  say: SayExamWord;
  scoring: Scoring;
}): Scoring {
  const part = name("part");

  return rewrite(scoring, {
    description: (note) => (isText(note) ? (say({ kind: "scoringNote", text: note }) ?? "") : note),
    finalShares: (shares) =>
      shares.map((share) => ({ ...share, parts: share.parts.map((scored) => part(scored)) })),
    marking: (rows) => rows.map((row) => rewrite(row, { part })),
    parts: (parts) => parts.map((scored) => ({ ...scored, name: part(scored.name) })),
    scale: (scale) => rewrite(scale, { name: name("scale") }),
  });
}

function pastLookups(name: Namer): Rewrites<ExamStructure> {
  const subject = name("subject");

  const caption = name("cutoffCaption");

  const source = <Source extends { title: string | null }>(row: Source) => ({
    ...row,
    title: caption(row.title),
  });

  return {
    pastQuestions: (past) => ({
      ...rewrite(past, { edition: caption, source }),
      subjects: past.subjects.map((counted) => ({ ...counted, name: subject(counted.name) })),
    }),
    pastTopicFrequency: (past) => ({
      ...past,
      subjects: past.subjects.map((counted) => ({
        ...rewrite(counted, { source }),
        basis: name("basis")(counted.basis),
        name: subject(counted.name),
        topics: counted.topics.map((seen) => ({ ...seen, topic: name("topic")(seen.topic) })),
      })),
    }),
  };
}

function mapStructure({
  name,
  say,
  structure,
}: {
  name: Namer;
  say: SayExamWord;
  structure: ExamStructure;
}): ExamStructure {
  return rewrite(structure, {
    ...pastLookups(name),
    choiceGroups: (groups) =>
      groups.map((group) =>
        rewrite(group, {
          fixedPicks: (picks) => picks.map((pick) => pick.map((option) => name("subject")(option))),
          name: name("choiceGroup"),
        }),
      ),
    formats: (formats) =>
      formats.map((format) =>
        rewrite(format, {
          description: name("format"),
          sections: (sections) => sections.map((section) => name("section")(section)),
        }),
      ),
    mock: (mock) =>
      rewrite(mock, {
        order: name("order"),
        scoring: (scoring) => mapScoring({ name, say, scoring }),
        sections: (sections) =>
          sections.map((section) => mapSection({ name, say, section, structure })),
      }),
    rules: (rules) =>
      rules.flatMap((rule) => {
        const text = isText(rule.text) ? say({ kind: "rule", text: rule.text }) : rule.text;
        return text === null ? [] : [{ ...rule, text }];
      }),
    subjects: (subjects) => subjects.map((subject) => mapSubject(subject, name)),
  });
}

function mapEdition({
  edition,
  name,
  say,
}: {
  edition: ExamEdition;
  name: Namer;
  say: SayExamWord;
}): ExamEdition {
  const localize = (day: ExamDate) => ({
    ...day,
    label: isText(day.label) ? (say({ kind: "dateLabel", text: day.label }) ?? "") : day.label,
  });

  const { expectedFrom, jobs, pay } = edition;

  return {
    ...edition,
    dates: edition.dates.map(localize),
    ...(jobs && { jobs: jobs.map((option) => name("subject")(option)) }),
    ...(pay && {
      pay: { ...pay, jobs: pay.jobs.map((item) => ({ ...item, job: name("subject")(item.job) })) },
    }),
    ...(expectedFrom && {
      expectedFrom: { ...expectedFrom, dates: expectedFrom.dates.map(localize) },
    }),
  };
}

function mapTopicFrequency(topicFrequency: TopicFrequency, name: Namer): TopicFrequency {
  return topicFrequency.map((seen) => ({
    ...seen,
    basis: name("basis")(seen.basis),
    subject: name("subject")(seen.subject),
    topic: name("topic")(seen.topic),
  }));
}

/**
 * The one walk over every string of an exam's record a learner can read. Listing an exam's words
 * and writing them in a learner's language both run it, so neither can miss a field the other has.
 */
export function mapExamText(exam: ExamText, say: SayExamWord): ExamText {
  const name = toNamer(say);

  return {
    ...(exam.captions && {
      captions: exam.captions.flatMap((word) => {
        const text = say(word);
        return text ? [{ ...word, text }] : [];
      }),
    }),
    edition: mapEdition({ edition: exam.edition, name, say }),
    name: name("examName")(exam.name),
    role: name("role")(exam.role),
    structure: mapStructure({ name, say, structure: exam.structure }),
    topicFrequency: mapTopicFrequency(exam.topicFrequency, name),
  };
}
