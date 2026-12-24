import { PRACTICE_DANGERS } from "@zoonk/ai/tasks/practice/practice-marks";
import { PRACTICE_MOODS, PRACTICE_REASONS } from "@zoonk/ai/tasks/practice/practice-turn";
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
  /** Which of the page's goals are done by now, in its order. */
  goalsDone: z.array(z.boolean()),
  /** They left. Null while they're there. */
  leaves: z.enum(["agreed", "fedUp", "outOfTime"]).nullable(),
  /** On a call, whether our writer says what comes next: the voice alone can't. */
  opensDoor: z.boolean(),
  /** How they take it, for whoever words or voices the answer. It never reaches the person's device. */
  turn: z.object({
    mood: z.enum(PRACTICE_MOODS),
    reason: z.enum(PRACTICE_REASONS),
    reveal: z.enum(["all", "none", "part"]),
  }),
});

function listGoalsDone({ goals }: PracticeState): boolean[] {
  return goals.map(({ brokenAt, metAt }) => metAt !== null && brokenAt === null);
}

/** Moves the mood by what the marks say, once for each line. For `hearLine` alone. */
export const settlePracticeLine = defineOwnChange({
  input: z.strictObject({
    danger: z.enum(PRACTICE_DANGERS).nullable(),
    /** Null for a line that was already marked. */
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
      await db.practiceLine.deleteMany({ where: { id: line.id } });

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

    await db.practiceLine.updateMany({ data: { marks: heard, mood }, where: { id: line.id } });

    await db.practiceRun.updateMany({ data: { mood }, where: { id: runId } });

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
