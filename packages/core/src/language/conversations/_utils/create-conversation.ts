import "server-only";
import { LIVE_CONVERSATION_MODEL } from "@zoonk/ai/tasks/live-calls/live-conversation-models";
import { type Goal, type LanguageConversationKind, foundRow, tables } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { findFactForCall } from "../../../memory/call-fact";
import { type ExamTaskSnapshot } from "../../exam-speaking/speaking-contract";
import { type ConversationScenario, type SpeakingMockScenario } from "../conversation-contract";

type NewConversation = {
  chapterId: string | null;
  goal: Goal | null;
  kind: LanguageConversationKind;
  language: string;
  level: CefrLevel;
  markChanged: true;
  minutes: number;
  scenario:
    | SpeakingMockScenario
    | (ConversationScenario & {
        examTask?: ExamTaskSnapshot;
        objectives?: { label: string; description: string }[];
      });
  sectionId?: string;
  studyBlockId?: string;
  targetLanguage: string;
  userId: string;
};

/** Speaking mocks and exam tasks speak their exam's own variety, whatever the learner's country. */
const CALLS_IN_LEARNER_VARIETY = new Set<LanguageConversationKind>(["practice", "checkpoint"]);

export function toConversationData(input: Omit<NewConversation, "markChanged">) {
  return {
    chapterId: input.chapterId,
    goalId: input.goal?.id ?? null,
    kind: input.kind,
    language: input.language,
    level: input.level,
    liveModel: LIVE_CONVERSATION_MODEL,
    minutes: input.minutes,
    scenario: input.scenario,
    sectionId: input.sectionId ?? null,
    studyBlockId: input.studyBlockId ?? null,
    targetLanguage: input.targetLanguage,
    targetRegion: CALLS_IN_LEARNER_VARIETY.has(input.kind)
      ? (input.goal?.targetRegion ?? null)
      : null,
    titleSnapshot: input.scenario.title,
    userId: input.userId,
  };
}

export function createConversation(input: NewConversation) {
  const { userId } = input;

  return writeLearnerChange({ userId }, async (transaction) => {
    const memoryFactId =
      input.kind === "practice" && !input.goal?.organizationId
        ? await findFactForCall({ now: new Date(), transaction, userId })
        : null;

    return transaction
      .insert(tables.languageConversations)
      .values({ ...toConversationData(input), memoryFactId })
      .returning()
      .then(foundRow);
  });
}
