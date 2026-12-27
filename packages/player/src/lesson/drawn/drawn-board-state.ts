/** `tried`: the endings already tapped for the situation being asked about, none of them its own. */
export type BoardProgress = {
  firstTaps: Readonly<Record<string, string>>;
  landed: number;
  tried: readonly string[];
};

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
