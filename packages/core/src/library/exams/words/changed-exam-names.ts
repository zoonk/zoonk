import { type ExamText, type ExamWordKind, mapExamText } from "./exam-text";
import { type ExamWords } from "./exam-words";

const PLAN_NAMES = new Set<ExamWordKind>([
  "subject",
  "shortName",
  "group",
  "choiceGroup",
  "topicHeading",
  "topic",
  "section",
  "writtenPart",
  "part",
]);

/** Goal weights and mocks store these: a mock's sections, parts, tasks, tools and moved topics. */
const HISTORY_NAMES = new Set<ExamWordKind>([
  "subject",
  "shortName",
  "group",
  "section",
  "writtenPart",
  "part",
  "task",
  "tools",
  "topic",
]);

const WRITING_NAMES = new Set<ExamWordKind>([
  "subject",
  "shortName",
  "section",
  "writtenPart",
  "part",
  "task",
  "criterion",
  "criterionPart",
  "award",
  "gradingRule",
]);

export function changedExamNames(
  exam: ExamText,
  before: ExamWords,
  after: ExamWords,
  first = false,
) {
  const changed = { histories: first, plans: first, results: first, writing: first };

  mapExamText(exam, ({ text, kind }) => {
    const word = after[text];

    if (word && word !== (before[text] ?? text)) {
      changed.plans ||= PLAN_NAMES.has(kind);
      changed.writing ||= WRITING_NAMES.has(kind);

      changed.histories ||= HISTORY_NAMES.has(kind);

      changed.results ||= kind === "examName" || kind === "role";
    }

    return text;
  });

  return changed;
}
