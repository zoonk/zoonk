import { isCurrentEdition } from "@zoonk/core/library/exams/blueprint-reading";
import { type ExamIdentity, buildExamIdentityKey } from "@zoonk/core/library/exams/exam-identity";
import { findNamedExam } from "@zoonk/core/library/exams/find-named-exam";
import { findExamOfNotice, findSameExam } from "@zoonk/core/library/exams/find-same-exam";
import { type ExamBlueprint } from "@zoonk/db";

type ExamBlueprintLookup = {
  identity: ExamIdentity;
  identityKey: string;
  blueprintId: string | null;
  isCurrent: boolean;
};

function toStoredLookup({
  blueprint,
  ownerId,
}: {
  blueprint: ExamBlueprint;
  ownerId: string | null;
}): ExamBlueprintLookup {
  return {
    blueprintId: blueprint.id,
    identity: {
      board: blueprint.board,
      country: blueprint.country,
      language: blueprint.language,
      name: blueprint.name,
      ownerId,
      role: blueprint.role,
    },
    identityKey: blueprint.identityKey,
    isCurrent: isCurrentEdition({ blueprint, now: new Date() }),
  };
}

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

  return toStoredLookup({ blueprint, ownerId: identity.ownerId });
}

/** The lookup of a shared exam no search by name found, once its notice is known. */
export async function findExamOfNoticeStep({
  contentCountry,
  lookup,
  sourceId,
}: {
  contentCountry: string | null;
  lookup: ExamBlueprintLookup;
  sourceId: string | undefined;
}): Promise<ExamBlueprintLookup> {
  "use step";

  if (lookup.blueprintId || lookup.identity.ownerId || !sourceId) {
    return lookup;
  }

  const blueprint = await findExamOfNotice({ contentCountry, request: lookup.identity, sourceId });
  return blueprint ? toStoredLookup({ blueprint, ownerId: null }) : lookup;
}

export async function findNamedExamStep({
  country,
  name,
}: Parameters<typeof findNamedExam>[0]): Promise<string | null> {
  "use step";
  return findNamedExam({ country, name });
}
