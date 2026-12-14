import "server-only";
import { type ExamBlueprint, type Goal } from "@zoonk/db";
import { loadChosenExamNotice } from "../../../exams/_utils/load-chosen-exam-notice";
import { getWrittenSections, getWrittenTasks } from "../../../exams/_utils/written-tasks";
import { type ExamPicks } from "../../../exams/choices/exam-choices";
import { listSubjectScores } from "../../../exams/subject-scores";
import { getGroupLabel } from "../../../library/exams/group-label";
import { getPassMarks } from "../../../library/exams/pass-marks";
import { getSubjectQuestions } from "../../../library/exams/subject-questions";
import { getTopicFrequencySource, listTopicLevels } from "../../../library/exams/topic-frequency";
import { getTopicHeadings } from "../../../library/exams/topic-groups";
import {
  type LearnerExamBlueprint,
  loadLearnerExamCaptionReader,
} from "../../../library/exams/words/learner-exam";
import { readCourseWeights } from "../../../plans/path/course-weights";
import { type SyllabusView } from "../syllabus-contract";
import { type NoticeSubject, type SyllabusInput } from "./syllabus-input";

/** The course weights' edition and source title come from the source as written, like a cutoff's. */
async function toCourseWeights({
  blueprint,
  details,
  language,
}: {
  blueprint: Pick<ExamBlueprint, "id" | "language">;
  details: Goal["details"] | undefined;
  language: string;
}): Promise<SyllabusView["courseWeights"]> {
  const weights = readCourseWeights(details);

  if (!weights) {
    return null;
  }

  const say = await loadLearnerExamCaptionReader({ blueprint, language });

  const caption = (value: string | null) =>
    value ? say({ kind: "cutoffCaption", text: value }) : null;

  return {
    course: weights.course,
    edition: caption(weights.edition),
    institution: weights.institution,
    source: weights.source && { title: caption(weights.source.title), url: weights.source.url },
    subjects: weights.subjects,
  };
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

  const { blueprint, edition, fromMaterial, questionsSource, structure, topicFrequency } = notice;
  const levels = listTopicLevels({ structure, topicFrequency });
  const scores = listSubjectScores(structure);

  const subjects: NoticeSubject[] = scores.map(({ score, subject, weight }) => ({
    frequencySource: getTopicFrequencySource({ structure, subject }),
    group: getGroupLabel({ structure, subject }),
    matrix: subject.matrix ?? [],
    name: subject.name,
    partOf: subject.partOf ?? null,
    questions: getSubjectQuestions({ structure, subject }),
    ...score,
    shortName: subject.shortName ?? null,
    topicFrequency: new Map(
      levels
        .filter((level) => level.subject === subject.name)
        .map((level) => [level.topic, level.level]),
    ),
    topicHeadings: getTopicHeadings(subject.topicGroups),
    topics: subject.topics,
    weight,
    writtenSections: getWrittenSections({ structure, subject }),
    writtenTasks: getWrittenTasks({ structure, subject }),
  }));

  return {
    courseWeights: await toCourseWeights({
      blueprint,
      details: goal.details,
      language: goal.language,
    }),
    excluded: notice.excluded,
    fromMaterial,
    passMarks: getPassMarks({ language: goal.language, structure }),
    questionsSource,
    subjects,
    url: edition.noticeUrl,
  };
}
