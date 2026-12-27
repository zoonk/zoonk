import { z } from "zod";

/** `tried`: the endings already tapped for the situation being asked about, none of them its own. */
export const boardProgressSchema = z.object({
  firstTaps: z.record(z.string(), z.string()),
  landed: z.int().nonnegative(),
  tried: z.array(z.string()),
});

export type BoardProgress = z.infer<typeof boardProgressSchema>;

export function tapEnding({
  groupId,
  progress: { firstTaps, landed, tried },
  situation,
}: {
  groupId: string;
  progress: BoardProgress;
  situation: { groupId: string; id: string };
}): BoardProgress {
  const taps = { [situation.id]: groupId, ...firstTaps };

  return groupId === situation.groupId
    ? { firstTaps: taps, landed: landed + 1, tried: [] }
    : { firstTaps: taps, landed, tried: [...tried, groupId] };
}
