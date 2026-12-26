import { PRACTICE_DANGERS, PRACTICE_MISSES } from "@zoonk/ai/tasks/practice/practice-marks";
import {
  PRACTICE_MOODS,
  PRACTICE_REASONS,
  type PracticeTurn,
} from "@zoonk/ai/tasks/practice/practice-turn";
import { eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange } from "../teams/access/define-teams-capability";
import { notThere } from "../teams/access/teams-answer";
import { closeRun } from "./_utils/close-run";
import { opensDoor } from "./call/doors";
import { type PracticeState } from "./mood";
import { heardSchema, lastState, lockRun, playRun } from "./practice-run";

const heardLineSchema = z.object({
  danger: z.enum(PRACTICE_DANGERS).nullable(),
  goalsDone: z.array(z.boolean()),
  leaves: z.enum(["agreed", "fedUp", "outOfTime"]).nullable(),
  /** On a call, whether our writer says what comes next: the voice alone can't. */
  opensDoor: z.boolean(),
  /** It never reaches the person's device. */
  turn: z.object({
    misses: z.enum(PRACTICE_MISSES).optional(),
    mood: z.enum(PRACTICE_MOODS),
    reason: z.enum(PRACTICE_REASONS),
    reveal: z.enum(["all", "none", "part"]),
  }) satisfies z.ZodType<PracticeTurn>,
});

function listGoalsDone({ goals }: PracticeState): boolean[] {
  return goals.map(({ brokenAt, metAt }) => metAt !== null && brokenAt === null);
}

/** Once for each line. For `hearLine` alone. */
export const settlePracticeLine = defineOwnChange({
  input: z.strictObject({
    danger: z.enum(PRACTICE_DANGERS).nullable(),
    heard: heardSchema.nullable(),
    requestId: uuidSchema(),
    runId: uuidSchema(),
  }),
  name: "settlePracticeLine",
  output: heardLineSchema,
  run: async ({ actor: { organizationId }, db, now, tx }, { danger, heard, requestId, runId }) => {
    const open = await lockRun(db, runId);
    const line = open.lines.find((said) => said.requestId === requestId);
    const { turn: before } = lastState(playRun(open));

    if (open.result.danger) {
      return {
        danger: open.result.danger,
        goalsDone: [],
        leaves: null,
        opensDoor: false,
        turn: before,
      };
    }

    if (!line) {
      return notThere();
    }

    if (danger && !line.heard) {
      await db.delete(tables.practiceLines).where(eq(tables.practiceLines.id, line.id));

      await closeRun({
        db,
        ending: "danger",
        now,
        open: { ...open, lines: open.lines.filter(({ id }) => id !== line.id) },
        organizationId,
        result: { danger },
        tx,
      });

      return { danger, goalsDone: [], leaves: null, opensDoor: false, turn: before };
    }

    if (line.heard || !heard) {
      const state = lastState(playRun(open));
      const isOpen = line.heard !== null && opensDoor({ heard: line.heard, state });

      return {
        danger: null,
        goalsDone: listGoalsDone(state),
        leaves: state.leaves,
        opensDoor: isOpen,
        turn: state.turn,
      };
    }

    const lines = open.lines.map((said) => (said.id === line.id ? { ...said, heard } : said));
    const state = lastState(playRun({ lines, page: open.page }));
    const { leaves, mood, turn } = state;

    await db
      .update(tables.practiceLines)
      .set({ marks: heard, mood })
      .where(eq(tables.practiceLines.id, line.id));

    await db.update(tables.practiceRuns).set({ mood }).where(eq(tables.practiceRuns.id, runId));

    if (leaves) {
      await closeRun({
        db,
        ending: "theyLeft",
        now,
        open: { ...open, lines },
        organizationId,
        result: { leaves },
        tx,
      });
    }

    return {
      danger: null,
      goalsDone: listGoalsDone(state),
      leaves,
      opensDoor: opensDoor({ heard, state }),
      turn,
    };
  },
});
