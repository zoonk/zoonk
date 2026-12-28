import "server-only";
import { gradeWritingEvidence } from "@zoonk/ai/tasks/grading/grade-essay";
import { scoreSpeaking } from "@zoonk/ai/tasks/language/speaking-score";
import { type SkillTest, db, eq, foundRow, tables } from "@zoonk/db";
import { CEFR_LEVELS, isCefrLevel } from "@zoonk/utils/cefr";
import { safeAsync } from "@zoonk/utils/error";
import { getLanguageName } from "@zoonk/utils/languages";
import { connectedTalkSeconds } from "../language/conversations/_utils/live-call-money";
import { type LanguageConversationCompletionInput } from "../language/conversations/conversation-contract";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { ownUser } from "./levels";
import { answerRow, grading, loadState } from "./sitting";
import { writingTask } from "./talk";

type Submission =
  | { kind: "writing"; text: string }
  | ({ kind: "speaking" } & LanguageConversationCompletionInput);

type Saved = { status: "ready" | "notFound" | "unauthorized" | "invalidItem" };
type Claim = { status: "claimed"; sitting: SkillTest; attemptId: string };

async function grade(sitting: SkillTest, input: Submission) {
  const { targetLanguage, level, language, userId } = sitting;

  if (!targetLanguage || !isCefrLevel(level)) {
    throw new Error("Missing test language");
  }

  const analytics = { contentScope: "personal" as const, distinctId: userId, traceId: sitting.id };
  const band = CEFR_LEVELS.indexOf(level) + 1;

  if (input.kind === "speaking") {
    const call = foundRow(
      await db.query.languageConversations.findFirst({
        columns: { titleSnapshot: true },
        where: { id: foundRow(sitting.conversationId), userId },
      }),
    );

    const { data } = await scoreSpeaking({
      analytics,
      criteria: ["interaction", "range and control"].map((key) => ({
        halfBands: false,
        key,
        levelBand: band,
        maxBand: CEFR_LEVELS.length,
        name: key,
        scope: "task",
        sound: false,
        voiceOnly: false,
      })),
      exam: { targetLanguage },
      learnerLanguage: language,
      level,
      spokenSeconds: input.spokenSeconds,
      task: {
        brief: "Resolve the situation with the partner.",
        minutes: { max: 2, min: 2 },
        name: call.titleSnapshot,
        role: "partner",
      },
      title: "CEFR",
      turns: input.turns,
    });

    return (
      data.heard && data.criteria.length === 2 && data.criteria.every((row) => row.bandLow >= band)
    );
  }

  const skill = `CEFR ${level} writing in ${getLanguageName({ targetLanguage, userLanguage: "en" })}`;

  const { data } = await gradeWritingEvidence({
    analytics,
    context: skill,
    conventions: [],
    criteria: [{ id: "writing", text: skill }],
    keyPoints: [],
    language,
    limits: [],
    question: await writingTask(sitting),
    rows: [
      {
        awards: [
          {
            points: 0,
            text: "Insufficient evidence, copied, off topic, wrong language or below this level.",
          },
          { points: 1, text: "Meets or exceeds the requested level on this task." },
        ],
        criterionId: "writing",
        text: `The learner responds to the task in their own words and demonstrates the range, coherence and language control required for ${skill}.`,
      },
    ],
    text: input.text,
    zeroing: [],
  });

  return data.awards.length === 1 && data.awards[0]?.row === 0 && data.awards[0].award === 1;
}

async function submit(id: string, input: Submission): Promise<Saved> {
  const userId = await ownUser();

  if (!userId) {
    return { status: "unauthorized" };
  }

  const claim = await writeLearnerChange<Saved | Claim>({ userId }, async (tx) => {
    const state = await loadState(tx, userId, id);

    if (!state) {
      return unchanged({ status: "notFound" });
    }

    const { sitting, stage } = state;
    const previous = state[input.kind];

    if (stage === "finished" || stage === "finish" || (previous && previous.score !== null)) {
      return unchanged({ status: "ready" });
    }

    if (stage !== input.kind) {
      return unchanged({ status: "invalidItem" });
    }

    if (previous) {
      if (grading(previous)) {
        return unchanged({ status: "ready" });
      }

      await tx.delete(tables.attempts).where(eq(tables.attempts.id, previous.id));
    }

    if (input.kind === "speaking") {
      const connections = await tx.query.liveCallConnections.findMany({
        where: {
          conversationId: foundRow(sitting.conversationId),
          providerSessionId: { isNotNull: true },
          startedAt: { isNotNull: true },
          userId,
        },
      });

      if (
        !connections.some((row) => row.id === input.connectionId) ||
        input.spokenSeconds <= 0 ||
        input.spokenSeconds > connectedTalkSeconds(connections, new Date()) ||
        !input.turns.some((turn) => turn.speaker === "learner")
      ) {
        return unchanged({ status: "invalidItem" });
      }
    }

    const row = foundRow(
      await tx
        .insert(tables.attempts)
        .values({
          ...answerRow(sitting),
          answer: input,
          durationMs: input.kind === "speaking" ? input.spokenSeconds * 1000 : 0,
          isCorrect: false,
        })
        .returning({ id: tables.attempts.id }),
    );

    return { attemptId: row.id, sitting, status: "claimed" };
  });

  if (claim.status !== "claimed") {
    return claim;
  }

  const { data, error } = await safeAsync(() => grade(claim.sitting, input));
  const where = eq(tables.attempts.id, claim.attemptId);

  if (error) {
    await db.delete(tables.attempts).where(where);
    throw error;
  }

  await db
    .update(tables.attempts)
    .set({ isCorrect: data, score: Number(data) })
    .where(where);

  return { status: "ready" };
}
export function submitSkillTestTalk(id: string, talk: LanguageConversationCompletionInput) {
  return submit(id, { kind: "speaking", ...talk });
}
export function submitSkillTestText(id: string, input: { text: string }) {
  return submit(id, { kind: "writing", ...input });
}
