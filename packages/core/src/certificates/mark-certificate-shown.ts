import "server-only";
import { countRows, prisma } from "@zoonk/db";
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

  const found = await prisma.transaction(async (tx) => {
    await markLearnerChanged(tx, { userId });

    await tx.orm.public.Certificate.where({
      code: normalized,
      shownAt: null,
      userId,
    }).updateAndCount({ shownAt: new Date() });

    return countRows(tx.orm.public.Certificate.where({ code: normalized, userId }));
  });

  return { status: found > 0 ? "ready" : "notFound" };
}
