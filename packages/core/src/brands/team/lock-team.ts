import { type TransactionClient, prisma } from "@zoonk/db";

/** Changes to one company's team run one at a time, so two of them can't remove its last owner. */
export function withTeamLocked<Result>(
  organizationId: string,
  run: (tx: TransactionClient) => Promise<Result>,
): Promise<Result> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${organizationId}::uuid FOR NO KEY UPDATE`;
    return run(tx);
  });
}
