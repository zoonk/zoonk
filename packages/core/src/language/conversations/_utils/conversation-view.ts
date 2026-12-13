import "server-only";
import {
  buildLiveConversationInstructions,
  getLiveConversationLanguageName,
  hasLiveCallVariety,
} from "@zoonk/ai/tasks/language/live-conversation-instructions";
import { type Chapter, type LanguageConversation } from "@zoonk/db";
import { isCefrLevel } from "@zoonk/utils/cefr";
import { isJsonObject } from "@zoonk/utils/json";
import { type ReadingScript } from "@zoonk/utils/reading-script";
import { isUuid } from "@zoonk/utils/uuid";
import { type CheckpointKind } from "../../../sessions/brain-power";
import { type ExamTaskSnapshot, type ExamTaskView } from "../../exam-speaking/speaking-contract";
import { getSpeakingFormat, getSpeakingTask } from "../../exam-speaking/speaking-formats";
import { getLevelStanding, getSpeakingEstimate } from "../../exam-speaking/speaking-standing";
import { toExamTaskView } from "../../exam-speaking/speaking-views";
import { inReaderScript } from "../../reading-script/_utils/in-reader-script";
import {
  type ConversationFeedback,
  type ConversationFeedbackView,
  type ConversationScenario,
  type LanguageConversationView,
  type SpeakingMockExam,
  conversationFeedbackSchema,
  conversationScenarioSchema,
  examSpeakingScenarioSchema,
  speakingMockScenarioSchema,
} from "../conversation-contract";
import {
  getConversationBrainPower,
  getConversationStars,
  hasPassedConversation,
} from "../conversation-rules";
import { type LiveCallScript } from "../live-call-script-contract";
import { buildLiveCallScript } from "./live-call-script";

export type ConversationRow = LanguageConversation & {
  chapter: Pick<Chapter, "id" | "title"> | null;
};

export type SavedScenario = ConversationScenario & {
  exam: SpeakingMockExam | null;
  examTask: ExamTaskSnapshot | null;
};

export function readSavedScenario(
  row: Pick<LanguageConversation, "kind" | "scenario">,
): SavedScenario | null {
  if (row.kind === "speakingMock") {
    const mock = speakingMockScenarioSchema.safeParse(row.scenario);
    return mock.success ? { ...mock.data, examTask: null } : null;
  }

  if (row.kind === "examSpeaking") {
    const task = examSpeakingScenarioSchema.safeParse(row.scenario);
    return task.success ? { ...task.data, exam: null } : null;
  }

  const scenario = conversationScenarioSchema.safeParse(row.scenario);
  return scenario.success ? { ...scenario.data, exam: null, examTask: null } : null;
}

function toLiveRole(data: SavedScenario) {
  if (data.examTask) {
    const format = getSpeakingFormat(data.examTask);
    const task = format ? getSpeakingTask({ format, task: data.examTask.task }) : null;

    return format && task
      ? {
          examTask: {
            card: data.examTask.card,
            exam: format.exam,
            task: { brief: task.brief, name: task.name, role: task.role },
            title: format.title,
          },
          kind: "examTask" as const,
        }
      : null;
  }

  return data.exam ? { exam: data.exam, kind: "speakingMock" as const } : { kind: "unit" as const };
}

export function getCheckpointOutcome({
  checkpointKind,
  row,
}: {
  checkpointKind: CheckpointKind;
  row: Pick<LanguageConversation, "kind" | "objectivesMet"> & { objectives: number };
}) {
  if (row.kind !== "checkpoint") {
    return null;
  }

  return {
    kind: checkpointKind,
    passed:
      checkpointKind === "weekly" ||
      hasPassedConversation({
        objectives: row.objectives,
        objectivesMet: row.objectivesMet.length,
      }),
  };
}

/** A grade whose criterion the task doesn't rate has no level mark to stand against, so it's left out. */
function toFeedbackView({
  examTask,
  feedback,
}: {
  examTask: ExamTaskView | null;
  feedback: ConversationFeedback;
}): ConversationFeedbackView | null {
  if (feedback.kind !== "examSpeaking") {
    return feedback;
  }

  if (!examTask) {
    return null;
  }

  return {
    ...feedback,
    criteria: feedback.criteria.flatMap((grade) => {
      const criterion = examTask.criteria.find((item) => item.key === grade.criterion);

      return criterion
        ? [
            {
              ...grade,
              estimate: getSpeakingEstimate({ ...grade, criterion }),
              standing: getLevelStanding({ ...grade, levelMark: criterion.levelMark }),
            },
          ]
        : [];
    }),
  };
}

function toResult({
  checkpointKind,
  examTask,
  objectives,
  row,
  settledBrainPower,
}: {
  checkpointKind: CheckpointKind;
  examTask: ExamTaskView | null;
  objectives: number;
  row: ConversationRow;
  settledBrainPower?: number;
}): LanguageConversationView["result"] {
  if (row.status !== "completed") {
    return null;
  }

  const checkpoint = getCheckpointOutcome({ checkpointKind, row: { ...row, objectives } });
  const feedback = conversationFeedbackSchema.safeParse(row.feedback);

  return {
    brainPower:
      settledBrainPower ??
      getConversationBrainPower({ checkpoint, objectivesMet: row.objectivesMet.length }),
    feedback: feedback.success ? toFeedbackView({ examTask, feedback: feedback.data }) : null,
    passed:
      checkpoint?.passed ??
      hasPassedConversation({ objectives, objectivesMet: row.objectivesMet.length }),
    spokenSeconds: row.spokenSeconds,
    stars: getConversationStars({
      objectives,
      objectivesMet: row.objectivesMet.length,
      usedHelp: row.usedHelp,
    }),
  };
}

type LiveCall = { instructions: string; script: LiveCallScript };

/** Null when the conversation can't be called; otherwise builds its call, new or continued. */
export function getLiveCallBuilder({
  learnerNote,
  readingScript = null,
  row,
}: {
  learnerNote?: string;
  readingScript?: ReadingScript | null;
  row: Pick<
    LanguageConversation,
    "kind" | "language" | "level" | "scenario" | "status" | "targetLanguage" | "targetRegion"
  >;
}): ((continuesCall: boolean) => LiveCall) | null {
  const data = inReaderScript(readSavedScenario(row), {
    language: row.targetLanguage,
    script: readingScript,
  });

  const role = data ? toLiveRole(data) : null;

  if (!data || !role || !isCefrLevel(row.level) || row.status !== "ready") {
    return null;
  }

  const params = {
    ...role,
    learnerLanguage: row.language,
    learnerNote,
    level: row.level,
    readingScript,
    scenario: data,
    targetLanguage: row.targetLanguage,
    targetRegion: row.targetRegion,
  };

  const examiner =
    role.kind === "examTask" ? role.examTask.task.role === "examiner" : role.kind !== "unit";

  return (continuesCall) => ({
    instructions: buildLiveConversationInstructions({ ...params, continuesCall }),
    script: buildLiveCallScript({
      character: data.character,
      continuesCall,
      examiner,
      language: getLiveConversationLanguageName(params),
      openingLine: data.openingLine,
      variety: hasLiveCallVariety(params),
    }),
  });
}

function pairedMeanings({ hintPairs, hints }: ConversationScenario) {
  if (
    !hintPairs?.length ||
    hintPairs.length !== hints.length ||
    hintPairs.some(({ phrase, meaning }, index) => phrase !== hints[index] || !meaning.trim())
  ) {
    return {};
  }

  return { hintMeanings: hintPairs.map((pair) => pair.meaning) };
}

export function toConversationView({
  checkpointKind = "boss",
  row,
  settledBrainPower,
  weeklyActivity,
}: {
  checkpointKind?: CheckpointKind;
  row: ConversationRow;
  settledBrainPower?: number;
  weeklyActivity?: LanguageConversationView["weeklyActivity"];
}): LanguageConversationView | null {
  const data = readSavedScenario(row);
  const role = data ? toLiveRole(data) : null;

  if (!data || !role || !isCefrLevel(row.level)) {
    return null;
  }

  const met = new Set(row.objectivesMet);

  const examTask = data.examTask
    ? toExamTaskView({ sectionId: row.sectionId, snapshot: data.examTask })
    : null;

  return {
    challenge: row.kind === "checkpoint" ? checkpointKind : null,
    character: data.character,
    exam: data.exam,
    examTask,
    goalId: row.goalId,
    ...pairedMeanings(data),
    hints: data.hints,
    id: row.id,
    kind: row.kind,
    level: row.level,
    locked: false,
    minutes: row.minutes,
    objectives: data.objectives.map((objective) => ({
      ...objective,
      met: met.has(objective.label),
    })),
    openingLine: data.openingLine,
    ...(row.kind === "practice" && row.studyBlockId && { planned: true }),
    ...(row.kind === "practice" &&
      !row.chapterId &&
      isJsonObject(row.scenario) &&
      isUuid(row.scenario.scenarioId) && { scenarioId: row.scenario.scenarioId }),
    result: toResult({
      checkpointKind,
      examTask,
      objectives: data.objectives.length,
      row,
      settledBrainPower,
    }),
    runningMockId: null,
    situation: data.situation,
    status: row.status,
    targetLanguage: row.targetLanguage,
    title: data.title,
    unit: row.chapter ? { chapterId: row.chapter.id, title: row.chapter.title } : null,
    ...(weeklyActivity && { weeklyActivity }),
  };
}
