import "server-only";
import { writeConversationFeedback } from "@zoonk/ai/tasks/language/conversation-feedback";
import { scoreSpeaking } from "@zoonk/ai/tasks/language/speaking-score";
import { type LanguageConversation, prisma } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { toProvenanceData } from "../../../library/_utils/library-rows";
import { type ConversationTurn } from "../../../live-calls/conversation-turn-contract";
import { type ExamTaskSnapshot } from "../../exam-speaking/speaking-contract";
import {
  getSpeakingFormat,
  getSpeakingTask,
  listTaskCriteria,
} from "../../exam-speaking/speaking-formats";
import {
  type ConversationFeedback,
  type SpeakingMockExam,
  conversationFeedbackSchema,
} from "../conversation-contract";
import { getMetObjectives } from "../conversation-rules";
import { getSpeakingMockOverall, getSpeakingMockRating } from "../speaking-mock-format";
import { type SavedScenario } from "./conversation-view";
import { findFinishedMockParts } from "./finished-mock-parts";
import { type SentenceMistake, listSentenceMistakes } from "./sentence-mistakes";

type ReviewInput = {
  level: CefrLevel;
  row: Pick<LanguageConversation, "language" | "targetLanguage" | "targetRegion">;
  scenario: SavedScenario;
  spokenSeconds: number;
  turns: ConversationTurn[];
  userId: string;
};

export type WrittenFeedback = {
  feedback: ConversationFeedback;
  mistakes?: SentenceMistake[];
  understood?: number;
  provenance: ReturnType<typeof toProvenanceData>;
};

async function writeMockFeedback({
  exam,
  input,
}: {
  exam: SpeakingMockExam;
  input: ReviewInput;
}): Promise<WrittenFeedback> {
  const { data, provenance } = await scoreSpeaking({
    ...getSpeakingMockRating(exam),
    analytics: { contentScope: "personal", distinctId: input.userId },
    exam,
    learnerLanguage: input.row.language,
    spokenSeconds: input.spokenSeconds,
    turns: input.turns,
  });

  const feedback = conversationFeedbackSchema.parse({
    criteria: data.criteria,
    exam,
    focus: data.focus,
    kind: "speakingMock",
    overall: getSpeakingMockOverall({ criteria: data.criteria, exam }),
  });

  return { feedback, provenance: toProvenanceData(provenance) };
}

async function writeExamTaskFeedback({
  examTask,
  input,
}: {
  examTask: ExamTaskSnapshot;
  input: ReviewInput;
}): Promise<WrittenFeedback> {
  const format = getSpeakingFormat(examTask);
  const task = format ? getSpeakingTask({ format, task: examTask.task }) : null;

  if (!format || !task) {
    throw new Error(`No speaking paper for ${examTask.exam} ${examTask.level} ${examTask.task}`);
  }

  const { data, provenance } = await scoreSpeaking({
    analytics: { contentScope: "personal", distinctId: input.userId },
    criteria: listTaskCriteria({ format, task: task.key }),
    exam: format.exam,
    learnerLanguage: input.row.language,
    level: format.level,
    spokenSeconds: input.spokenSeconds,
    task: { brief: task.brief, minutes: task.minutes, name: task.name, role: task.role },
    title: format.title,
    turns: input.turns,
  });

  return { feedback: { ...data, kind: "examSpeaking" }, provenance: toProvenanceData(provenance) };
}

async function writeCallFeedback(input: ReviewInput): Promise<WrittenFeedback> {
  const profile = await prisma.userLearningProfile.findUnique({
    select: { addressForm: true },
    where: { userId: input.userId },
  });

  const { data, provenance } = await writeConversationFeedback({
    addressForm: profile?.addressForm ?? undefined,
    analytics: { contentScope: "personal", distinctId: input.userId },
    learnerLanguage: input.row.language,
    level: input.level,
    scenario: {
      characterName: input.scenario.character.name,
      situation: input.scenario.situation,
      title: input.scenario.title,
    },
    targetLanguage: input.row.targetLanguage,
    targetRegion: input.row.targetRegion,
    turns: input.turns,
  });

  const { understood, ...feedback } = data;

  return {
    feedback: conversationFeedbackSchema.parse({ ...feedback, kind: "call" }),
    mistakes: listSentenceMistakes({
      ...feedback,
      language: input.row.targetLanguage,
      openingLine: input.scenario.openingLine,
      turns: input.turns,
    }),
    provenance: toProvenanceData(provenance),
    understood,
  };
}

async function writeFeedback({
  turns,
  write,
}: {
  turns: ConversationTurn[];
  write: () => Promise<WrittenFeedback>;
}): Promise<WrittenFeedback | null> {
  if (!turns.some((turn) => turn.speaker === "learner")) {
    return null;
  }

  return write();
}

/** The parts of a call that ended: a mock's by its script, an exam task's once they spoke. */
export function getFinishedParts({
  objectivesMet,
  scenario: { mock, objectives = [] },
  turns,
}: {
  objectivesMet: string[];
  scenario: SavedScenario;
  turns: ConversationTurn[];
}): string[] {
  if (mock) {
    const { finished } = findFinishedMockParts({ ended: true, parts: mock.parts, turns });
    return getMetObjectives({ labels: [...objectivesMet, ...finished], objectives });
  }

  const spoke = turns.some((turn) => turn.speaker === "learner");
  return spoke ? objectives.map((objective) => objective.label) : [];
}

export type ExamScore = { exam: false } | { exam: true; feedback: WrittenFeedback | null };

export async function scoreReviewedExam(input: ReviewInput): Promise<ExamScore> {
  const { examTask, mock } = input.scenario;

  if (examTask) {
    const feedback = await writeFeedback({
      turns: input.turns,
      write: () => writeExamTaskFeedback({ examTask, input }),
    });

    return { exam: true, feedback };
  }

  if (mock) {
    const feedback = await writeFeedback({
      turns: input.turns,
      write: () => writeMockFeedback({ exam: mock.exam, input }),
    });

    return { exam: true, feedback };
  }

  return { exam: false };
}

export function writeCallReviewFeedback(input: ReviewInput): Promise<WrittenFeedback | null> {
  return writeFeedback({ turns: input.turns, write: () => writeCallFeedback(input) });
}
