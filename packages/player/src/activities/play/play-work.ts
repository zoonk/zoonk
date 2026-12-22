import { type PlayedSet } from "@zoonk/core/library/instruments/play-contract";
import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { z } from "zod";
import { partSequence } from "./play-sequence";

const playMarkSchema = z.enum(["along", "heard", "helped", "missed", "rest"]);

/** `helped`: only help got through it. `missed`: the beat went on without it. */
export type PlayMark = z.infer<typeof playMarkSchema>;

/** What an unfinished set keeps, to open again where it was. */
export const playWorkSchema = z.object({
  isAlong: z.boolean(),
  /** The set was listened to at some point, so Play along took over from it. */
  listened: z.boolean(),
  marks: z.array(z.array(playMarkSchema)),
  part: z.int().min(0),
  /** Semitones from the written key to the one the learner hummed; null until they do. */
  transpose: z.number().nullable(),
});

export type PlayWork = z.infer<typeof playWorkSchema>;

export function newPlayWork({ parts }: Pick<PlayScore, "parts">): PlayWork {
  return { isAlong: false, listened: false, marks: parts.map(() => []), part: 0, transpose: null };
}

export function countMarks({ marks }: PlayWork): number {
  return marks.flat().length;
}

/** The set was played to its end, whether or not its answer was sent. */
export function isPlayedOut({
  parts,
  work: { marks },
}: Pick<PlayScore, "parts"> & { work: PlayWork }): boolean {
  return parts.every((part, index) => marks[index]?.length === partSequence(part).length);
}

function heardShare(marks: readonly PlayMark[]): number {
  const played = marks.filter((mark) => mark !== "rest");

  return played.length === 0 ? 0 : played.filter((mark) => mark === "heard").length / played.length;
}

export function toPlayedSet({
  parts,
  work,
}: Pick<PlayScore, "parts"> & { work: PlayWork }): PlayedSet {
  return {
    listened: work.listened,
    parts: parts.map(({ key, tempo }, index) => {
      const marks = work.marks[index] ?? [];

      return {
        heard: heardShare(marks),
        helped: marks.filter((mark) => mark === "helped").length,
        key,
        switched: work.listened && marks.includes("along"),
        tempo,
      };
    }),
  };
}
