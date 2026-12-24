import "server-only";
import { prisma } from "@zoonk/db";
import { type OwnedCertificateFacts } from "../certificate-contract";
import { toOwnedCertificateFacts, withCertificateFacts } from "./certificate-facts";

/** Completion results carry these until the learner closes their moment, so a retry shows it again. */
export async function loadUnshownCertificates(userId: string): Promise<OwnedCertificateFacts[]> {
  const rows = await prisma.orm.public.Certificate.where({ shownAt: null, userId })
    .orderBy((row) => row.createdAt.asc())
    .with(withCertificateFacts)
    .all();

  return rows.map((row) => toOwnedCertificateFacts(row));
}
