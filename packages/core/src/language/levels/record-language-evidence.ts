import "server-only";
import {
  type CourseLevel,
  type LanguageSkill,
  type StepKind,
  type TransactionClient,
  eq,
  foundRow,
  sql,
  tables,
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
  // Two first answers at once both try to create the row, and the second leaves it as it is.
  await tx
    .insert(tables.languageSkillLevels)
    .values({ language, score: startScore, skill, startScore, userId })
    .onConflictDoNothing();

  await tx.execute(sql`
    SELECT "id" FROM "language_skill_levels"
    WHERE "user_id" = ${userId}::uuid
      AND "language" = ${language}
      AND "skill" = ${skill}::"LanguageSkill"
    FOR UPDATE
  `);

  const current = foundRow(
    await tx.query.languageSkillLevels.findFirst({ where: { language, skill, userId } }),
  );

  const next = applyLevelEvidence(current, evidence);
  const raised = next.score > current.score;

  foundRow(
    await tx
      .update(tables.languageSkillLevels)
      .set({ ...next, ...(raised && current.raisedAt === null && { raisedAt: new Date() }) })
      .where(eq(tables.languageSkillLevels.id, current.id))
      .returning({ id: tables.languageSkillLevels.id }),
  );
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

export type LanguageStepEvidence = { isCorrect: boolean; skill: SkillEvidence };

/** Callers must derive `userId` from the authenticated session. */
export async function loadLanguageStepEvidence({
  isCorrect,
  lesson,
  step,
  userId,
}: {
  isCorrect: boolean;
  lesson: { level: CourseLevel; targetLanguage: string | null };
  step: { kind: StepKind };
  userId: string;
}): Promise<LanguageStepEvidence | null> {
  const language = lesson.targetLanguage;
  const skill = getStepLanguageSkill(step.kind);

  if (!language || !skill) {
    return null;
  }

  const startScore = await loadStartScore({ language, skill, userId });

  return {
    isCorrect,
    skill: {
      evidence: { ceiling: getContentCeiling(lesson.level), correct: isCorrect ? 1 : 0, total: 1 },
      language,
      skill,
      startScore,
      userId,
    },
  };
}

export async function writeLanguageStepEvidence(
  tx: TransactionClient,
  { isCorrect, skill }: LanguageStepEvidence,
): Promise<void> {
  await addSkillEvidence(tx, skill);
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
  const current = await tx.query.languageSkillLevels.findFirst({
    columns: { livingPlanWindow: true, score: true, startScore: true },
    where: { language, skill, userId },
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

  const levels = tables.languageSkillLevels;

  await tx
    .insert(levels)
    .values({ language, livingPlanWindow, score: startScore, skill, startScore, userId })
    .onConflictDoUpdate({
      set: { livingPlanWindow },
      target: [levels.userId, levels.language, levels.skill],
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
    step: { kind: "spokenAnswer" },
    userId,
  });
}
