import "server-only";
import { issueEarnedCertificates } from "@zoonk/auth/certificate-issuance";
import { type TransactionClient } from "@zoonk/db";
import { findCovers } from "../../teams/cover/find-covers";

/**
 * Makes what somebody earned a certificate they can show, for good, when they have Plus: their own, or their
 * company's for what it covers. Every award calls it in its write. Callers hold the learner's lock.
 */
export async function issueCertificates(
  tx: TransactionClient,
  { now, userId }: { now: Date; userId: string },
): Promise<number> {
  const issued = await issueEarnedCertificates(tx, { now, plus: "check", userId });
  const covers = await findCovers(tx, { now, userId });

  if (covers.length === 0) {
    return issued;
  }

  const languages = covers.some((cover) => cover.languages === null)
    ? null
    : covers.flatMap((cover) => cover.languages ?? []);

  const covered = { covered: true, languages } as const;
  return issued + (await issueEarnedCertificates(tx, { now, plus: covered, userId }));
}
