import "server-only";
import { and, prisma, related } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getLearnerScope } from "../../learner/_utils/learner-scope";
import { canViewLibraryRow } from "../_utils/library-visibility";
import { givenTo } from "./own-sources";
import { SOURCE_COLUMNS } from "./source-columns";
import { withSourceReadStatus } from "./source-read-status";

/** An upload merged into a shared copy reads as that copy, for its owner only. */
async function findMergedSource(sourceId: string) {
  const learner = await getLearnerScope();

  if (!learner) {
    return null;
  }

  const { organizationId, userId } = learner;

  const redirect = await prisma.orm.public.SourceRedirect.where({ fromId: sourceId, userId })
    .where((moved) =>
      moved.to.some((source) =>
        source.learnerSources.some((link, tools) =>
          and(givenTo(organizationId)(link, tools), link.userId.eq(userId)),
        ),
      ),
    )
    .include("to", (source) => source.select(...SOURCE_COLUMNS))
    .first();

  return redirect ? withSourceReadStatus(related(redirect.to)) : null;
}

export async function getSource({ sourceId }: { sourceId: string }) {
  if (!isUuid(sourceId)) {
    return null;
  }

  const source = await prisma.orm.public.Source.where({ id: sourceId })
    .select(...SOURCE_COLUMNS)
    .first();

  if (!source) {
    return findMergedSource(sourceId);
  }

  return (await canViewLibraryRow(source, "source")) ? withSourceReadStatus(source) : null;
}
