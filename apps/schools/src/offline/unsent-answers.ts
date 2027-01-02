import { type TestAnswer } from "@zoonk/core/schools/tests/own-questions";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { forget, keep, readKept } from "./kept-store";

/** What a student said that the school doesn't have yet. */
export type UnsentAnswer = {
  /** Null once they cleared what they had said. */
  answer: TestAnswer | null;
  /** When they said it, by the server's clock. */
  at: string;
  durationMs: number;
  submissionId: string;
};

const PREFIX = "test:";

/** Keeps what's unsent of one test, by question, so a page that closes with the line down loses nothing. */
export function keepUnsent({
  unsent,
  workId,
}: {
  unsent: ReadonlyMap<string, UnsentAnswer>;
  workId: string;
}): void {
  const name = `${PREFIX}${workId}`;

  void safeAsync(() =>
    unsent.size > 0 ? keep({ isUnsent: true, name, value: [...unsent] }) : forget(name),
  ).then(({ error }) => {
    if (error) {
      logWarning("An answer that's on its way is only in this page's memory:", error);
    }
  });
}

/** What an earlier page of the same test left on this device. */
export async function readUnsent(workId: string): Promise<[string, UnsentAnswer][]> {
  const { data, error } = await safeAsync(() => readKept(`${PREFIX}${workId}`));

  if (error) {
    logWarning("This device couldn't read the answers it kept:", error);
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only `keepUnsent` writes under this name.
  return (data?.[0]?.value ?? []) as [string, UnsentAnswer][];
}
