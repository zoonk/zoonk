import "server-only";
import { type ExamBlueprint, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { refreshBlueprintWritingSkills } from "../../learner/writing-skills";
import {
  type LibraryProvenance,
  createOrFindByIdentity,
  toLibraryVisibility,
  toProvenanceData,
} from "../_utils/library-rows";
import { createSourceChangeNotice } from "../sources/content-review-flags";
import { followSourceRedirects } from "../sources/own-sources";
import {
  type BlueprintContent,
  type ExamDate,
  examEditionSchema,
  examStructureSchema,
  topicFrequencySchema,
} from "./blueprint-contract";
import { type BlueprintChange, mergeBlueprintContent, movesExamDays } from "./blueprint-diff";
import { prepareUpdatedBlueprint, toWrittenContent } from "./blueprint-update";
import { EMPTY_BLUEPRINT_CONTENT } from "./empty-blueprint-content";
import { type ExamIdentity, buildExamIdentityKey, findExamBlueprintByKey } from "./exam-identity";
import { isSameNotice } from "./stored-facts";
import { readOverStored } from "./stored-reading";
import { requireExamWording } from "./words/exam-publication";
import { toExamText } from "./words/learner-exam";
import { lockExamPlans } from "./words/lock-exam-language";
import { renamePublishedSubjects } from "./words/rename-published-subjects";
import { withoutImplausibleWrittenCounts } from "./written-grading";
import { withWrittenTaskKeys } from "./written-tasks";

export type BlueprintNotice = { message: string; provenance: LibraryProvenance };

export type SaveExamBlueprintInput = {
  deferred?: string[];
  /** The board this reading's search named for its edition, when one did. */
  board?: string | null;
  content: BlueprintContent;
  identity: ExamIdentity;
  sourceId: string;
  provenance: LibraryProvenance;
  notice?: BlueprintNotice | null;
  /** Addresses of the notice's required documents this reading couldn't download. */
  notDownloaded?: string[];
};

export type SavedExamBlueprint = {
  blueprint: ExamBlueprint;
  changes: BlueprintChange[];
  created: boolean;
  movesExamDays: boolean;
  noticeId: string | null;
};

type StoredContent = Pick<ExamBlueprint, "edition" | "structure" | "topicFrequency">;

export function readBlueprintContent(blueprint: StoredContent): BlueprintContent {
  return {
    edition: examEditionSchema.safeParse(blueprint.edition).data ?? EMPTY_BLUEPRINT_CONTENT.edition,
    structure: withoutImplausibleWrittenCounts(
      examStructureSchema.safeParse(blueprint.structure).data ?? EMPTY_BLUEPRINT_CONTENT.structure,
    ),
    topicFrequency: topicFrequencySchema.safeParse(blueprint.topicFrequency).data ?? [],
  };
}

function findLastDate(dates: ExamDate[], kind: ExamDate["kind"]): Date | null {
  const days = dates.filter((date) => date.kind === kind).map((date) => date.date);
  const last = days.toSorted().at(-1);

  return last ? new Date(`${last}T00:00:00.000Z`) : null;
}

export function toDateColumns(content: Pick<BlueprintContent, "edition">) {
  const examDate = findLastDate(content.edition.dates, "exam");

  return {
    examDate,
    registrationEndsAt: findLastDate(content.edition.dates, "registrationEnd"),
    validUntil: examDate,
  };
}

function toContentColumns(content: BlueprintContent) {
  return {
    edition: content.edition,
    structure: withoutImplausibleWrittenCounts(content.structure),
    topicFrequency: content.topicFrequency,
    ...toDateColumns(content),
  };
}

export function isPastEdition({ content }: { content: BlueprintContent }): boolean {
  const examDate = findLastDate(content.edition.dates, "exam");
  return examDate !== null && examDate.getTime() + MS_PER_DAY <= Date.now();
}

export async function previewExamBlueprintChanges({
  content,
  identity,
}: {
  content: BlueprintContent;
  identity: ExamIdentity;
}): Promise<BlueprintChange[] | null> {
  const current = await findExamBlueprintByKey({
    identityKey: buildExamIdentityKey(identity),
    language: identity.language,
  });

  if (!current) {
    return null;
  }

  const stored = readBlueprintContent(current);

  if (isSameNotice({ read: content, stored })) {
    return null;
  }

  return mergeBlueprintContent({
    current: stored,
    next: await readOverStored({ read: content, stored }),
  }).changes;
}

async function updateBlueprint({
  current,
  input,
}: {
  current: ExamBlueprint;
  input: SaveExamBlueprintInput;
}): Promise<SavedExamBlueprint> {
  const { board, changes, content, next, read, stored } = await prepareUpdatedBlueprint({
    input,
    stored: { board: current.board, read: readBlueprintContent(current) },
  });

  const { blueprint, noticeId } = await db.transaction(async (tx) => {
    await lockExamPlans(tx, { examBlueprintId: current.id });

    const locked = await tx.query.examBlueprints.findFirst({ where: { id: current.id } });

    const written = toWrittenContent({
      changes,
      content,
      latest: examEditionSchema.safeParse(locked?.edition).data ?? read.edition,
      next,
      read,
    });

    const updated = foundRow(
      await tx
        .update(tables.examBlueprints)
        .set({
          ...toContentColumns(written),
          board,
          sourceId: input.sourceId,
          ...(changes.length > 0 ? toProvenanceData(input.provenance) : {}),
        })
        .where(eq(tables.examBlueprints.id, current.id))
        .returning(),
    );

    await requireExamWording(tx, current.id, {
      captions: input.notice ? [{ kind: "changeNotice", text: input.notice.message }] : [],
      deferred: input.deferred,
      published: true,
    });

    if (locked) {
      await renamePublishedSubjects(tx, {
        after: toExamText(updated),
        before: toExamText(locked),
        examBlueprintId: current.id,
        language: current.language,
      });
    }

    if (
      changes.some(({ field }) => field === "mock" || field === "subjects" || field === "formats")
    ) {
      await refreshBlueprintWritingSkills({ blueprint: updated, tx });
    }

    if (!input.notice || changes.length === 0) {
      return { blueprint: updated, noticeId: null };
    }

    const recorded = await createSourceChangeNotice({
      data: {
        contentHash: input.content.edition.sourceHash ?? "",
        examBlueprintId: current.id,
        fields: changes.map((change) => change.field),
        language: current.language,
        message: input.notice.message,
        previousHash: stored.edition.sourceHash ?? "",
        sourceId: input.sourceId,
        ...toProvenanceData(input.notice.provenance),
      },
      replacedSourceId: current.sourceId,
      tx,
    });

    return { blueprint: updated, noticeId: recorded.id };
  });

  return {
    blueprint,
    changes,
    created: false,
    movesExamDays: movesExamDays({ current: stored, merged: content }),
    noticeId,
  };
}

async function keepNoticeUntilExam({
  blueprint,
  sourceId,
}: {
  blueprint: ExamBlueprint;
  sourceId: string;
}): Promise<void> {
  if (!blueprint.examDate) {
    return;
  }

  await db
    .update(tables.sources)
    .set({ validUntil: blueprint.examDate })
    .where(matching.sources({ id: sourceId, kind: { ne: "upload" } }));
}

/** A notice read from an upload that was merged into a shared copy meanwhile is saved as that copy. */
export async function saveExamBlueprint(sent: SaveExamBlueprintInput): Promise<SavedExamBlueprint> {
  const [sourceId = sent.sourceId] = await followSourceRedirects([sent.sourceId]);
  const input = { ...sent, sourceId };
  const identityKey = buildExamIdentityKey(input.identity);
  const { identity } = input;

  const { created, row } = await createOrFindByIdentity({
    create: () =>
      db
        .insert(tables.examBlueprints)
        .values({
          board: input.board ?? null,
          country: identity.country,
          identityKey,
          language: identity.language,
          name: identity.name,
          role: identity.role,
          sourceId: input.sourceId,
          ...toLibraryVisibility(identity.ownerId),
          ...toContentColumns({
            ...input.content,
            structure: withWrittenTaskKeys({ current: null, next: input.content.structure }),
          }),
          ...toProvenanceData(input.provenance),
        })
        .returning()
        .then(foundRow),
    findExisting: () => findExamBlueprintByKey({ identityKey, language: identity.language }),
  });

  const saved = created
    ? { blueprint: row, changes: [], created: true, movesExamDays: false, noticeId: null }
    : await updateBlueprint({ current: row, input });

  await keepNoticeUntilExam({ blueprint: saved.blueprint, sourceId: input.sourceId });

  revalidateCourseContent([getExamBlueprintCacheTag(saved.blueprint.id)]);

  return saved;
}
