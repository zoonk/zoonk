import "server-only";
import { type SkillTest, type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { writeLearnerChange } from "../learner/_utils/write-learner-change";
import { meetsLevel } from "./grade";
import { recordPass } from "./record-pass";
import { scoreSitting } from "./sitting-result";
import { type State, isBeingGraded, loadState } from "./sitting-state";
import { chargeTalk } from "./talk-charge";

export async function settle(tx: TransactionClient, state: State) {
  const { sitting } = state;
  const { passed, right } = scoreSitting(state);

  // One left open ended when its time did, and its next try counts from there.
  const finishedAt = new Date(Math.min(Date.now(), sitting.dueAt?.getTime() ?? Infinity));

  await tx
    .update(tables.skillTests)
    .set({ finishedAt, passed, right })
    .where(eq(tables.skillTests.id, sitting.id));

  await chargeTalk(tx, sitting);

  if (passed) {
    await recordPass(tx, sitting, finishedAt);
  }
}

export type Ungraded = { answer: Record<string, unknown>; id: string };

/** Claims the text and the talk, so two devices finishing at once grade them once. */
export async function claimGrading(tx: TransactionClient, { speaking, writing }: State) {
  const ungraded = [writing, speaking].flatMap((row): Ungraded[] =>
    row?.score === null && isJsonObject(row.answer) ? [{ answer: row.answer, id: row.id }] : [],
  );

  if (ungraded.some((row) => isBeingGraded(row.answer))) {
    return null;
  }

  await Promise.all(
    ungraded.map((row) =>
      tx
        .update(tables.attempts)
        .set({ answer: { ...row.answer, gradingAt: Date.now() } })
        .where(eq(tables.attempts.id, row.id)),
    ),
  );

  return ungraded;
}

function releaseGrading(rows: Ungraded[]) {
  return Promise.all(
    rows.map(({ answer, id }) =>
      db.update(tables.attempts).set({ answer }).where(eq(tables.attempts.id, id)),
    ),
  );
}

export async function gradeAndSettle({ rows, sitting }: { rows: Ungraded[]; sitting: SkillTest }) {
  const { data: grades, error } = await safeAsync(() =>
    Promise.all(rows.map((row) => meetsLevel(sitting, row.answer))),
  );

  if (error) {
    await releaseGrading(rows);
    throw error;
  }

  const { id, userId } = sitting;

  await writeLearnerChange({ userId }, async (tx) => {
    await Promise.all(
      rows.map((row, index) =>
        tx
          .update(tables.attempts)
          .set({ isCorrect: grades[index] === true, score: Number(grades[index]) })
          .where(eq(tables.attempts.id, row.id)),
      ),
    );

    const state = foundRow(await loadState(tx, { id, userId }));

    if (state.stage !== "finished") {
      await settle(tx, state);
    }
  });
}
