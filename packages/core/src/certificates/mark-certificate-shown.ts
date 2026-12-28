import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { markLearnerChanged } from "../learner/_utils/mark-learner-changed";
import { getSession } from "../users/get-session";
import { normalizeCertificateCode } from "./certificate-contract";

export type CertificateShownResult = { status: "notFound" | "ready" | "unauthorized" };

/** Keeps the first time. Expires no cache tag: rerendering would close the moment on screen. */
export async function markCertificateShown(code: string): Promise<CertificateShownResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const normalized = normalizeCertificateCode(code);

  if (!normalized) {
    return { status: "notFound" };
  }

  const userId = session.user.id;

  const found = await db.transaction(async (tx) => {
    await markLearnerChanged(tx, { userId });

    await tx
      .update(tables.certificates)
      .set({ shownAt: new Date() })
      .where(
        matching.certificates({
          code: normalized,
          completedOn: { isNotNull: true },
          shownAt: { isNull: true },
          userId,
        }),
      );

    return tx.$count(
      tables.certificates,
      matching.certificates({ code: normalized, completedOn: { isNotNull: true }, userId }),
    );
  });

  return { status: found > 0 ? "ready" : "notFound" };
}
