import "server-only";
import { type Goal, and, jsonAt, prisma } from "@zoonk/db";
import { getContentLocale } from "@zoonk/utils/locale";
import { z } from "zod";
import { instrumentIdentityKey } from "../library/instruments/contract";
import { type MethodPart, toPlayFields } from "../library/instruments/instrument-course-content";
import { methodOf } from "../library/instruments/method/method-of";
import {
  type InstrumentId,
  type PlayFields,
  partSkillKey,
  playedSetSchema,
} from "../library/instruments/play-contract";
import { methodWords } from "../library/instruments/words/method-words";
import { toMinutes } from "../sessions/block-minutes";
import { getHeard, isPlayedClean } from "./grade-played-part";

/** A step that waits for the learner takes about this many times its written length. */
const WAITING_FACTOR = 3;
const SECONDS_PER_MINUTE = 60;

const TEMPO_STEP = 8;
/** How far from the tempo it was taught at a part may drift. */
const SLOWEST = 0.75;
const FASTEST = 1.5;
const MIN_TEMPO = 40;
const MAX_TEMPO = 160;

const playedAnswerSchema = z.object({
  ...playedSetSchema.shape.parts.element.shape,
  listened: playedSetSchema.shape.listened,
});

type PartHistory = z.infer<typeof playedAnswerSchema>;

export type PlaySkill = {
  /** Null for a part the learner hasn't played. */
  last: ReadonlyMap<string, PartHistory>;
  /** The lesson it was taught in, in the path's order. */
  lesson: number;
  /** Its own parts, in the order its lesson teaches them. */
  parts: MethodPart[];
  skillId: string;
};

/** The skills' parts from the method, with how each was last played. */
export async function loadPlaySkills({
  instrument,
  language,
  skillIds,
  userId,
}: Pick<Goal, "language" | "userId"> & {
  instrument: InstrumentId;
  skillIds: readonly string[];
}): Promise<PlaySkill[]> {
  const [skills, attempts] = await Promise.all([
    prisma.orm.public.Skill.where((row) => and(row.id.in([...skillIds]), row.language.eq(language)))
      .select("id", "identityKey")
      .all(),
    prisma.orm.public.Attempt.where((row, tools) =>
      and(
        jsonAt(tools, row.answer, ["kind"]).eq("played"),
        row.skillId.in([...skillIds]),
        row.userId.eq(userId),
      ),
    )
      .orderBy([(row) => row.answeredAt.desc(), (row) => row.id.desc()])
      .select("answer", "skillId")
      .all(),
  ]);

  const last = new Map<string, PartHistory>();

  for (const { answer } of attempts) {
    const history = playedAnswerSchema.safeParse(answer).data;

    if (history && !last.has(history.key)) {
      last.set(history.key, history);
    }
  }

  const idOf = new Map(skills.map((skill) => [skill.identityKey, skill.id]));

  return methodOf(instrument).flatMap((lesson, index) => {
    const skillId = idOf.get(instrumentIdentityKey({ instrument, key: lesson.key }));
    const parts = lesson.play.filter((part) => partSkillKey(part.key) === lesson.key);
    return skillId && parts.length > 0 ? [{ last, lesson: index, parts, skillId }] : [];
  });
}

function heardOf({ last }: PlaySkill, part: MethodPart): number {
  const history = last.get(part.key);
  return history ? getHeard({ listened: history.listened, part: history }) : 0;
}

/** The part of a skill that needs playing most: the least heard, and of equals the last taught. */
export function pickPart(skill: PlaySkill): MethodPart | undefined {
  const least = Math.min(...skill.parts.map((part) => heardOf(skill, part)));
  return skill.parts.findLast((part) => heardOf(skill, part) === least);
}

/** The least heard first; skills come in the path's order, which equals keep. */
export function leastHeardFirst(skills: readonly PlaySkill[]): PlaySkill[] {
  const heard = (skill: PlaySkill) => {
    const part = pickPart(skill);
    return part ? heardOf(skill, part) : 0;
  };

  return skills.toSorted((a, b) => heard(a) - heard(b));
}

/** A part on the beat starts a step faster than its last clean run and a step slower than a rough one. */
function withTempo({ last }: PlaySkill, part: MethodPart): MethodPart {
  const history = last.get(part.key);

  if (part.pace !== "beat" || !history || !history.listened) {
    return part;
  }

  const clean = isPlayedClean({ listened: history.listened, part: history });
  const next = history.tempo + (clean ? TEMPO_STEP : -TEMPO_STEP);

  const slowest = Math.max(MIN_TEMPO, part.tempo * SLOWEST);
  const fastest = Math.min(MAX_TEMPO, part.tempo * FASTEST);
  return { ...part, tempo: Math.round(Math.min(fastest, Math.max(slowest, next))) };
}

export type PickedPart = { part: MethodPart; skill: PlaySkill };

function getPartSeconds({ pace, steps, tempo, times }: MethodPart): number {
  const beats = steps.reduce((sum, step) => sum + step.beats, 0) * times;
  const seconds = (beats * SECONDS_PER_MINUTE) / tempo;
  return pace === "free" ? seconds * WAITING_FACTOR : seconds;
}

export type BuiltPlaySet = { fields: PlayFields; minutes: number; skillIds: string[] };

/** Null when there's nothing to play. */
export function buildPlaySet({
  instrument,
  language,
  picked,
}: {
  instrument: InstrumentId;
  language: string;
  picked: readonly PickedPart[];
}): BuiltPlaySet | null {
  const locale = getContentLocale(language);

  if (!locale || picked.length === 0) {
    return null;
  }

  const parts = picked.map(({ part, skill }) => withTempo(skill, part));
  const seconds = parts.reduce((sum, part) => sum + getPartSeconds(part), 0);

  return {
    fields: toPlayFields({ instrument, parts, words: methodWords(locale) }),
    minutes: toMinutes(seconds / SECONDS_PER_MINUTE),
    skillIds: [...new Set(picked.map(({ skill }) => skill.skillId))],
  };
}
