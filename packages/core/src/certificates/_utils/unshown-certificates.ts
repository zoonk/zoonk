import "server-only";
import { db } from "@zoonk/db";
import { type OwnedCertificateFacts } from "../certificate-contract";
import { CERTIFICATE_FACTS_INCLUDE, toOwnedCertificateFacts } from "./certificate-facts";

/** Completion results carry these until the learner closes their moment, so a retry shows it again. */
export async function loadUnshownCertificates(userId: string): Promise<OwnedCertificateFacts[]> {
  const rows = await db.query.certificates.findMany({
    ...CERTIFICATE_FACTS_INCLUDE,
    orderBy: { createdAt: "asc" },
    where: { completedOn: { isNotNull: true }, shownAt: { isNull: true }, userId },
  });

  return rows.map((row) => toOwnedCertificateFacts(row));
}
