import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { type Filter, type TransactionClient, matching, tables } from "@zoonk/db";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";
import { type FixScope } from "../../_utils/fix-scope";
import { type FixContext } from "../fix-handler";
import { type Screen, type ScreenList, type ScreenSnapshot, type StoredScreens } from "./schema";

type Said = NonNullable<StoredScreens["said"]>[number];
type Asked = Said["asked"];

export function keyOf(screenId: string, asked: Asked): string {
  return asked.kind === "buddy"
    ? `${screenId}|buddy|${asked.suggestion}`
    : `${screenId}|answer|${normalizeTypedAnswer(asked.words)}`;
}

/**
 * What people get back on a screen now. What our AI explained for an answer someone typed holds
 * their words, so no change reads or stores it.
 */
export type AnswerRow = { asked: Asked; model: string; screenId: string; text: string };

export async function readAnswerRows(
  db: TransactionClient,
  screenIds: readonly string[],
): Promise<AnswerRow[]> {
  const where = { stepId: { in: [...screenIds] } } satisfies Filter<"answerExplanations">;

  const [explanations, buddy] = await Promise.all([
    db.query.answerExplanations.findMany({
      orderBy: { id: "asc" },
      where: { ...where, model: COMPANY_WRITER },
    }),
    db.query.tutorSharedAnswers.findMany({ orderBy: { id: "asc" }, where }),
  ]);

  return [
    ...explanations.map(({ explanation, model, normalizedAnswer, stepId }) => ({
      asked: { kind: "answer" as const, words: normalizedAnswer },
      model,
      screenId: stepId ?? "",
      text: explanation,
    })),
    ...buddy.map(({ answer, model, stepId, suggestion }) => ({
      asked: { kind: "buddy" as const, suggestion },
      model,
      screenId: stepId,
      text: answer,
    })),
  ];
}

/** What the company wrote on the screens a new list leaves out. */
export async function readTakenAnswers(
  db: TransactionClient,
  { before, kept }: { before: ScreenSnapshot; kept: ReadonlySet<string> },
): Promise<Pick<StoredScreens, "taken">> {
  const gone = before.screens.filter(({ id }) => !kept.has(id)).map(({ id }) => id);

  const taken = (gone.length > 0 ? await readAnswerRows(db, gone) : [])
    .filter(({ model }) => model === COMPANY_WRITER)
    .map(({ asked, screenId, text }) => ({ asked, screenId, text }));

  return taken.length > 0 ? { taken } : {};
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
  const byHand = scope.kind === "company" && scope.byHand;

  if (!byHand && list.screens.some((entry) => "kind" in entry && entry.key)) {
    problems.push("screens: leave key out, since Zoonk names what you add.");
  }

  if (written.length === 0 && droppedDrawings.length === 0) {
    return {};
  }

  if (!byHand) {
    problems.push("screens: change answers and drawings with a change of their own.");
  }

  const rows = await readAnswerRows(
    db,
    written.flatMap(({ entry }) => ("id" in entry ? [entry.id] : [])),
  );

  const before = new Map(rows.map((row) => [keyOf(row.screenId, row.asked), row.text]));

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

        await tx
          .delete(tables.tutorSharedAnswers)
          .where(matching.tutorSharedAnswers({ stepId, suggestion }));

        if (after !== null) {
          await tx
            .insert(tables.tutorSharedAnswers)
            .values({ ...provenance, answer: after, question: suggestion, stepId, suggestion });
        }

        return;
      }

      const normalizedAnswer = normalizeTypedAnswer(asked.words);

      await tx
        .delete(tables.answerExplanations)
        .where(matching.answerExplanations({ normalizedAnswer, stepId }));

      if (after !== null) {
        await tx
          .insert(tables.answerExplanations)
          .values({ ...provenance, explanation: after, language, normalizedAnswer, stepId });
      }
    }),
  );
}
