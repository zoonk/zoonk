import "server-only";
import { type AnswerExplanation, type Step, prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { readSavedStepMarks } from "../../../library/marks/step-marks";
import { type BrandActor } from "../../_utils/brand-actor";
import { findOtherWays } from "../../courses/_utils/other-ways";
import { splitExplanations } from "../../courses/_utils/own-explanations";

const explanationSchema = z.object({
  answer: z.string().meta({ description: "The wrong answer it's for" }),
  explanation: z.string(),
  id: uuidSchema(),
});

const hiddenExplanationsSchema = z
  .int()
  .meta({
    description:
      "How many more our AI wrote for answers people typed. Those words are theirs, so none is here; AnswerExplanation's forget deletes them",
  });

/** What a screen holds beside its content. Each list names its rows' model for a change. */
export const screenPartsFields = {
  buddyAnswers: z
    .array(z.object({ answer: z.string(), id: uuidSchema(), suggestion: z.string() }))
    .meta({ description: "What the buddy says when someone taps it (TutorSharedAnswer)" }),
  drawings: z
    .array(z.object({ content: z.json(), id: uuidSchema() }))
    .meta({ description: "What the buddy drew because someone asked (TutorFigure)" }),
  explanations: z
    .array(explanationSchema)
    .meta({
      description:
        "What your company wrote for people to read after a wrong answer (AnswerExplanation)",
    }),
  hiddenExplanations: hiddenExplanationsSchema,
  highlight: z
    .object({ example: z.string().nullable(), underline: z.string().nullable() })
    .nullable()
    .meta({ description: "Its framed and underlined sentences, which setScreens changes" }),
  icon: z.boolean().meta({ description: "It shows an icon, which setScreens takes off" }),
  idea: z.int().nullable().meta({ description: "The place in ideas of the one it's about" }),
  source: z
    .object({
      id: uuidSchema(),
      page: z.int().nullable(),
      title: z.string(),
      url: z.string().nullable(),
    })
    .nullable()
    .meta({ description: "The citation people see, which setScreens changes" }),
};

export const SCREEN_PARTS_INCLUDE = {
  answerExplanations: { orderBy: { id: "asc" } },
  sharedTutorAnswers: { orderBy: { id: "asc" } },
  source: { select: { id: true, title: true, url: true } },
  tutorFigures: { orderBy: { id: "asc" }, where: { status: "ready" } },
} as const;

type ScreenRow = Pick<Step, "marks" | "sourcePage"> & {
  answerExplanations: AnswerExplanation[];
  sharedTutorAnswers: { answer: string; id: string; suggestion: string }[];
  source: { id: string; title: string; url: string | null } | null;
  tutorFigures: { content: unknown; id: string }[];
};

function toExplanation({ explanation, id, normalizedAnswer }: AnswerExplanation) {
  return { answer: normalizedAnswer, explanation, id };
}

export function toScreenParts(step: ScreenRow) {
  const marks = readSavedStepMarks(step.marks);
  const { hiddenExplanations, own } = splitExplanations(step.answerExplanations);

  return {
    buddyAnswers: step.sharedTutorAnswers.map(({ answer, id, suggestion }) => ({
      answer,
      id,
      suggestion,
    })),
    drawings: step.tutorFigures.map(({ content, id }) => ({
      content: z.json().parse(content),
      id,
    })),
    explanations: own.map((row) => toExplanation(row)),
    hiddenExplanations,
    highlight:
      marks && (marks.example || marks.underline)
        ? { example: marks.example, underline: marks.underline }
        : null,
    icon: Boolean(marks?.iconId),
    idea: marks?.ideaIndex ?? null,
    source: step.source && { ...step.source, page: step.sourcePage },
  };
}

export const lessonPracticeFields = {
  otherWays: z
    .array(z.object({ id: uuidSchema(), title: z.string() }))
    .meta({
      description:
        "Lessons that teach it another way to who missed it. Read and change each like a lesson",
    }),
  questions: z
    .array(
      z.object({
        content: z.json(),
        explanations: z.array(explanationSchema),
        format: z.string(),
        hiddenExplanations: hiddenExplanationsSchema,
        id: uuidSchema(),
        onScreen: z
          .boolean()
          .meta({ description: "A screen of the lesson asks it too, and changes it" }),
      }),
    )
    .meta({ description: "What practice and review ask (Item)" }),
  topics: z
    .array(z.object({ description: z.string(), id: uuidSchema(), name: z.string() }))
    .meta({ description: "What it teaches, as review and progress name it (Skill)" }),
};

const MAX_QUESTIONS = 50;

/** What a lesson brings beyond its screens: its questions, its topics and its other versions. */
export async function readLessonPractice(actor: BrandActor, lessonId: string) {
  const { organizationId, seesTeam } = actor;

  const topics = await prisma.lessonSkill.findMany({
    orderBy: [{ createdAt: "asc" }, { skillId: "asc" }],
    select: { skill: { select: { description: true, id: true, name: true } } },
    where: { lessonId },
  });

  const skillId = { in: topics.map(({ skill }) => skill.id) };

  const [questions, otherWays] = await Promise.all([
    prisma.item.findMany({
      include: {
        _count: { select: { steps: { where: CURRENT_STEPS } } },
        answerExplanations: { orderBy: { id: "asc" } },
      },
      orderBy: { id: "asc" },
      take: MAX_QUESTIONS,
      where: {
        organizationId,
        retiredAt: null,
        skill: { ownerId: null },
        skillId,
        ...(!seesTeam && { teamOnly: false }),
      },
    }),
    findOtherWays({ actor, lessonId, skillIds: skillId.in }),
  ]);

  return {
    otherWays,
    questions: questions.map(({ _count, answerExplanations, content, format, id }) => {
      const { hiddenExplanations, own } = splitExplanations(answerExplanations);

      return {
        content: z.json().parse(content),
        explanations: own.map((row) => toExplanation(row)),
        format,
        hiddenExplanations,
        id,
        onScreen: _count.steps > 0,
      };
    }),
    topics: topics.map(({ skill }) => skill),
  };
}
