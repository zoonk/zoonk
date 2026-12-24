async function finishLotStep(input: { after?: string; organizationId: string }) {
  "use step";

  const { finishWithoutPractice: finishLot } =
    await import("@zoonk/core/teams/work/finish-without-practice");

  return finishLot(input);
}

/** Some at a time, so a company of thousands never asks for one long write. */
export async function finishWithoutPractice(organizationId: string, after?: string): Promise<void> {
  const next = await finishLotStep({ after, organizationId });

  if (next) {
    await finishWithoutPractice(organizationId, next);
  }
}
