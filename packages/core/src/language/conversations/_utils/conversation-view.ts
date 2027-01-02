import "server-only";
import { SPEAKING_EXAM_REGIONS } from "@zoonk/ai/tasks/language/exam-speaking-exams";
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
import { type LiveCallScript } from "../../../live-calls/live-call-script-contract";
import { type CheckpointKind } from "../../../sessions/brain-power";
import { type ExamTaskSnapshot, type ExamTaskView } from "../../exam-speaking/speaking-contract";
import { getSpeakingFormat, getSpeakingTask } from "../../exam-speaking/speaking-formats";
import { getLevelStanding, getSpeakingEstimate } from "../../exam-speaking/speaking-standing";
import { toExamTaskView } from "../../exam-speaking/speaking-views";
import { inReaderScript } from "../../reading-script/_utils/in-reader-script";
import { type CallScenario } from "../call-scenario-contract";
import {
  type ConversationFeedback,
  type ConversationFeedbackView,
  type LanguageConversationView,
  type SpeakingMockExam,
  conversationFeedbackSchema,
  conversationScenarioSchema,
  examSpeakingScenarioSchema,
  speakingMockScenarioSchema,
} from "../conversation-contract";
import { getConversationBrainPower } from "../conversation-rules";
import { type MockPart } from "./finished-mock-parts";
import { buildLiveCallScript } from "./live-call-script";

export type ConversationRow = LanguageConversation & {
  chapter: Pick<Chapter, "id" | "title"> | null;
};

export type SavedScenario = CallScenario & {
  /** Every call but a mock, whose examiner has a script. */
  characterBrief?: string;
  examTask: ExamTaskSnapshot | null;
  mock: { exam: SpeakingMockExam; parts: MockPart[] } | null;
  objectives?: { description: string; label: string }[];
};

function readMock(scenario: unknown): SavedScenario | null {
  const mock = speakingMockScenarioSchema.safeParse(scenario);

  if (!mock.success) {
    return null;
  }

  const { exam, objectives, ...call } = mock.data;

  return {
    ...call,
    examTask: null,
    mock: { exam, parts: objectives.map(({ label, lines }) => ({ label, lines })) },
    objectives: objectives.map(({ description, label }) => ({ description, label })),
  };
}

export function readSavedScenario(
  row: Pick<LanguageConversation, "kind" | "scenario">,
): SavedScenario | null {
  if (row.kind === "speakingMock") {
    return readMock(row.scenario);
  }

  if (row.kind === "examSpeaking") {
    const task = examSpeakingScenarioSchema.safeParse(row.scenario);
    return task.success ? { ...task.data, mock: null } : null;
  }

  const scenario = conversationScenarioSchema.safeParse(row.scenario);
  return scenario.success ? { ...scenario.data, examTask: null, mock: null } : null;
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

  return data.mock ? { ...data.mock, kind: "speakingMock" as const } : { kind: "unit" as const };
}

export function getCheckpointOutcome({
  checkpointKind,
  kind,
  unitEvidence,
}: {
  checkpointKind: CheckpointKind;
  kind: LanguageConversation["kind"];
  unitEvidence: boolean;
}) {
  if (kind !== "checkpoint") {
    return null;
  }

  return { kind: checkpointKind, passed: checkpointKind === "weekly" || unitEvidence };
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
  row,
  settledBrainPower,
}: {
  checkpointKind: CheckpointKind;
  examTask: ExamTaskView | null;
  row: ConversationRow;
  settledBrainPower?: number;
}): LanguageConversationView["result"] {
  if (row.status !== "completed") {
    return null;
  }

  const checkpoint = getCheckpointOutcome({
    checkpointKind,
    kind: row.kind,
    unitEvidence: row.unitEvidence,
  });

  const feedback = conversationFeedbackSchema.safeParse(row.feedback);

  return {
    brainPower:
      settledBrainPower ??
      getConversationBrainPower({
        checkpoint,
        spoke: row.spoke,
        testParts:
          row.kind === "speakingMock" || row.kind === "examSpeaking"
            ? row.objectivesMet.length
            : null,
      }),
    feedback: feedback.success ? toFeedbackView({ examTask, feedback: feedback.data }) : null,
    spokenSeconds: row.spokenSeconds,
  };
}

type LiveCall = {
  instructions: string;
  pace: "conversation" | "longTurns";
  script: LiveCallScript;
  /** Whose accent the character has: an exam\'s own, whatever the learner\'s country. */
  targetRegion: string | null;
};

function getExam(role: NonNullable<ReturnType<typeof toLiveRole>>) {
  if (role.kind === "examTask") {
    return role.examTask.exam;
  }

  return role.kind === "speakingMock" ? role.exam : null;
}

/** Null when the conversation can't be called; otherwise builds its call, new or continued. */
export function getLiveCallBuilder({
  delegates = false,
  isSkillTest = false,
  learnerNote,
  readingScript = null,
  row,
}: {
  delegates?: boolean;
  isSkillTest?: boolean;
  learnerNote?: string;
  readingScript?: ReadingScript | null;
  row: Pick<
    LanguageConversation,
    | "kind"
    | "language"
    | "level"
    | "minutes"
    | "scenario"
    | "status"
    | "targetLanguage"
    | "targetRegion"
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
    delegates,
    isSkillTest,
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

  const exam = getExam(role);

  return (continuesCall) => ({
    instructions: buildLiveConversationInstructions({ ...params, continuesCall }),
    pace: examiner ? "longTurns" : "conversation",
    script: buildLiveCallScript({
      character: data.character,
      continuesCall,
      exam: role.kind !== "unit",
      examiner,
      language: getLiveConversationLanguageName(params),
      minutes: row.minutes,
      openingLine: data.openingLine,
      variety: hasLiveCallVariety(params),
    }),
    targetRegion: exam ? SPEAKING_EXAM_REGIONS[exam] : row.targetRegion,
  });
}

function pairedMeanings({ hintPairs, hints }: CallScenario) {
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
}: {
  checkpointKind?: CheckpointKind;
  row: ConversationRow;
  settledBrainPower?: number;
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
    exam: data.mock?.exam ?? null,
    examTask,
    goalId: row.goalId,
    ...pairedMeanings(data),
    hints: data.hints,
    id: row.id,
    kind: row.kind,
    level: row.level,
    locked: false,
    minutes: row.minutes,
    ...(data.objectives && {
      objectives: data.objectives.map((objective) => ({
        ...objective,
        met: met.has(objective.label),
      })),
    }),
    openingLine: data.openingLine,
    ...(row.kind === "practice" && row.studyBlockId && { planned: true }),
    ...(row.kind === "practice" &&
      !row.chapterId &&
      isJsonObject(row.scenario) &&
      isUuid(row.scenario.scenarioId) && { scenarioId: row.scenario.scenarioId }),
    result: toResult({ checkpointKind, examTask, row, settledBrainPower }),
    runningMockId: null,
    situation: data.situation,
    status: row.status,
    targetLanguage: row.targetLanguage,
    title: data.title,
    unit: row.chapter ? { chapterId: row.chapter.id, title: row.chapter.title } : null,
  };
}
