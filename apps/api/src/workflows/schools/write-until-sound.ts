import { type Finding } from "@zoonk/core/library/official-units/school-unit-contract";
import { type Drafted, type Swapped } from "@zoonk/core/library/official-units/swap-words";
import { repeatUntil } from "../_shared/repeat-until";

/** What two rewrites don't clear, a third rarely does. */
const MAX_REWRITES = 2;
/** Swapping words costs one more reading, so it gets a few more turns than writing again. */
const MAX_ROUNDS = 5;

/** What its readers found, and the same draft with their own words in it and what they leave for the writer. */
type Judged<Draft extends Drafted, Found extends Finding> = {
  findings: Found[];
  swapped: Swapped<Draft, Found>;
};

type Round<Draft, Reading> = { draft: Draft; fixes: number; reading: Reading; rewrites: number };

/**
 * A draft nobody would be left standing with. Words a reader gave are put in as they are, and only a problem in
 * the idea is written again. After the first draft, only what would stop a teacher sends it back, since readers
 * always find one more thing to like better. Whoever calls it decides what to do with one that still can't be given.
 */
export async function writeUntilSound<
  Draft extends Drafted,
  Found extends Finding,
  Reading extends Judged<Draft, Found>,
>({
  judge,
  rewrite,
  stops,
  writeFirst,
}: {
  /** `earlier` is what the last reading found, and `round` counts from 0. */
  judge: (read: { draft: Draft; earlier?: Found[]; round: number }) => Promise<Reading>;
  rewrite: (fix: { draft: Draft; findings: Found[]; round: number }) => Promise<Draft>;
  /** Whether it keeps the whole of it from a teacher. */
  stops: (finding: Found) => boolean;
  writeFirst: () => Promise<Draft>;
}): Promise<Round<Draft, Reading>> {
  const hasStop = (findings: readonly Found[]) => findings.some((finding) => stops(finding));

  const start = async (): Promise<Round<Draft, Reading>> => {
    const draft = await writeFirst();
    return { draft, fixes: 0, reading: await judge({ draft, round: 0 }), rewrites: 0 };
  };

  const fix = async (previous: Round<Draft, Reading>): Promise<Round<Draft, Reading>> => {
    const {
      findings,
      swapped: { draft: swapped, left },
    } = previous.reading;

    const round = previous.fixes + 1;
    // On the first draft everything found is worth writing again for; after it, only what stops it.
    const needsRewrite = previous.fixes === 0 ? left.length > 0 : hasStop(left);

    const draft = needsRewrite ? await rewrite({ draft: swapped, findings: left, round }) : swapped;

    return {
      draft,
      fixes: round,
      reading: await judge({ draft, earlier: findings, round }),
      rewrites: previous.rewrites + (needsRewrite ? 1 : 0),
    };
  };

  /** Whether another turn could still help: one at its last rewrite only takes swapped words. */
  const isDone = ({ fixes, reading: { findings, swapped }, rewrites }: Round<Draft, Reading>) =>
    fixes === 0
      ? findings.length === 0
      : !hasStop(findings) || (rewrites === MAX_REWRITES && hasStop(swapped.left));

  return repeatUntil({
    done: isDone,
    run: (previous) => (previous ? fix(previous) : start()),
    times: MAX_ROUNDS,
  });
}
