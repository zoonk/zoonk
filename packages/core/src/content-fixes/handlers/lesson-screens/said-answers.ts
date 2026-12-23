import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { type TransactionClient } from "@zoonk/db";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";
import { type FixScope } from "../../_utils/fix-scope";
import { type FixContext } from "../fix-handler";
import { type Screen, type ScreenList, type StoredScreens } from "./schema";

type Said = NonNullable<StoredScreens["said"]>[number];
type Asked = Said["asked"];

function keyOf(screenId: string, asked: Asked): string {
  return asked.kind === "buddy"
    ? `${screenId}|buddy|${asked.suggestion}`
    : `${screenId}|answer|${normalizeTypedAnswer(asked.words)}`;
}

async function readSaid(db: TransactionClient, screenIds: string[]): Promise<Map<string, string>> {
  const where = { stepId: { in: screenIds } };

  const [explanations, buddy] = await Promise.all([
    db.answerExplanation.findMany({ where: { ...where, model: COMPANY_WRITER } }),
    db.tutorSharedAnswer.findMany({ where }),
  ]);

  return new Map([
    ...explanations.map(
      ({ explanation, normalizedAnswer, stepId }) =>
        [`${stepId ?? ""}|answer|${normalizedAnswer}`, explanation] as const,
    ),
    ...buddy.map(
      ({ answer, stepId, suggestion }) =>
        [keyOf(stepId, { kind: "buddy", suggestion }), answer] as const,
    ),
  ]);
}

/**
 * What a person wrote for people to get back on a screen, together with the screen. It's part of
 * the lesson's new version, so the one before keeps what it said and an undo brings it back.
 */
export async function resolveSaidAnswers(
  db: TransactionClient,
  {
    list,
    problems,
    scope,
    screens,
  }: { list: ScreenList; problems: string[]; scope: FixScope; screens: readonly Screen[] },
): Promise<Pick<StoredScreens, "droppedDrawings" | "said">> {
  const written = list.screens.flatMap((entry, index) =>
    (entry.answers ?? []).map((answer) => ({ ...answer, entry, screenId: screens[index]?.id })),
  );

  const droppedDrawings = list.screens.flatMap((entry) => entry.droppedDrawings ?? []);

  if (written.length === 0 && droppedDrawings.length === 0) {
    return {};
  }

  if (scope.kind === "staff" || !scope.byHand) {
    problems.push("screens: change answers and drawings with a change of their own.");
  }

  const before = await readSaid(
    db,
    written.flatMap(({ entry }) => ("id" in entry ? [entry.id] : [])),
  );

  return {
    ...(droppedDrawings.length > 0 && { droppedDrawings }),
    said: written.flatMap(({ asked, entry, screenId, text }): Said[] => {
      const was = "id" in entry ? before.get(keyOf(entry.id, asked)) : undefined;
      return screenId ? [{ after: text, asked, before: was ?? null, screenId }] : [];
    }),
  };
}

/** Runs once a kept screen's answers are on the new version, so these replace theirs. */
export async function writeSaidAnswers(
  tx: TransactionClient,
  {
    change: { said = [] },
    context: { fixId, now, writer },
    lesson: { language },
  }: { change: StoredScreens; context: FixContext; lesson: { language: string } },
): Promise<void> {
  const provenance = { generatedAt: now, model: writer, promptVersion: "setScreens", runId: fixId };

  await Promise.all(
    said.map(async ({ after, asked, screenId: stepId }) => {
      if (asked.kind === "buddy") {
        const { suggestion } = asked;
        await tx.tutorSharedAnswer.deleteMany({ where: { stepId, suggestion } });

        if (after !== null) {
          await tx.tutorSharedAnswer.create({
            data: { ...provenance, answer: after, question: suggestion, stepId, suggestion },
          });
        }

        return;
      }

      const normalizedAnswer = normalizeTypedAnswer(asked.words);
      await tx.answerExplanation.deleteMany({ where: { normalizedAnswer, stepId } });

      if (after !== null) {
        await tx.answerExplanation.create({
          data: { ...provenance, explanation: after, language, normalizedAnswer, stepId },
        });
      }
    }),
  );
}
