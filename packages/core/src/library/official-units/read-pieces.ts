import "server-only";
import { readAsStudent } from "@zoonk/ai/tasks/schools/read-as-student";
import { type Finding } from "./school-unit-contract";
import { toSwap } from "./swap-words";

type Reading = Omit<Parameters<typeof readAsStudent>[0], "pieces">;

/** A tired student's reading of each text, in the order they get them, and which piece each problem is in. */
export async function readPiecesAsStudent<Piece extends string>({
  pieces,
  ...reading
}: Reading & { pieces: readonly { piece: Piece; text: string }[] }): Promise<Finding<Piece>[]> {
  const { data } = await readAsStudent({ ...reading, pieces: pieces.map(({ text }) => text) });

  return data.problems.flatMap(({ fix, problem, quote, replacement, stops, where }) => {
    const read = pieces[where - 1];

    return read
      ? [
          {
            piece: read.piece,
            problem: `"${quote}": ${problem} Fix: ${fix}`,
            reviewer: "student" as const,
            stops,
            swap: toSwap({ quote, replacement }),
          },
        ]
      : [];
  });
}
