import "server-only";
import { type Goal } from "@zoonk/db";
import { getWrittenTasks } from "../../../exams/_utils/written-tasks";
import { type ExamPicks, toChosenStructure } from "../../../exams/choices/exam-choices";
import { loadExamPicks } from "../../../exams/choices/load-exam-choices";
import { formatExamName } from "../../../exams/exam-name";
import { getGroupLabel } from "../../../library/exams/group-label";
import { getPassMarks } from "../../../library/exams/pass-marks";
import {
  getPastQuestionsSource,
  getSubjectQuestions,
} from "../../../library/exams/subject-questions";
import { listPlanShares } from "../../../library/exams/subject-shares";
import { getTopicFrequencySource, listTopicLevels } from "../../../library/exams/topic-frequency";
import { getTopicHeadings } from "../../../library/exams/topic-groups";
import {
  type LearnerExamBlueprint,
  loadLearnerBlueprint,
  readLearnerExamContent,
} from "../../../library/exams/words/learner-exam";
import { readCourseWeights } from "../../../plans/planner/course-weights";
import { type SyllabusView } from "../syllabus-contract";
import { type NoticeSubject, type SyllabusInput } from "./syllabus-input";

function toCourseWeights(details: Goal["details"] | undefined): SyllabusView["courseWeights"] {
  const weights = readCourseWeights(details);

  return weights
    ? {
        course: weights.course,
        edition: weights.edition,
        institution: weights.institution,
        source: weights.source,
        subjects: weights.subjects,
      }
    : null;
}

/** Restricts the notice to the learner's picks; GET callers should share the already-read blueprint and picks. */
export async function loadNotice(
  goal: Pick<Goal, "examBlueprintId" | "id" | "kind" | "language"> & Partial<Pick<Goal, "details">>,
  knownBlueprint?: LearnerExamBlueprint | null | Promise<LearnerExamBlueprint | null>,
  knownPicks?: ExamPicks,
): Promise<SyllabusInput["notice"]> {
  if (goal.kind !== "exam" || !goal.examBlueprintId) {
    return null;
  }

  const [blueprint, picks] = await Promise.all([
    knownBlueprint === undefined
      ? loadLearnerBlueprint({ examBlueprintId: goal.examBlueprintId, language: goal.language })
      : knownBlueprint,
    knownPicks ?? loadExamPicks(goal.id),
  ]);

  if (!blueprint) {
    return null;
  }

  const { edition, structure: read, topicFrequency } = readLearnerExamContent(blueprint);
  const structure = toChosenStructure({ picks, structure: read });
  const levels = listTopicLevels({ structure, topicFrequency });
  const shares = listPlanShares(structure);

  const subjects: NoticeSubject[] = structure.subjects.map((subject, index) => ({
    frequencySource: getTopicFrequencySource({ structure, subject }),
    group: getGroupLabel({ structure, subject }),
    matrix: subject.matrix ?? [],
    name: subject.name,
    partOf: subject.partOf ?? null,
    questions: getSubjectQuestions({ structure, subject }),
    share: shares[index] ?? null,
    shortName: subject.shortName ?? null,
    topicFrequency: new Map(
      levels
        .filter((level) => level.subject === subject.name)
        .map((level) => [level.topic, level.level]),
    ),
    topicHeadings: getTopicHeadings(subject.topicGroups),
    topics: subject.topics,
    writtenTasks: getWrittenTasks({ structure, subject }),
  }));

  return {
    courseWeights: toCourseWeights(goal.details),
    fromMaterial: blueprint.ownerId !== null,
    passMarks: getPassMarks({ language: goal.language, structure }),
    questionsSource: getPastQuestionsSource({ examName: formatExamName(blueprint), structure }),
    subjects,
    url: edition.noticeUrl,
  };
}
