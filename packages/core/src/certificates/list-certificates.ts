import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import {
  getCertificatesCacheTag,
  getUserProgressCacheTag,
  getUserSessionCacheTag,
} from "../cache/tags";
import { getSession } from "../users/get-session";
import { toOwnedCertificateFacts, withCertificateFacts } from "./_utils/certificate-facts";
import { type OwnedCertificateFacts } from "./certificate-contract";

export type CertificateListResult =
  | { certificates: OwnedCertificateFacts[]; status: "ready" }
  | { status: "unauthorized" };

/** Latest finished first. A rename expires the session tag, and progress writes are where certificates are earned. */
export async function listCurrentUserCertificates(): Promise<CertificateListResult> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  cacheTag(
    getCertificatesCacheTag(userId),
    getUserProgressCacheTag(userId),
    getUserSessionCacheTag(userId),
  );

  const rows = await prisma.orm.public.Certificate.where({ userId })
    // The rows one claim writes share a creation time; their time-ordered ids keep them apart.
    .orderBy([(row) => row.completedOn.desc(), (row) => row.id.desc()])
    .with(withCertificateFacts)
    .all();

  return { certificates: rows.map((row) => toOwnedCertificateFacts(row)), status: "ready" };
}
