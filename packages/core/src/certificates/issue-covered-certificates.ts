import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { listAccounts } from "../teams/cover/list-accounts";
import { issueCertificates } from "./_utils/issue-certificates";

/** Whoever works at a company and earned something they can't show yet. Only a sweep reads it, never the company. */
export async function listLockedCertificateOwners(organizationId: string): Promise<string[]> {
  const locked = await db
    .selectDistinct({ userId: tables.certificates.userId })
    .from(tables.certificates)
    .where(
      matching.certificates({
        issuedAt: { isNull: true },
        userId: { in: await listAccounts(organizationId) },
      }),
    );

  return locked.flatMap(({ userId }) => userId ?? []);
}

/** What they earned before their company covered them becomes theirs to show, for good. */
export async function issueCoveredCertificates(userId: string): Promise<void> {
  await writeLearnerChange({ userId }, async (tx) => {
    const issued = await issueCertificates(tx, { now: new Date(), userId });
    return issued > 0 ? true : unchanged(false);
  });
}
