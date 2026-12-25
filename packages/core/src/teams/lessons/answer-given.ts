import { randomUUID } from "node:crypto";
import "server-only";
import { runUnderHold } from "@zoonk/ai/provenance/hold";
import { tables } from "@zoonk/db";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { toCheckResult } from "../../lesson-player/_utils/check-results";
import { gradeLessonAnswer } from "../../lesson-player/_utils/grade-lesson-answer";
import { type LessonStepAnswer, lessonStepAnswerSchema } from "../../lesson-player/contract";
import { defineOwnChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type OwnDb } from "../access/own-db";
import { runOwnCapability } from "../access/run-own-capability";
import { type TeamsAnswer, refuse } from "../access/teams-answer";
import { holdForCompany } from "../money/hold-for-company";
import { loadScreen } from "./_utils/given-content";
import { readSavedAnswer, toSavedAnswer } from "./_utils/own-answers";
import { holdPart } from "./_utils/own-part";
import { isStrict } from "./given";
import { answerLesson, inRound, openForChange } from "./play-lesson";

const markSchema = z.strictObject({ ...inRound, attemptId: uuidSchema(), stepId: uuidSchema() });

type Marking = z.output<typeof markSchema>;

async function findUnmarked(
  { db, partId, tx }: { db: OwnDb; partId: string; tx: Parameters<typeof holdPart>[0] },
  { attemptId, stepId }: Pick<Marking, "attemptId" | "stepId">,
) {
  await holdPart(tx, { db, partId });

  const row = await db.query.teamsOwnAnswers.findFirst({
    where: { id: attemptId, partId, stepId },
  });

  const saved = row && readSavedAnswer(row);
  return saved?.verdict === "unmarked" && saved.answer ? { answer: saved.answer, saved } : null;
}

const startMark = defineOwnChange({
  input: markSchema,
  name: "startMark",
  output: z.object({
    asked: z
      .object({ answer: lessonStepAnswerSchema, holdId: uuidSchema(), userId: uuidSchema() })
      .nullable(),
  }),
  run: async (asking, { attemptId, givenId, lessonId, stepId, version }) => {
    const { actor, db, now, tx } = asking;
    const { organizationId, userId } = actor;
    const opened = await openForChange(asking, { givenId, lessonId, version });
    const partId = opened.lesson.part?.id;
    const found = partId && (await findUnmarked({ db, partId, tx }, { attemptId, stepId }));

    // A check, and anything a law asks, is marked by code alone.
    if (!found || found.saved.isAsked || isStrict(opened)) {
      return { asked: null };
    }

    const { answer } = found;

    const held = await holdForCompany(tx, {
      id: randomUUID(),
      now,
      organizationId,
      userId,
      what: "help",
    });

    if (held.status !== "held") {
      return refuse(held.status);
    }

    await db
      .update(tables.teamsOwnAnswers)
      .set(toSavedAnswer({ answer, isAsked: true, score: null, verdict: "unmarked" }))
      .where(matching.teamsOwnAnswers({ id: attemptId, partId }));

    return { asked: { answer, holdId: held.holdId, userId } };
  },
});

const saveMark = defineOwnChange({
  input: markSchema.extend({ isCorrect: z.boolean(), score: z.number().nullable() }),
  name: "saveMark",
  output: z.object({ isKept: z.boolean() }),
  run: async (asking, { attemptId, givenId, isCorrect, lessonId, score, stepId, version }) => {
    const { db, tx } = asking;
    const { lesson } = await openForChange(asking, { givenId, lessonId, version });
    const partId = lesson.part?.id;
    const found = partId && (await findUnmarked({ db, partId, tx }, { attemptId, stepId }));

    // The lesson may have ended while the model read it: what it counted stays.
    if (!found || !found.saved.isAsked || lesson.part?.doneAt) {
      return { isKept: false };
    }

    await db
      .update(tables.teamsOwnAnswers)
      .set(
        toSavedAnswer({
          answer: found.answer,
          isAsked: true,
          score,
          verdict: isCorrect ? "right" : "wrong",
        }),
      )
      .where(matching.teamsOwnAnswers({ id: attemptId, partId }));

    return { isKept: true };
  },
});

async function gradeWithModel({
  answer,
  holdId,
  stepId,
  userId,
}: {
  answer: LessonStepAnswer;
  holdId: string;
  stepId: string;
  userId: string;
}) {
  const screen = await loadScreen(stepId);

  if (!screen || "outcome" in screen.loaded) {
    return null;
  }

  const { step } = screen.loaded;

  return runUnderHold(holdId, () =>
    gradeLessonAnswer({ answer, lesson: screen.row.lesson, step, useModel: true, userId }),
  );
}

async function markAnswer({ company, marking }: { company: string; marking: Marking }) {
  const started = await runOwnCapability({ capability: startMark, company, sent: marking });

  if (started.status !== "ready") {
    return null;
  }

  const { asked } = startMark.output.parse(started.data);

  if (!asked) {
    return null;
  }

  const { stepId } = marking;
  const { data: verdict, error } = await safeAsync(() => gradeWithModel({ ...asked, stepId }));

  if (error) {
    reportFailure("Failed to mark an answer in a given lesson", {
      error: withoutPayload(error),
      key: "teams-mark",
    });
  }

  if (!verdict?.checked) {
    return null;
  }

  const { isCorrect, score } = verdict;

  const kept = await runOwnCapability({
    capability: saveMark,
    company,
    sent: { ...marking, isCorrect, score },
  });

  return kept.status === "ready" && saveMark.output.parse(kept.data).isKept
    ? toCheckResult({ savedMistake: false, verdict })
    : null;
}

export async function answerGiven({
  company,
  sent,
}: {
  company: string;
  sent: unknown;
}): Promise<TeamsAnswer<z.output<typeof answerLesson.output>>> {
  const answered = await runOwnCapability({ capability: answerLesson, company, sent });

  if (answered.status !== "ready") {
    return answered;
  }

  const data = answerLesson.output.parse(answered.data);
  const { answer, retryRound: _, ...marking } = answerLesson.input.parse(sent);

  const isUnmarked =
    answer.kind === "typedAnswer" &&
    data.outcome.status === "checked" &&
    !data.outcome.result.checked;

  const result = isUnmarked ? await markAnswer({ company, marking }) : null;

  return result
    ? { data: { outcome: { result, status: "checked" } }, status: "ready" }
    : { data, status: "ready" };
}
