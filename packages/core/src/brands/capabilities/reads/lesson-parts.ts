import "server-only";
import { type AnswerExplanation, type Step, and, prisma, related } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { readSavedStepMarks } from "../../../library/marks/step-marks";
import { type BrandActor } from "../../_utils/brand-actor";
import { contentSeenBy } from "../../_utils/team-only";
import { findOtherWays } from "../../courses/_utils/other-ways";
import { splitExplanations } from "../../courses/_utils/own-explanations";
import { NOT_FOUND } from "../_utils/not-found";
import { nextPageSchema, pageSchema, readPage, toPage } from "../_utils/pages";
import { defineCapability } from "../define-capability";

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

export const withScreenParts = prisma.orm.public.Step.fragment((step) =>
  step
    .include("answerExplanations", (rows) => rows.orderBy((row) => row.id.asc()))
    .include("sharedTutorAnswers", (rows) => rows.orderBy((row) => row.id.asc()))
    .include("source", (source) => source.select("id", "title", "url"))
    .include("tutorFigures", (rows) =>
      rows.where({ status: "ready" }).orderBy((row) => row.id.asc()),
    ),
);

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

const questionSchema = z.object({
  content: z.json(),
  explanations: z.array(explanationSchema),
  format: z.string(),
  hiddenExplanations: hiddenExplanationsSchema,
  id: uuidSchema(),
  onScreen: z.boolean().meta({ description: "A screen of the lesson asks it too, and changes it" }),
});

export const lessonPracticeFields = {
  nextQuestionsPage: z
    .int()
    .nullable()
    .meta({
      description: "The `page` of list_lesson_questions to ask for; null when these are all",
    }),
  otherWays: z
    .array(z.object({ id: uuidSchema(), title: z.string() }))
    .meta({
      description:
        "Lessons that teach it another way to who missed it. Read and change each like a lesson",
    }),
  questions: z
    .array(questionSchema)
    .meta({ description: "What practice and review ask (Item), the first of them" }),
  topics: z
    .array(z.object({ description: z.string(), id: uuidSchema(), name: z.string() }))
    .meta({ description: "What it teaches, as review and progress name it (Skill)" }),
};

async function findTopics(lessonId: string) {
  const taught = await prisma.orm.public.LessonSkill.where({ lessonId })
    .orderBy([(row) => row.createdAt.asc(), (row) => row.skillId.asc()])
    .select("skillId")
    .include("skill", (skill) => skill.select("description", "id", "name"))
    .all();

  return taught.map(({ skill }) => related(skill));
}

async function readQuestions(
  { organizationId, seesTeam }: BrandActor,
  { page, skillIds }: { page: number; skillIds: string[] },
) {
  const { skip, take } = readPage(page);

  const found = await prisma.orm.public.Item.where({
    organizationId,
    retiredAt: null,
    ...(!seesTeam && { teamOnly: false }),
  })
    .where((item) => and(item.skill.some({ ownerId: null }), item.skillId.in(skillIds)))
    .include("answerExplanations", (rows) => rows.orderBy((row) => row.id.asc()))
    .include("steps", (steps) => steps.where(CURRENT_STEPS).count())
    .orderBy((item) => item.id.asc())
    .offset(skip)
    .limit(take)
    .all();

  const { nextPage, rows } = toPage(found, page);

  return {
    nextPage,
    questions: rows.map(({ answerExplanations, content, format, id, steps }) => {
      const { hiddenExplanations, own } = splitExplanations(answerExplanations);

      return {
        content: z.json().parse(content),
        explanations: own.map((row) => toExplanation(row)),
        format,
        hiddenExplanations,
        id,
        onScreen: steps > 0,
      };
    }),
  };
}

/** What a lesson brings beyond its screens: its questions, its topics and its other versions. */
export async function readLessonPractice(actor: BrandActor, lessonId: string) {
  const topics = await findTopics(lessonId);
  const skillIds = topics.map(({ id }) => id);

  const [{ nextPage, questions }, otherWays] = await Promise.all([
    readQuestions(actor, { page: 1, skillIds }),
    findOtherWays({ actor, lessonId, skillIds }),
  ]);

  return { nextQuestionsPage: nextPage, otherWays, questions, topics };
}

export const listLessonQuestions = defineCapability({
  command: "lesson questions",
  description:
    "What practice and review ask about one lesson, a page at a time. get_lesson has the first page; ask here for the others when its nextQuestionsPage isn't null.",
  effect: "read",
  input: z.strictObject({ lessonId: uuidSchema(), page: pageSchema }),
  name: "list_lesson_questions",
  output: z.object({ nextPage: nextPageSchema, questions: z.array(questionSchema) }),
  path: "/lessons/{lessonId}/questions",
  role: "member",
  run: async (actor, { lessonId, page }) => {
    const lesson = await prisma.orm.public.Lesson.where(contentSeenBy(actor))
      .where({ id: lessonId, organizationId: actor.organizationId, ownerId: null })
      .select("id")
      .first();

    if (!lesson) {
      return NOT_FOUND;
    }

    const topics = await findTopics(lessonId);
    const skillIds = topics.map(({ id }) => id);
    return { data: await readQuestions(actor, { page, skillIds }), status: "ok" };
  },
  summary: "One lesson's practice questions",
  title: "Practice questions",
});
