import "server-only";
import { type LanguageConversationKind, prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getMemoryCacheTag } from "../cache/tags";
import {
  type ConversationTurn,
  conversationScenarioSchema,
} from "../language/conversations/conversation-contract";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { type MemoryChange } from "./memory-contract";
import { saveMemoryCandidate } from "./remember-candidate";
import { type ProposedMemoryUpdate, proposeMemoryUpdate } from "./update-memory-from-activity";

/** Internal, for the follow-up the schedule answer owes once onboarding has every answer. */
export function proposeOnboardingMemory({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<ProposedMemoryUpdate | null> {
  return proposeMemoryUpdate({ goalId, source: { goalId, kind: "onboarding" }, userId });
}

/** Mocks and exam tasks are standardized tests, so what the learner says there stays out of memory. */
const CALLS_THAT_TEACH_MEMORY: ReadonlySet<LanguageConversationKind> = new Set([
  "practice",
  "checkpoint",
]);

/** Internal, for the run a call's review starts once it settles; the turns are never stored. */
export async function proposeCallMemory({
  conversationId,
  timeZone,
  turns,
  userId,
}: {
  conversationId: string;
  timeZone: string;
  turns: ConversationTurn[];
  userId: string;
}): Promise<ProposedMemoryUpdate | null> {
  const conversation = await prisma.languageConversation.findFirst({
    include: { goal: { select: { timezone: true } } },
    where: { id: conversationId, userId },
  });

  if (!conversation || !CALLS_THAT_TEACH_MEMORY.has(conversation.kind)) {
    return null;
  }

  const scenario = conversationScenarioSchema.parse(conversation.scenario);

  return proposeMemoryUpdate({
    goalId: conversation.goalId,
    source: {
      call: {
        scenario: {
          objectives: scenario.objectives.map((objective) => objective.description),
          situation: scenario.situation,
        },
        targetLanguage: conversation.targetLanguage,
        turns,
      },
      id: conversationId,
      kind: "call",
      language: conversation.language,
    },
    timeZone: getAnswerTimeZone({ goal: conversation.goal, timeZone }),
    userId,
  });
}

/** Internal: saves one gated candidate; candidates run in order, each seeing the previous one. */
export async function rememberMemoryCandidate(
  input: Parameters<typeof saveMemoryCandidate>[0],
): Promise<MemoryChange | null> {
  const change = await saveMemoryCandidate(input);

  if (change) {
    revalidateCacheTags([getMemoryCacheTag(input.context.userId)]);
  }

  return change;
}
