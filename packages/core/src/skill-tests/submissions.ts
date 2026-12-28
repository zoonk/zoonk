import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { connectedTalkSeconds } from "../language/conversations/_utils/live-call-money";
import { type LanguageConversationCompletionInput } from "../language/conversations/conversation-contract";
import { unchanged } from "../learner/_utils/write-learner-change";
import { type Saved, changeSitting } from "./change-sitting";
import { answerRow, isBeingGraded } from "./sitting-state";
import { type SkillTestText, passRules } from "./skill-test-contract";

const READY = { status: "ready" } as const;
const INVALID = { status: "invalidItem" } as const;

/** Every save replaces the last, until one hands the text in. Nothing is graded before the end. */
export async function submitSkillTestText(
  id: string,
  { isDone, text }: SkillTestText,
): Promise<Saved> {
  return changeSitting(id, async (tx, state) => {
    if (state.stage === "question" || (isDone && !text.trim())) {
      return unchanged(INVALID);
    }

    // A save landing late never replaces what's being graded.
    if (state.stage !== "writing" || isBeingGraded(state.writing?.answer)) {
      return unchanged(READY);
    }

    const answer = { isDone, kind: "writing", text };

    await (state.writing
      ? tx.update(tables.attempts).set({ answer }).where(eq(tables.attempts.id, state.writing.id))
      : tx
          .insert(tables.attempts)
          .values({ ...answerRow(state.sitting), answer, durationMs: 0, isCorrect: false }));

    return READY;
  });
}

export async function submitSkillTestTalk(
  id: string,
  talk: LanguageConversationCompletionInput,
): Promise<Saved> {
  return changeSitting(id, async (tx, state) => {
    const { sitting, stage } = state;

    if (stage === "finish" || stage === "finished" || isBeingGraded(state.writing?.answer)) {
      return unchanged(READY);
    }

    if (stage !== "speaking") {
      return unchanged(INVALID);
    }

    const connections = await tx.query.liveCallConnections.findMany({
      where: {
        conversationId: foundRow(sitting.conversationId),
        providerSessionId: { isNotNull: true },
        startedAt: { isNotNull: true },
        userId: sitting.userId,
      },
    });

    if (!connections.some((row) => row.id === talk.connectionId)) {
      return unchanged(INVALID);
    }

    const connected = connectedTalkSeconds(connections, new Date());
    const spokenSeconds = Math.min(talk.spokenSeconds, connected);
    const spoke = spokenSeconds > 0 && talk.turns.some((turn) => turn.speaker === "learner");

    // Silence with time left is a microphone to fix, not an answer.
    if (!spoke && connected < passRules.callSeconds) {
      return unchanged(INVALID);
    }

    await tx
      .insert(tables.attempts)
      .values({
        ...answerRow(sitting),
        answer: { ...talk, kind: "speaking", spokenSeconds },
        durationMs: spokenSeconds * MS_PER_SECOND,
        isCorrect: false,
        score: spoke ? null : 0,
      });

    return READY;
  });
}
