import { db } from "@zoonk/db";
import { DASHBOARD_CLIENT } from "../../../companies/company-caller";
import { type CompanyAuthor } from "../../../companies/get-company-editor";
import { AUTHOR, nameAuthors } from "../../../companies/name-authors";
import { contentFixChangesSchema } from "../../../content-fixes/contract";
import {
  type ChangeKind,
  type ChangedWords,
  readChangeKind,
  readChangedWords,
} from "../../changes/_utils/changed-words";
import { loadReviewNames } from "../../changes/_utils/review-names";

const HISTORY_READ = 40;
const HISTORY_SHOWN = 20;

export type LessonChange = {
  at: string;
  /** What undoes it: all of it when it was published here, where one press changes only this lesson. */
  id: { batchId: string } | { fixId: string };
  /** What happened to the lesson, for a change that says nothing in words. */
  kind: ChangeKind | null;
  lines: ChangedWords[];
  proposer: { image: string | null; name: string } | null;
  undone: boolean;
  /** A tool proposed it for them, such as Claude. */
  viaTool: boolean;
};

function findApplied({
  itemIds,
  lessonId,
  organizationId,
  skillIds,
}: {
  itemIds: string[];
  lessonId: string;
  organizationId: string;
  skillIds: string[];
}) {
  return db.query.contentFixes.findMany({
    limit: HISTORY_READ,
    orderBy: { id: "desc" },
    where: {
      OR: [
        { unit: "lesson", unitId: lessonId },
        { unit: "item", unitId: { in: [...itemIds] } },
        { unit: "skill", unitId: { in: [...skillIds] } },
      ],
      organizationId,
      status: "applied",
    },
    with: {
      proposer: { ...AUTHOR },
      revertedBy: { columns: { id: true }, where: { status: "applied" } },
    },
  });
}

type Applied = Awaited<ReturnType<typeof readApplied>>[number];

export async function readApplied(lesson: Parameters<typeof findApplied>[0]) {
  const fixes = await findApplied(lesson);
  return fixes.map((fix) => ({ ...fix, changes: contentFixChangesSchema.parse(fix.changes) }));
}

export async function readHistory({
  applied,
  editor,
}: {
  applied: readonly Applied[];
  editor: Pick<CompanyAuthor, "organizationId" | "product">;
}): Promise<LessonChange[]> {
  const [names, authors] = await Promise.all([
    loadReviewNames({
      changes: applied.flatMap(({ changes }) => changes),
      organizationId: editor.organizationId,
      units: applied,
      viewer: { clientId: DASHBOARD_CLIENT, seesTeam: true },
    }),
    nameAuthors(
      editor,
      applied.map(({ proposer }) => proposer),
    ),
  ]);

  // What people typed isn't the lesson's words, so deleting it is no version to go back to.
  const shown = applied.filter(({ changes }) => changes.some((change) => change.op !== "forget"));

  // One press publishes several changes at once, and one undo takes them all back.
  const groups = Map.groupBy(shown, ({ batchId, id, proposerClientId }) =>
    proposerClientId === DASHBOARD_CLIENT ? batchId : id,
  );

  return [...groups.values()].slice(0, HISTORY_SHOWN).flatMap((fixes): LessonChange[] => {
    const [last] = fixes;
    const changes = fixes.toReversed().flatMap((fix) => fix.changes);
    const byHand = last?.proposerClientId === DASHBOARD_CLIENT;

    return last
      ? [
          {
            at: (last.decidedAt ?? last.createdAt).toISOString(),
            id: byHand ? { batchId: last.batchId } : { fixId: last.id },
            kind: readChangeKind(changes, names),
            lines: readChangedWords(changes, names),
            proposer: authors.get(last.proposerId) ?? null,
            undone: fixes.every((fix) => fix.revertedBy.length > 0),
            viaTool: !byHand,
          },
        ]
      : [];
  });
}
