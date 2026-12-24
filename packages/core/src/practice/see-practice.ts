import { PRACTICE_DANGERS } from "@zoonk/ai/tasks/practice/practice-marks";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../teams/access/define-teams-capability";
import { getPracticeHelp } from "./danger/get-practice-help";
import {
  type OpenRun,
  countedLines,
  lastState,
  playRun,
  readRun,
  runResultSchema,
} from "./practice-run";

const endSchema = z.object({
  counts: z.boolean(),
  danger: z.enum(PRACTICE_DANGERS).nullable(),
  /** The page's three goals, each with the position of the line that did it, or went against it. */
  goals: z.array(z.object({ goal: z.string(), isDone: z.boolean(), line: z.int().nullable() })),
  /** What they were hiding, once it went well. It's another next time. */
  hid: z.string().nullable(),
  how: z.enum(["agreed", "fedUp", "outOfTime", "personLeft", "danger", "dropped"]),
  /** Null until it's written, and for one with nothing to review. */
  review: runResultSchema.shape.review.unwrap(),
});

export type PracticeEnd = z.output<typeof endSchema>;

export function readEnd({ lines, page, result, run }: OpenRun): PracticeEnd | null {
  if (!run.endedAt || !run.ending) {
    return null;
  }

  const counted = countedLines(lines);
  const state = lastState(playRun({ lines, page }));
  const how = run.ending === "theyLeft" ? (result.leaves ?? "fedUp") : run.ending;

  return {
    counts: result.counts,
    danger: result.danger,
    goals: page.scene.goals.map((goal, index) => {
      const { brokenAt = null, metAt = null } = state.goals[index] ?? {};
      const at = brokenAt ?? metAt;

      return {
        goal,
        isDone: metAt !== null && brokenAt === null,
        line: at === null ? null : (counted[at]?.position ?? null),
      };
    }),
    hid: how === "agreed" ? page.scene.hides : null,
    how,
    review: result.review,
  };
}

const lineSchema = z.object({ call: z.string().nullable(), name: z.string(), url: z.string() });
const helpSchema = z.object({ emergency: z.string().nullable(), lines: z.array(lineSchema) });

/** One practice as its page shows it, while it goes on and once it ended. What they hide stays on our server. */
export const seePractice = defineOwnRead({
  input: z.strictObject({ runId: uuidSchema() }),
  name: "seePractice",
  output: z.object({
    channel: z.enum(["phone", "chat", "colleague"]),
    end: endSchema.nullable(),
    goals: z.array(z.string()),
    /** Where to get help in the company's country, once danger was said. */
    help: helpSchema.nullable(),
    isHard: z.boolean(),
    language: z.string(),
    lines: z.array(
      z.object({
        isDropped: z.boolean(),
        position: z.int(),
        /** Sent again with this, a line that never got its answer gets it. */
        requestId: z.string().nullable(),
        side: z.enum(["person", "other"]),
        words: z.string(),
      }),
    ),
    offer: z.string(),
    person: z.object({ about: z.string(), name: z.string(), relation: z.string() }),
    situationId: z.string().nullable(),
    story: z.string(),
    title: z.string(),
    workId: z.string().nullable(),
  }),
  run: async ({ db }, { runId }) => {
    const [open, company] = await Promise.all([readRun(db, runId), db.teamsCompany.findFirst()]);
    const { danger } = open.result;
    const { isHard, language, scene } = open.page;
    const { goals, offer, person, story, title } = scene;

    return {
      channel: open.run.channel,
      end: readEnd(open),
      goals,
      help: danger ? getPracticeHelp({ country: company?.country ?? null, danger }) : null,
      isHard,
      language,
      lines: open.lines,
      offer,
      person,
      situationId: open.run.situationId,
      story,
      title,
      workId: open.run.workId,
    };
  },
});

export type SeenPractice = z.output<typeof seePractice.output>;
