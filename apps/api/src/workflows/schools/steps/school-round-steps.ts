import { followRound, takeRoundsToFollow } from "@zoonk/core/schools/rounds/follow-round";

type Followed = Awaited<ReturnType<typeof takeRoundsToFollow>>[number];

export async function takeSchoolRoundsStep(): Promise<Followed[]> {
  "use step";

  return takeRoundsToFollow(new Date());
}

/** Several schools a step, one after the other: each is a transaction of its own, and doing one twice changes nothing. */
export async function followSchoolRoundsStep(owed: readonly Followed[]): Promise<void> {
  "use step";

  for (const one of owed) {
    // oxlint-disable-next-line no-await-in-loop -- One school after another.
    await followRound({ ...one, now: new Date() });
  }
}
