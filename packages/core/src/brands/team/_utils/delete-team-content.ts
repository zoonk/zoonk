import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { deleteUploadedBlob } from "../../../library/sources/upload-blob";
import { TEAM_COURSE, endTeamStudy } from "./end-team-study";

const onlyId = { select: { id: true } } as const;

/**
 * For a company's page that changes hands. Whoever proved its address may be a stranger, and being
 * its owner opens everything its team could, archived or not, so what the last team kept to itself
 * is deleted with the history of its changes. Call it once the last members are gone, and delete
 * the files it returns after the transaction.
 */
export async function deleteTeamContent(
  tx: TransactionClient,
  organizationId: string,
): Promise<string[]> {
  await endTeamStudy(tx, { organizationId });

  const own = { organizationId, ownerId: null, visibility: "private" } as const;
  const ofTeam = { ...TEAM_COURSE, organizationId };

  const ofItems = {
    OR: [{ teamOnly: true }, { skill: own }, { steps: { some: { lesson: own } } }],
    organizationId,
  };

  const [documents, ...content] = await Promise.all([
    tx.brandDocument.findMany({ where: { audience: "team", organizationId } }),
    tx.course.findMany({ ...onlyId, where: ofTeam }),
    tx.chapter.findMany({ ...onlyId, where: own }),
    tx.lesson.findMany({ ...onlyId, where: own }),
    tx.item.findMany({ ...onlyId, where: ofItems }),
    tx.skill.findMany({ ...onlyId, where: own }),
    tx.mediaAsset.findMany({ ...onlyId, where: own }),
  ]);

  const units = [...documents, ...content.flat()].map((row) => row.id);

  await tx.contentFix.deleteMany({ where: { organizationId, unitId: { in: units } } });

  await tx.item.deleteMany({ where: ofItems });
  await tx.lesson.deleteMany({ where: own });
  await tx.chapter.deleteMany({ where: own });
  await tx.course.deleteMany({ where: ofTeam });
  await tx.skill.deleteMany({ where: own });
  await tx.mediaAsset.deleteMany({ where: own });
  await tx.brandDocument.deleteMany({ where: { audience: "team", organizationId } });
  await tx.source.deleteMany({ where: own });

  return documents.flatMap(({ origin, url }) => (origin === "upload" && url ? [url] : []));
}

/** Nothing opens these files anymore, so one that stays is reported, never undone. */
export async function deleteTeamFiles(files: readonly string[]): Promise<void> {
  await Promise.all(
    files.map(async (file) => {
      const { error } = await safeAsync(() => deleteUploadedBlob(file));

      if (error) {
        reportFailure("A company's private file stayed after its page changed hands", { error });
      }
    }),
  );
}
