import "server-only";
import { gradeWritingEvidence } from "@zoonk/ai/tasks/grading/grade-essay";
import { scoreSpeaking } from "@zoonk/ai/tasks/language/speaking-score";
import { type SkillTest, db, foundRow } from "@zoonk/db";
import { CEFR_LEVELS, type CefrLevel, isCefrLevel } from "@zoonk/utils/cefr";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { getLanguageName } from "@zoonk/utils/languages";
import { countWords } from "@zoonk/utils/string";
import { z } from "zod";
import { conversationTurnsSchema } from "../language/conversations/conversation-turn-contract";
import { WRITING_WORDS } from "./skill-test-contract";
import { writingTask } from "./talk";

const talkSchema = z.object({ spokenSeconds: z.number(), turns: conversationTurnsSchema });

type Graded = { level: CefrLevel; sitting: SkillTest; targetLanguage: string };

function analyticsOf({ id, userId }: SkillTest) {
  return { contentScope: "personal" as const, distinctId: userId, traceId: id };
}

async function gradeTalk({ level, sitting, targetLanguage }: Graded, answer: unknown) {
  const { spokenSeconds, turns } = talkSchema.parse(answer);
  const band = CEFR_LEVELS.indexOf(level) + 1;

  const call = foundRow(
    await db.query.languageConversations.findFirst({
      columns: { titleSnapshot: true },
      where: { id: foundRow(sitting.conversationId), userId: sitting.userId },
    }),
  );

  const { data } = await scoreSpeaking({
    analytics: analyticsOf(sitting),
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
    learnerLanguage: sitting.language,
    level,
    spokenSeconds,
    task: {
      brief: "Resolve the situation with the partner.",
      minutes: { max: 2, min: 2 },
      name: call.titleSnapshot,
      role: "partner",
    },
    title: "CEFR",
    turns,
  });

  return (
    data.heard && data.criteria.length === 2 && data.criteria.every((row) => row.bandLow >= band)
  );
}

async function gradeText({ level, sitting, targetLanguage }: Graded, text: string) {
  if (!text.trim()) {
    return false;
  }

  const skill = `CEFR ${level} writing in ${getLanguageName({ targetLanguage, userLanguage: "en" })}`;

  const { data } = await gradeWritingEvidence({
    analytics: analyticsOf(sitting),
    context: `${skill}. Minimum words requested: ${WRITING_WORDS[level]}. Words written: ${countWords(text)}.`,
    conventions: [],
    criteria: [{ id: "writing", text: skill }],
    keyPoints: [],
    language: sitting.language,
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
    text,
    zeroing: [],
  });

  return data.awards.length === 1 && data.awards[0]?.row === 0 && data.awards[0].award === 1;
}

/** Whether a text or a talk shows the level its sitting tests. */
export function meetsLevel(sitting: SkillTest, answer: unknown): Promise<boolean> {
  const { level, targetLanguage } = sitting;

  if (!targetLanguage || !isCefrLevel(level) || !isJsonObject(answer)) {
    throw new Error("Missing test language");
  }

  const graded = { level, sitting, targetLanguage };

  return answer.kind === "speaking"
    ? gradeTalk(graded, answer)
    : gradeText(graded, getString(answer, "text") ?? "");
}
