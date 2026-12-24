import "server-only";
import { prisma } from "@zoonk/db";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { safeParseStepContent } from "../../../library/steps/contract/step-contract";
import { mistakesOf, openVisibleMistakeWhere } from "../../../mistakes/_utils/visible-mistake";
import { readMistakeSnapshot } from "../../../mistakes/mistake-snapshot";
import { type LanguageMistakeSkill, type LanguageUnitView } from "../language-view-contract";

/** Pinned tips stay a short list; the lessons hold the rest. */
const MAX_GRAMMAR_TIPS = 6;
const WORD_SAMPLE_SIZE = 6;

const MISTAKE_SKILLS: Partial<Record<string, LanguageMistakeSkill>> = {
  essay: "writing",
  listening: "listening",
  spoken: "speaking",
  spokenAnswer: "speaking",
  typed: "writing",
  typedAnswer: "writing",
};

/** Assign every remaining format to Words so the filters partition the unit's full mistake count. */
const DEFAULT_MISTAKE_SKILL: LanguageMistakeSkill = "words";

function getMistakeSkill({
  format,
  inCall,
}: {
  format: string | undefined;
  inCall: boolean;
}): LanguageMistakeSkill {
  return inCall ? "speaking" : (format && MISTAKE_SKILLS[format]) || DEFAULT_MISTAKE_SKILL;
}

/** Returns grammar tips in lesson order. */
export async function loadGrammarTips(
  lessonIds: string[],
): Promise<LanguageUnitView["grammarTips"]> {
  const steps = await prisma.step.findMany({
    orderBy: [{ lessonId: "asc" }, { position: "asc" }],
    select: { content: true, lessonId: true },
    where: { kind: "explanation", lessonId: { in: lessonIds }, ...CURRENT_STEPS },
  });

  return steps
    .toSorted((a, b) => lessonIds.indexOf(a.lessonId) - lessonIds.indexOf(b.lessonId))
    .flatMap((step) => {
      const content = safeParseStepContent("explanation", step.content);

      return content.success && content.data.title
        ? [
            {
              text: content.data.text,
              ...(content.data.tip ? { tip: content.data.tip } : {}),
              title: content.data.title,
            },
          ]
        : [];
    })
    .slice(0, MAX_GRAMMAR_TIPS);
}

export async function loadUnitWords(lessonIds: string[]): Promise<LanguageUnitView["words"]> {
  const links = await prisma.lessonWord.findMany({
    include: { word: { select: { word: true } } },
    orderBy: [{ lessonId: "asc" }, { position: "asc" }],
    where: { lessonId: { in: lessonIds } },
  });

  const words = [...new Map(links.map((link) => [link.wordId, link.word.word])).values()];
  return { count: words.length, sample: words.slice(0, WORD_SAMPLE_SIZE) };
}

/** Includes open mistakes across all contexts on the unit's screens or taught skills, or in its calls. */
export async function loadUnitMistakes({
  chapterId,
  goal,
  lessonIds,
}: {
  chapterId: string;
  /** The learner's goal in the language, or the learner alone without one. */
  goal: { organizationId?: string | null; userId: string };
  lessonIds: string[];
}): Promise<LanguageUnitView["mistakes"]> {
  const skills = await prisma.lessonSkill.findMany({
    distinct: ["skillId"],
    select: { skillId: true },
    where: { lessonId: { in: lessonIds } },
  });

  const mistakes = await prisma.mistake.findMany({
    orderBy: { createdAt: "desc" },
    select: { conversationId: true, id: true, snapshot: true },
    where: {
      AND: [
        openVisibleMistakeWhere,
        {
          OR: [
            { step: { lessonId: { in: lessonIds } } },
            { skillId: { in: skills.map((skill) => skill.skillId) } },
            { conversation: { chapterId } },
          ],
        },
        mistakesOf(goal),
      ],
    },
  });

  return mistakes.map((mistake) => {
    const snapshot = readMistakeSnapshot(mistake.snapshot);

    return {
      answer: snapshot.answer,
      correctAnswer: snapshot.correctAnswer ?? null,
      explanation: snapshot.explanation ?? null,
      id: mistake.id,
      question: snapshot.question,
      skill: getMistakeSkill({ format: snapshot.format, inCall: mistake.conversationId !== null }),
    };
  });
}
