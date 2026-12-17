import "server-only";
import { prisma } from "@zoonk/db";
import { compareBoards } from "@zoonk/utils/exam-boards";
import { type BlueprintContent } from "./blueprint-contract";
import { type BlueprintChange, mergeBlueprintContent } from "./blueprint-diff";
import { carryLookups } from "./blueprint-lookups";
import { readOverStored } from "./stored-reading";
import { withoutImplausibleWrittenCounts } from "./written-grading";

/**
 * What past papers showed (counts, topics, options) belongs to the board that wrote them, so it's
 * forgotten once the exam's board is clearly another; a lookup that may be the same board stays.
 */
function forgetOtherBoardsPapers({
  board,
  stored,
}: {
  board: string | null;
  stored: BlueprintContent;
}): BlueprintContent {
  if (!board) {
    return stored;
  }

  const isOther = (counted?: string | null) =>
    counted ? compareBoards(counted, board) === "different" : false;

  const { pastOptions, pastQuestions, pastTopicFrequency } = stored.structure;
  const subjects = pastTopicFrequency?.subjects.filter((subject) => !isOther(subject.board)) ?? [];
  const lostSubjects = subjects.length < (pastTopicFrequency?.subjects.length ?? 0);

  return {
    ...stored,
    structure: {
      ...stored.structure,
      pastOptions: isOther(pastOptions?.board) ? null : pastOptions,
      pastQuestions: isOther(pastQuestions?.board) ? null : pastQuestions,
      pastTopicFrequency: lostSubjects ? { checkedAt: null, subjects } : pastTopicFrequency,
    },
  };
}

/** The documents this reading read, and the stored ones it couldn't download, for the next to try. */
async function listReadDocuments({
  next,
  notDownloaded,
  stored,
}: {
  next: BlueprintContent;
  notDownloaded: readonly string[];
  stored: BlueprintContent;
}): Promise<string[] | undefined> {
  const recorded = stored.edition.sourceIds ?? [];

  if (notDownloaded.length === 0 || recorded.length === 0) {
    return next.edition.sourceIds;
  }

  const kept = await prisma.source.findMany({
    select: { id: true },
    where: { id: { in: recorded }, url: { in: [...notDownloaded] } },
  });

  return [...new Set([...(next.edition.sourceIds ?? []), ...kept.map((source) => source.id)])];
}

/** The stored reading's own facts, the board it was read for. */
type Stored = { board: string | null; read: BlueprintContent };

type Reading = { board?: string | null; content: BlueprintContent; notDownloaded?: string[] };

/** A re-read merged over the stored reading, before the write carries the lookups made since. */
export async function prepareUpdatedBlueprint({
  input,
  stored: current,
}: {
  input: Reading;
  stored: Stored;
}) {
  const { read } = current;
  const notDownloaded = input.notDownloaded ?? [];

  const [carried, sourceIds] = await Promise.all([
    readOverStored({ read: input.content, stored: read }),
    listReadDocuments({ next: input.content, notDownloaded, stored: read }),
  ]);

  const board = input.board ?? current.board;
  const stored = forgetOtherBoardsPapers({ board, stored: read });

  const next = { ...carried, edition: { ...carried.edition, sourceIds } };
  const { changes, content } = mergeBlueprintContent({ current: stored, next });

  // A mock kept from documents read before isn't a reading of these, so no re-read merges with it.
  const keepsStoredMock = !next.structure.mock && content.structure.mock;
  const { annexHashes, ...edition } = content.edition;
  const written = { ...content, edition: keepsStoredMock ? edition : { ...edition, annexHashes } };

  return { board, changes, content: written, next, read, stored };
}

export function toWrittenContent({
  changes,
  content,
  latest,
  next,
  read,
}: {
  changes: BlueprintChange[];
  content: BlueprintContent;
  latest: BlueprintContent["edition"];
  next: BlueprintContent;
  read: BlueprintContent;
}): BlueprintContent {
  const edition = carryLookups({
    changedFields: new Set(changes.map(({ field }) => field)),
    latest,
    merged: content.edition,
    read: read.edition,
    reading: next.edition,
  });

  return { ...content, edition };
}

/**
 * What saving `input` over the stored reading would write, without writing it, so a change to how notices
 * are read can be replayed on a stored exam before it ships.
 */
export async function previewBlueprintUpdate({
  input,
  stored,
}: {
  input: Reading;
  stored: Stored;
}): Promise<{ changes: BlueprintChange[]; content: BlueprintContent }> {
  const { changes, content, next, read } = await prepareUpdatedBlueprint({ input, stored });
  const written = toWrittenContent({ changes, content, latest: read.edition, next, read });

  return {
    changes,
    content: { ...written, structure: withoutImplausibleWrittenCounts(written.structure) },
  };
}
