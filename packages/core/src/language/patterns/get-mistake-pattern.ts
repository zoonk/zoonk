import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type LearnerScope, getLearnerScope } from "../../learner/_utils/learner-scope";
import { type MistakePatternView, mistakePatternContentSchema } from "./pattern-contract";

export type MistakePatternResult =
  | { pattern: MistakePatternView; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/** A company's site shows only what one of its goals noticed. */
export function patternsOf({ organizationId, userId }: LearnerScope) {
  return { ...(organizationId && { goal: { organizationId } }), userId };
}

export async function findOwnedPattern({
  learner,
  patternId,
}: {
  learner: LearnerScope;
  patternId: string;
}) {
  if (!isUuid(patternId)) {
    return null;
  }

  const row = await prisma.mistakePattern.findFirst({
    where: { id: patternId, ...patternsOf(learner) },
  });

  const content = mistakePatternContentSchema.safeParse(row?.content);

  return row && content.success ? { content: content.data, row } : null;
}

export async function getMistakePattern(patternId: string): Promise<MistakePatternResult> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  const owned = await findOwnedPattern({ learner, patternId });

  if (!owned) {
    return { status: "notFound" };
  }

  const { content, row } = owned;

  return {
    pattern: {
      ...content,
      id: row.id,
      kind: row.kind,
      occurrences: content.examples.length,
      practiced: row.practicedAt !== null,
      title: row.title,
    },
    status: "ready",
  };
}
