import { isCurrentEdition } from "@zoonk/core/library/exams/blueprint-reading";
import { type ExamIdentity, buildExamIdentityKey } from "@zoonk/core/library/exams/exam-identity";
import { findNamedExam } from "@zoonk/core/library/exams/find-named-exam";
import { findExamOfNotice, findSameExam } from "@zoonk/core/library/exams/find-same-exam";

type ExamBlueprintLookup = {
  identity: ExamIdentity;
  identityKey: string;
  blueprintId: string | null;
  isCurrent: boolean;
};

export async function findExamBlueprintStep({
  contentCountry,
  identity,
  linkedBlueprintId,
  searchTerms,
}: {
  contentCountry: string | null;
  identity: ExamIdentity;
  linkedBlueprintId: string | null;
  searchTerms: string[];
}): Promise<ExamBlueprintLookup> {
  "use step";

  const blueprint = await findSameExam({
    contentCountry,
    linkedBlueprintId,
    request: identity,
    searchTerms,
  });

  if (!blueprint) {
    return {
      blueprintId: null,
      // A learner's plan can name any board, which isn't part of the key other learners find the exam by.
      identity: { ...identity, board: null },
      identityKey: buildExamIdentityKey(identity),
      isCurrent: false,
    };
  }

  return {
    blueprintId: blueprint.id,
    identity: {
      board: blueprint.board,
      country: blueprint.country,
      language: blueprint.language,
      name: blueprint.name,
      ownerId: identity.ownerId,
      role: blueprint.role,
    },
    identityKey: blueprint.identityKey,
    isCurrent: isCurrentEdition({ blueprint, now: new Date() }),
  };
}

export async function findExamOfNoticeStep(
  input: Parameters<typeof findExamOfNotice>[0],
): Promise<string | null> {
  "use step";

  const blueprint = await findExamOfNotice(input);
  return blueprint?.id ?? null;
}

export async function findNamedExamStep({
  country,
  name,
}: Parameters<typeof findNamedExam>[0]): Promise<string | null> {
  "use step";
  return findNamedExam({ country, name });
}
