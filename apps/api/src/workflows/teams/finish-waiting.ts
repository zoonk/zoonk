async function finishLotStep(input: { after?: string; organizationId: string }) {
  "use step";

  const { finishWaiting: finishLot } = await import("@zoonk/core/teams/work/finish-waiting");

  return finishLot(input);
}

/** Some at a time, so a company of thousands never asks for one long write. */
export async function finishWaiting(organizationId: string, after?: string): Promise<void> {
  const next = await finishLotStep({ after, organizationId });

  if (next) {
    await finishWaiting(organizationId, next);
  }
}
