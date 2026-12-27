// The staff command runs this file from source, so it imports nothing.

/** Small enough for one request, a third of what a server takes. */
export const LONGEST_PART = 2000;
/** A list that lost this much since the last one is a broken file, not schools closing. */
const FEWEST_KEPT = 0.8;

type Counts = { added: number; changed: number; same: number };

/** One list's load, in as many requests as it takes. Without `apply` nothing is written. */
export type SendListStep<Line> = {
  finish: (said: { startedAt: string; total: number }) => Promise<{ removed: number }>;
  keep: (said: { lines: Line[]; startedAt: string }) => Promise<Counts>;
  start: () => Promise<{ known: number; startedAt: string }>;
};

/** Why nothing may leave the list after this file, or null when it's whole. */
export function describeBrokenFile({
  known,
  total,
}: {
  known: number;
  total: number;
}): string | null {
  return total > 0 && total >= known * FEWEST_KEPT
    ? null
    : `The list had ${known} schools and this file has ${total}, so the file looks broken. No school was removed.`;
}

/**
 * Sends a list a part at a time. The schools that left it go in the last step, which only a file read to its end
 * reaches. Stopping anywhere leaves a list that's part old and part new, and running it again finishes it.
 */
export async function sendOfficialList<Line extends { number: string }>({
  apply,
  lines,
  onPart,
  send,
}: {
  apply: boolean;
  lines: AsyncIterable<Line>;
  onPart?: (sent: number) => void;
  send: SendListStep<Line>;
}): Promise<Counts & { removed: number; total: number }> {
  const { known, startedAt } = await send.start();
  const sent = new Set<string>();
  const counts = { added: 0, changed: 0, same: 0 };
  let part: Line[] = [];

  const flush = async () => {
    const { added, changed, same } = await send.keep({ lines: part, startedAt });
    counts.added += added;
    counts.changed += changed;
    counts.same += same;
    part = [];
    onPart?.(sent.size);
  };

  for await (const line of lines) {
    if (!sent.has(line.number)) {
      sent.add(line.number);
      part.push(line);
    }

    if (part.length === LONGEST_PART) {
      await flush();
    }
  }

  if (part.length > 0) {
    await flush();
  }

  const total = sent.size;
  const broken = describeBrokenFile({ known, total });

  if (broken) {
    throw new Error(broken);
  }

  const { removed } = apply
    ? await send.finish({ startedAt, total })
    : { removed: known - counts.changed - counts.same };

  return { ...counts, removed, total };
}
