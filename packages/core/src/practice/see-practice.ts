import { PRACTICE_DANGERS } from "@zoonk/ai/tasks/practice/practice-marks";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../teams/access/define-teams-capability";
import { type OwnDb } from "../teams/access/own-db";
import { readTimeZone } from "../teams/lessons/returns";
import { readWhoAsked } from "./asked-to-show";
import { readColleagueCode } from "./colleague-code";
import { listComingBack } from "./coming-back";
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
  /**
   * The page's three goals, each with the position of the line that did it, or went against it. None once the
   * first words are gone, since only all of them say which were done.
   */
  goals: z.array(z.object({ goal: z.string(), isDone: z.boolean(), line: z.int().nullable() })),
  /**
   * What they were hiding, once it went well: it's another next time. None when they said all of it, or when the
   * words that would tell are gone.
   */
  hid: z.object({ isPartSaid: z.boolean(), words: z.string() }).nullable(),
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

/** Only while that day is still ahead: after it, Today says so. */
async function readComesBack({
  db,
  now,
  situationId,
}: {
  db: OwnDb;
  now: Date;
  situationId: string | null;
}): Promise<{ day: Date; today: Date } | null> {
  if (!situationId) {
    return null;
  }

  const [runs, timeZone, company] = await Promise.all([
    db.practiceRun.findMany({ where: { situationId } }),
    readTimeZone(db),
    db.teamsCompany.findFirst(),
  ]);

  const today = getDateInTimeZone({ date: now, timeZone });
  const [back] = company?.chatsOn ? listComingBack(runs, timeZone) : [];
  return back && back.day > today ? { day: back.day, today } : null;
}

/** One practice as its page shows it, while it goes on and once it ended. What they hide stays on our server. */
export const seePractice = defineOwnRead({
  input: z.strictObject({ runId: uuidSchema() }),
  name: "seePractice",
  output: z.object({
    channel: z.enum(["phone", "chat", "colleague"]),
    /** What a colleague types on their own phone to be the other side. Null once they did. */
    code: z.string().nullable(),
    /** The day somebody new comes about the same thing. */
    comesBack: z.object({ day: z.date(), today: z.date() }).nullable(),
    /** The course it's part of, by the work they take it in. */
    courseId: z.string().nullable(),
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
    /** The colleague on the other phone. */
    partner: z.string().nullable(),
    person: z.object({ about: z.string(), name: z.string(), relation: z.string() }),
    side: z.enum(["answer", "play"]).nullable(),
    situationId: z.string().nullable(),
    story: z.string(),
    title: z.string(),
    /** The situation they wrote and are only trying. */
    tryOf: z.string().nullable(),
    /** Who gave it and asked to be shown one. */
    whoAsked: z.string().nullable(),
    workId: z.string().nullable(),
  }),
  run: async ({ db, now }, { runId }) => {
    const [open, company] = await Promise.all([readRun(db, runId), db.teamsCompany.findFirst()]);

    const course = open.run.workId
      ? await db.teamsWork.findFirst({ where: { id: open.run.workId, kind: "training" } })
      : null;

    const { danger, partner } = open.result;
    const { isHard, language, scene, side = null, tryOf = null } = open.page;
    const { goals, offer, person, story, title } = scene;

    return {
      channel: open.run.channel,
      code: partner ? null : readColleagueCode({ now, run: open.run }),
      comesBack: await readComesBack({ db, now, situationId: open.run.situationId }),
      courseId: course?.id ?? null,
      end: readEnd(open),
      goals,
      help: danger ? getPracticeHelp({ country: company?.country ?? null, danger }) : null,
      isHard,
      language,
      lines: open.lines,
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
