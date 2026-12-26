import "server-only";
import { streamLessonQuestionAnswer } from "@zoonk/ai/tasks/lessons/lesson-question";
import { type LessonScopeContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lockBill } from "../../brands/billing/_utils/lock-bill";
import { defineOwnChange } from "../access/define-teams-capability";
import { runOwnCapability } from "../access/run-own-capability";
import { type TeamsAnswer, notThere, refuse } from "../access/teams-answer";
import { holdForCompany, wasHelpAsked } from "../money/hold-for-company";
import { loadToPlay, showGivenLesson } from "./_utils/given-content";
import { readCompanyContext, toHelpContext } from "./_utils/help-context";
import { readSavedAnswer } from "./_utils/own-answers";
import { getRound, readAnswers } from "./_utils/own-part";
import { getGivenId } from "./given";
import { openForChange } from "./play-lesson";

const MOST_EARLIER = 6;
const LONGEST_ANSWER = 6000;
const LONGEST_QUESTION = 2000;

const questionSchema = z.string().trim().min(1).max(LONGEST_QUESTION);

const askSchema = z.strictObject({
  earlier: z
    .array(z.strictObject({ answer: z.string().max(LONGEST_ANSWER), question: questionSchema }))
    .max(MOST_EARLIER)
    .default([]),
  givenId: uuidSchema(),
  lessonId: uuidSchema(),
  question: questionSchema,
  /** Made by the page for each question, so one that arrives twice is answered and paid once. */
  requestId: uuidSchema(),
  stepId: uuidSchema().nullable(),
  version: z.int().positive(),
});

const startHelp = defineOwnChange({
  input: askSchema.pick({
    givenId: true,
    lessonId: true,
    requestId: true,
    stepId: true,
    version: true,
  }),
  load: loadToPlay,
  name: "startHelp",
  output: z.object({
    context: z.custom<LessonScopeContext>(),
    holdId: uuidSchema(),
    userId: uuidSchema(),
  }),
  run: async ({ loaded, now, ...asking }, { requestId, stepId, version, ...named }) => {
    const { actor, db, tx } = asking;
    const { organizationId, userId } = actor;
    const opened = await openForChange(asking, { ...named, version });
    const { lesson, training } = opened;

    // A check is theirs alone, so nothing helps with it.
    if (!loaded || lesson.isCheck || lesson.version !== version) {
      return notThere();
    }

    const { part } = lesson;

    const [company, answers] = await Promise.all([
      readCompanyContext(asking, { keeperId: training.keeperId, trainingId: training.id }),
      part ? readAnswers(db, part) : [],
    ]);

    const saved = answers.findLast((answer) => answer.stepId === stepId);

    await lockBill(tx, organizationId);

    // Whoever sent it first has the answer: nothing keeps one to say again.
    if (await wasHelpAsked(tx, requestId)) {
      return refuse("busy");
    }

    const held = await holdForCompany(tx, {
      id: requestId,
      now,
      organizationId,
      userId,
      what: "help",
    });

    if (held.status !== "held") {
      return refuse(held.status);
    }

    return {
      context: toHelpContext({
        company,
        courseTitle: training.title,
        lesson: showGivenLesson({
          givenId: getGivenId(opened),
          lesson: loaded.lesson,
          round: getRound(part),
          userId,
        }),
        saved: saved && readSavedAnswer(saved),
        stepId,
      }),
      holdId: held.holdId,
      userId,
    };
  },
});

/**
 * From the lesson on the screen and the rules picked for its course. Nothing of it is kept: the talk lives on
 * the page.
 */
export async function askHelp({
  company,
  sent,
}: {
  company: string;
  sent: unknown;
}): Promise<TeamsAnswer<{ stream: ReadableStream<string> }>> {
  const asked = askSchema.safeParse(sent);

  if (!asked.success) {
    return { message: asked.error.message, status: "invalid" };
  }

  const { earlier, question, ...where } = asked.data;
  const started = await runOwnCapability({ capability: startHelp, company, sent: where });

  if (started.status !== "ready") {
    return started;
  }

  const { context, holdId, userId } = startHelp.output.parse(started.data);

  const { generation } = streamLessonQuestionAnswer({
    analytics: { distinctId: userId, holdId },
    contextSnapshot: context,
    priorTurns: earlier,
    question,
  });

  return { data: { stream: generation.textStream }, status: "ready" };
}
