import "server-only";
import { SPEAKING_EXAM_LANGUAGES } from "@zoonk/ai/tasks/language/exam-speaking-exams";
import { type LanguageConversation, db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { findRunningMockId } from "../../../exams/mocks/_utils/running-mock";
import { type LearnerScope } from "../../../learner/_utils/learner-scope";
import {
  type ExamTaskSnapshot,
  type SpeakingSectionView,
  examSpeakingFeedbackSchema,
  examTaskSnapshotSchema,
} from "../speaking-contract";
import { type SpeakingTaskGrade, estimateSpeakingSection } from "../speaking-estimate";
import { getSpeakingFormat } from "../speaking-formats";
import { toSpeakingTaskView } from "../speaking-views";

/** A mock's paper is graded once its sitting ends, as installed clients read a paper not graded yet. */
const WITHHELD_ESTIMATE = { complete: false, high: null, low: null, typed: false };

type SectionRow = Pick<
  LanguageConversation,
  "feedback" | "id" | "scenario" | "spokenSeconds" | "status"
>;

function readSnapshot(row: SectionRow): ExamTaskSnapshot | null {
  const parsed = isJsonObject(row.scenario)
    ? examTaskSnapshotSchema.safeParse(row.scenario.examTask)
    : null;

  return parsed?.success ? parsed.data : null;
}

function toGrade({ row, task }: { row: SectionRow; task: string }): SpeakingTaskGrade[] {
  const feedback = examSpeakingFeedbackSchema.safeParse(row.feedback);

  return feedback.success
    ? [{ criteria: feedback.data.criteria, spokenSeconds: row.spokenSeconds, task }]
    : [];
}

function isTyped(row: SectionRow): boolean {
  const feedback = examSpeakingFeedbackSchema.safeParse(row.feedback);
  return feedback.success && !feedback.data.heard;
}

export async function loadSpeakingSection({
  learner: { organizationId, userId },
  sectionId,
}: {
  learner: LearnerScope;
  sectionId: string;
}): Promise<SpeakingSectionView | null> {
  const [rows, runningMockId] = await Promise.all([
    db.query.languageConversations.findMany({
      columns: { feedback: true, id: true, scenario: true, spokenSeconds: true, status: true },
      where: {
        ...(organizationId && { goal: { organizationId } }),
        kind: "examSpeaking",
        sectionId,
        userId,
      },
    }),
    findRunningMockId({ match: { speakingSectionId: sectionId }, userId }),
  ]);

  const tasked = rows.flatMap((row) => {
    const snapshot = readSnapshot(row);
    return snapshot ? [{ row, snapshot }] : [];
  });

  const format = tasked[0] ? getSpeakingFormat(tasked[0].snapshot) : null;

  if (!format) {
    return null;
  }

  const byTask = new Map(tasked.map(({ row, snapshot }) => [snapshot.task, row]));

  const tasks = format.tasks.flatMap((task) => {
    const row = byTask.get(task.key);

    if (!row) {
      return [];
    }

    return [
      { ...toSpeakingTaskView({ format, task }), conversationId: row.id, status: row.status },
    ];
  });

  const grades = tasked.flatMap(({ row, snapshot }) => toGrade({ row, task: snapshot.task }));
  const { complete, high, low, total } = estimateSpeakingSection({ format, grades });
  const typed = tasked.some(({ row }) => isTyped(row));

  return {
    estimate: runningMockId
      ? { ...WITHHELD_ESTIMATE, total }
      : { complete, high, low, total, typed },
    exam: format.exam,
    id: sectionId,
    language: SPEAKING_EXAM_LANGUAGES[format.exam],
    level: format.level,
    paper: format.paper,
    pass: format.pass,
    prepMinutes: format.prepMinutes,
    prepTasks: [...format.prepTasks],
    source: format.source,
    tasks,
    title: format.title,
  };
}
