import "server-only";
import { type ExamBlueprint, db } from "@zoonk/db";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { normalizeIdentityText, scopeIdentityKey } from "@zoonk/utils/identity-key";
import { examEditionSchema } from "./blueprint-contract";

export type ExamIdentity = {
  board: string | null;
  country: string;
  language: string;
  name: string;
  ownerId: string | null;
  role: string | null;
};

export function buildExamIdentityKey({
  country,
  name,
  ownerId,
  role,
}: {
  country: string | null;
  name: string;
  ownerId: string | null;
  role: string | null;
}): string {
  return scopeIdentityKey({
    key: `${country ?? ANY_COUNTRY}:${normalizeIdentityText([name, role].filter(Boolean).join(" "))}`,
    ownerId,
  });
}

export function findExamBlueprintByKey({
  identityKey,
  language,
}: {
  identityKey: string;
  language: string;
}): Promise<ExamBlueprint | null> {
  return db.query.examBlueprints
    .findFirst({ where: { identityKey, language } })
    .then((row) => row ?? null);
}

export async function getSharedExamIdentity(examBlueprintId: string): Promise<ExamIdentity | null> {
  const blueprint = await db.query.examBlueprints.findFirst({
    columns: {
      board: true,
      country: true,
      language: true,
      name: true,
      role: true,
      visibility: true,
    },
    where: { id: examBlueprintId },
  });

  if (!blueprint || blueprint.visibility !== "public") {
    return null;
  }

  return {
    board: blueprint.board,
    country: blueprint.country,
    language: blueprint.language,
    name: blueprint.name,
    ownerId: null,
    role: blueprint.role,
  };
}

/** The official document an exam was read from, on its own site. */
export async function getExamNoticeUrl(examBlueprintId: string): Promise<string | null> {
  const blueprint = await db.query.examBlueprints.findFirst({
    columns: { edition: true },
    where: { id: examBlueprintId },
  });

  return examEditionSchema.safeParse(blueprint?.edition).data?.noticeUrl ?? null;
}

/** `sourceIds` are the notice, then the corrections and annexes its last reading read with it. */
export async function getSharedExamNotice(
  examBlueprintId: string,
): Promise<{ identity: ExamIdentity; sourceIds: string[] } | null> {
  const [identity, blueprint] = await Promise.all([
    getSharedExamIdentity(examBlueprintId),
    db.query.examBlueprints.findFirst({
      columns: { edition: true, sourceId: true },
      where: { id: examBlueprintId },
    }),
  ]);

  if (!identity || !blueprint?.sourceId) {
    return null;
  }

  const read = examEditionSchema.safeParse(blueprint.edition).data?.sourceIds ?? [];

  return { identity, sourceIds: [...new Set([blueprint.sourceId, ...read])] };
}
