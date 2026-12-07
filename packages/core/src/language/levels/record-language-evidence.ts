import "server-only";
import {
  type CourseLevel,
  type LanguageSkill,
  type StepKind,
  type TransactionClient,
  prisma,
} from "@zoonk/db";
import { toCefrLevel } from "@zoonk/utils/cefr";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import {
  type LessonWindowAnswer,
  readLivingPlanWindow,
  recordLivingPlanAnswers,
} from "../../sessions/_utils/living-plan-window";
import { findLearnerLanguageGoal, readGoalDetails } from "../_utils/language-goal";
import { isPatternCheckDue } from "../patterns/find-mistake-pattern";
import {
  type LevelEvidence,
  applyLevelEvidence,
  getContentCeiling,
  getStartScore,
  getStepLanguageSkill,
} from "./skill-level-rules";

const SPOKEN_EVIDENCE_SCORE = 0.8;

const WORD_STEP_KINDS = new Set<StepKind>(["translation", "vocabulary"]);

export type SkillEvidence = {
  evidence: LevelEvidence;
  language: string;
  skill: LanguageSkill;
  startScore: number;
  userId: string;
};

async function loadStartScore({
  language,
  skill,
  userId,
}: {
  language: string;
  skill: LanguageSkill;
  userId: string;
}): Promise<number> {
  const goal = await findLearnerLanguageGoal({ targetLanguage: language, userId });
  return getStartScore({ details: readGoalDetails(goal), skill });
}

export async function addSkillEvidence(
  tx: TransactionClient,
  { evidence, language, skill, startScore, userId }: SkillEvidence,
): Promise<void> {
  // `INSERT ... ON CONFLICT DO NOTHING`: an upsert with nothing to update isn't a database upsert
  // in Prisma, so two first answers would both try to create the row.
  await tx.languageSkillLevel.createMany({
    data: { language, score: startScore, skill, startScore, userId },
    skipDuplicates: true,
  });

  await tx.$queryRaw`
    SELECT "id" FROM "language_skill_levels"
    WHERE "user_id" = ${userId}::uuid
      AND "language" = ${language}
      AND "skill" = ${skill}::"LanguageSkill"
    FOR UPDATE
  `;

  const current = await tx.languageSkillLevel.findUniqueOrThrow({
    where: { userLanguageSkill: { language, skill, userId } },
  });

  const next = applyLevelEvidence(current, evidence);
  const raised = next.score > current.score;

  await tx.languageSkillLevel.update({
    data: { ...next, ...(raised && current.raisedAt === null && { raisedAt: new Date() }) },
    where: { id: current.id },
  });
}

/** Callers must derive `userId` from the authenticated session. */
export async function loadLanguageSkillEvidence({
  evidence,
  language,
  skill,
  userId,
}: Omit<SkillEvidence, "startScore">): Promise<SkillEvidence> {
  const startScore = await loadStartScore({ language, skill, userId });
  return { evidence, language, skill, startScore, userId };
}

export type LanguageStepEvidence = {
  isCorrect: boolean;
  skill: SkillEvidence;
  word: { language: string; text: string; userId: string; wordId: string } | null;
};

/** Callers must derive `userId` from the authenticated session. */
export async function loadLanguageStepEvidence({
  isCorrect,
  lesson,
  step,
  userId,
}: {
  isCorrect: boolean;
  lesson: { level: CourseLevel; targetLanguage: string | null };
  step: { kind: StepKind; wordId: string | null };
  userId: string;
}): Promise<LanguageStepEvidence | null> {
  const language = lesson.targetLanguage;
  const skill = getStepLanguageSkill(step.kind);

  if (!language || !skill) {
    return null;
  }

  const learnsWord = isCorrect && step.wordId !== null && WORD_STEP_KINDS.has(step.kind);

  const [startScore, word] = await Promise.all([
    loadStartScore({ language, skill, userId }),
    learnsWord && step.wordId
      ? prisma.word.findUnique({ select: { id: true, word: true }, where: { id: step.wordId } })
      : null,
  ]);

  return {
    isCorrect,
    skill: {
      evidence: { ceiling: getContentCeiling(lesson.level), correct: isCorrect ? 1 : 0, total: 1 },
      language,
      skill,
      startScore,
      userId,
    },
    word: word ? { language, text: word.word, userId, wordId: word.id } : null,
  };
}

export async function writeLanguageStepEvidence(
  tx: TransactionClient,
  { isCorrect, skill, word }: LanguageStepEvidence,
): Promise<void> {
  await addSkillEvidence(tx, skill);

  if (word) {
    await tx.learnerWord.createMany({ data: word, skipDuplicates: true });
  }

  const { language, userId } = skill;

  if (!isCorrect && (await isPatternCheckDue({ db: tx, language, userId }))) {
    await oweFollowUps({
      db: tx,
      followUps: [{ input: { language }, kind: "findMistakePattern" }],
      userId,
    });
  }
}

export async function recordLanguageLessonWindow(
  tx: TransactionClient,
  {
    answers,
    at,
    details,
    language,
    sessionDay,
    skill,
    userId,
  }: {
    answers: readonly LessonWindowAnswer[];
    at: Date;
    details: Record<string, unknown>;
    language: string;
    sessionDay?: string;
    skill: LanguageSkill;
    userId: string;
  },
) {
  const where = { userLanguageSkill: { language, skill, userId } };

  const current = await tx.languageSkillLevel.findUnique({
    select: { livingPlanWindow: true, score: true, startScore: true },
    where,
  });

  const livingPlanWindow = recordLivingPlanAnswers({
    answers,
    at,
    sessionDay,
    stored: current?.livingPlanWindow,
  });

  const startScore = getStartScore({ details, skill });

  const closed = livingPlanWindow.total === 0 ? livingPlanWindow.closed : null;

  if (closed && current && (skill === "reading" || skill === "listening")) {
    const previous = readLivingPlanWindow(current.livingPlanWindow).closed;
    const from = previous?.score ?? current.startScore;
    const level = toCefrLevel(current.score);
    const transition = current.score > from && level !== toCefrLevel(from) ? level : undefined;

    closed.score = current.score;

    const levelTestOut =
      transition ??
      (previous?.streak === 1 && previous.result === "easy" ? previous.levelTestOut : undefined);

    if (closed.result === "easy" && levelTestOut) {
      closed.levelTestOut = levelTestOut;
    }
  }

  await tx.languageSkillLevel.upsert({
    create: { language, livingPlanWindow, score: startScore, skill, startScore, userId },
    update: { livingPlanWindow },
    where,
  });

  return closed;
}

export function loadSpokenAnswerEvidence({
  lesson,
  score,
  userId,
}: {
  lesson: { level: CourseLevel; targetLanguage: string | null };
  score: number;
  userId: string;
}) {
  return loadLanguageStepEvidence({
    isCorrect: score >= SPOKEN_EVIDENCE_SCORE,
    lesson,
    step: { kind: "spokenAnswer", wordId: null },
    userId,
  });
}
