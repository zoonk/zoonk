import "server-only";
import { type Goal } from "@zoonk/db";
import { loadChosenExamNotice } from "../../../exams/_utils/load-chosen-exam-notice";
import { getWrittenTasks } from "../../../exams/_utils/written-tasks";
import { type ExamPicks } from "../../../exams/choices/exam-choices";
import { getGroupLabel } from "../../../library/exams/group-label";
import { getPassMarks } from "../../../library/exams/pass-marks";
import { getSubjectQuestions } from "../../../library/exams/subject-questions";
import { listPlanShares } from "../../../library/exams/subject-shares";
import { getTopicFrequencySource, listTopicLevels } from "../../../library/exams/topic-frequency";
import { getTopicHeadings } from "../../../library/exams/topic-groups";
import { type LearnerExamBlueprint } from "../../../library/exams/words/learner-exam";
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
  const notice = await loadChosenExamNotice({ blueprint: knownBlueprint, goal, picks: knownPicks });

  if (!notice) {
    return null;
  }

  const { edition, fromMaterial, questionsSource, structure, topicFrequency } = notice;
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
    fromMaterial,
    passMarks: getPassMarks({ language: goal.language, structure }),
    questionsSource,
    subjects,
    url: edition.noticeUrl,
  };
}
