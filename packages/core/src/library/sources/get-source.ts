import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getLearnerScope } from "../../learner/_utils/learner-scope";
import { canViewLibraryRow } from "../_utils/library-visibility";
import { givenTo } from "./own-sources";
import { withSourceReadStatus } from "./source-read-status";

/** An upload merged into a shared copy reads as that copy, for its owner only. */
async function findMergedSource(sourceId: string) {
  const learner = await getLearnerScope();

  if (!learner) {
    return null;
  }

  const { organizationId, userId } = learner;

  const redirect = await db.query.sourceRedirects.findFirst({
    where: {
      fromId: sourceId,
      to: { learnerSources: { ...givenTo(organizationId), userId } },
      userId,
    },
    with: { to: { columns: { extractedText: false } } },
  });

  return redirect ? withSourceReadStatus(redirect.to) : null;
}

export async function getSource({ sourceId }: { sourceId: string }) {
  if (!isUuid(sourceId)) {
    return null;
  }

  const source = await db.query.sources.findFirst({
    columns: { extractedText: false },
    where: { id: sourceId },
  });

  if (!source) {
    return findMergedSource(sourceId);
  }

  return (await canViewLibraryRow(source, "source")) ? withSourceReadStatus(source) : null;
}
