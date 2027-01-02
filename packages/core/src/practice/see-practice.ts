import { PRACTICE_DANGERS } from "@zoonk/ai/tasks/practice/practice-marks";
import { practicePersonSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { PRACTICE_MOODS } from "@zoonk/ai/tasks/practice/practice-turn";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../teams/access/define-teams-capability";
import { readWhoAsked } from "./asked-to-show";
import { readColleagueCode } from "./colleague-code";
import { getPracticeHelp } from "./danger/get-practice-help";
import { nameMood } from "./mood";
import {
  type OpenRun,
  countedLines,
  lastState,
  playRun,
  readRun,
  runResultSchema,
  shownLineSchema,
} from "./practice-run";

const endSchema = z.object({
  counts: z.boolean(),
  danger: z.enum(PRACTICE_DANGERS).nullable(),
  /** None once the first words are gone, since only all of them say which were done. */
  goals: z.array(z.object({ goal: z.string(), isDone: z.boolean(), line: z.int().nullable() })),
  /**
   * Only once it went well, since it's another next time. Null when they said all of it, or when the words
   * that would tell are gone.
   */
  hid: z.object({ isPartSaid: z.boolean(), words: z.string() }).nullable(),
  how: z.enum(["agreed", "fedUp", "outOfTime", "personLeft", "danger", "dropped"]),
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
  const isWhole = lines[0]?.position === 0;

  return {
    counts: result.counts,
    danger: result.danger,
    goals: (isWhole ? page.scene.goals : []).map((goal, index) => {
      const { brokenAt = null, metAt = null } = state.goals[index] ?? {};
      const at = brokenAt ?? metAt;

      return {
        goal,
        isDone: metAt !== null && brokenAt === null,
        line: at === null ? null : (counted[at]?.position ?? null),
      };
    }),
    hid:
      how === "agreed" && isWhole && state.reveal !== "all"
        ? { isPartSaid: state.reveal === "part", words: page.scene.hides }
        : null,
    how,
    review: result.review,
  };
}

const lineSchema = z.object({ call: z.string().nullable(), name: z.string(), url: z.string() });

const helpSchema = z.object({
  country: z.string().nullable(),
  emergency: z.string().nullable(),
  isListed: z.boolean(),
  lines: z.array(lineSchema),
});

/** What they hide stays on our server. */
export const seePractice = defineOwnRead({
  input: z.strictObject({ runId: uuidSchema() }),
  name: "seePractice",
  output: z.object({
    channel: z.enum(["phone", "chat", "colleague"]),
    code: z.string().nullable(),
    courseId: z.string().nullable(),
    end: endSchema.nullable(),
    goals: z.array(z.string()),
    help: helpSchema.nullable(),
    isHard: z.boolean(),
    language: z.string(),
    lines: z.array(shownLineSchema),
    /** As they are after the last thing they said, or as they left. */
    mood: z.enum(PRACTICE_MOODS),
    offer: z.string(),
    partner: z.string().nullable(),
    person: practicePersonSchema,
    side: z.enum(["answer", "play"]).nullable(),
    situationId: z.string().nullable(),
    story: z.string(),
    title: z.string(),
    tryOf: z.string().nullable(),
    whoAsked: z.string().nullable(),
    workId: z.string().nullable(),
  }),
  run: async ({ db, now }, { runId }) => {
    const [open, company] = await Promise.all([
      readRun(db, runId),
      db.query.teamsCompanies.findFirst(),
    ]);

    const course = open.run.workId
      ? await db.query.teamsWorks.findFirst({ where: { id: open.run.workId, kind: "training" } })
      : null;

    const { danger, partner } = open.result;
    const { isHard, language, scene, side = null, tryOf = null } = open.page;
    const { goals, offer, person, story, title } = scene;

    return {
      channel: open.run.channel,
      code: partner ? null : readColleagueCode({ now, run: open.run }),
      courseId: course?.id ?? null,
      end: readEnd(open),
      goals,
      help: danger ? getPracticeHelp({ country: company?.country ?? null, danger }) : null,
      isHard,
      language,
      lines: open.lines,
      mood: nameMood(open.run.mood),
      offer,
      partner: partner?.name ?? null,
      person,
      side,
      situationId: open.run.situationId,
      story,
      title,
      tryOf,
      whoAsked: await readWhoAsked(db, open.run.workId),
      workId: open.run.workId,
    };
  },
});

export type SeenPractice = z.output<typeof seePractice.output>;
