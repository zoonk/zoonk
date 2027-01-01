import "server-only";
import { type ExamBlueprint, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getExamBlueprintCacheTag, getExamCacheTag } from "../../cache/tags";
import { refreshBlueprintWritingSkills } from "../../learner/writing-skills";
import {
  type LibraryProvenance,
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
import { type ExamIdentity, buildRoleKey, findExamReading } from "./exam-identity";
import { type ExamReading, WITH_EXAM, toExamReading } from "./exam-reading";
import { lockExam } from "./lock-exam";
import { oweExamPageWords } from "./owe-exam-page-words";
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
  blueprint: ExamReading;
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
  const current = await findExamReading(identity);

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
  current: ExamReading;
  input: SaveExamBlueprintInput;
}): Promise<SavedExamBlueprint> {
  const { board, changes, content, next, read, stored } = await prepareUpdatedBlueprint({
    input,
    stored: { board: current.board, read: readBlueprintContent(current) },
  });

  const { blueprint, noticeId } = await db.transaction(async (tx) => {
    await lockExamPlans(tx, { examBlueprintId: current.id });

    const locked = await tx.query.examBlueprints
      .findFirst({ where: { id: current.id }, with: WITH_EXAM })
      .then((row) => row && toExamReading(row));

    const written = toWrittenContent({
      board,
      changes,
      content,
      latest: locked ? readBlueprintContent(locked) : read,
      next,
      read,
    });

    const { country, identityKey, name } = locked ?? current;

    const updated = {
      ...foundRow(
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
      ),
      country,
      identityKey,
      name,
    };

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

/** The exam's reading for this job, phase or paper, stored now unless another run just did, or null. */
function findOrCreateReading(
  input: SaveExamBlueprintInput,
  { creates }: { creates: boolean },
): Promise<{ created: boolean; reading: ExamReading } | null> {
  const { identity } = input;

  return db.transaction(async (tx) => {
    const { country, id: examId, identityKey, name } = await lockExam(tx, identity.examId);
    const stored = await findExamReading({ ...identity, examId }, tx);

    if (stored) {
      return { created: false, reading: stored };
    }

    if (!creates) {
      return null;
    }

    const row = foundRow(
      await tx
        .insert(tables.examBlueprints)
        .values({
          board: input.board ?? null,
          examId,
          language: identity.language,
          role: identity.role,
          roleKey: buildRoleKey(identity.role),
          sourceId: input.sourceId,
          ...toLibraryVisibility(identity.ownerId),
          ...toContentColumns({
            ...input.content,
            structure: withWrittenTaskKeys({ current: null, next: input.content.structure }),
          }),
          ...toProvenanceData(input.provenance),
        })
        .returning(),
    );

    await oweExamPageWords(tx, examId);

    return { created: true, reading: { ...row, country, identityKey, name } };
  });
}

/** A notice read from an upload that was merged into a shared copy meanwhile is saved as that copy. */
async function saveReading(
  sent: SaveExamBlueprintInput,
  options: { creates: boolean },
): Promise<SavedExamBlueprint | null> {
  const [sourceId = sent.sourceId] = await followSourceRedirects([sent.sourceId]);
  const input = { ...sent, sourceId };
  const found = await findOrCreateReading(input, options);

  if (!found) {
    return null;
  }

  const { created, reading } = found;

  const saved = created
    ? { blueprint: reading, changes: [], created: true, movesExamDays: false, noticeId: null }
    : await updateBlueprint({ current: reading, input });

  await keepNoticeUntilExam({ blueprint: saved.blueprint, sourceId: input.sourceId });

  revalidateCourseContent([
    getExamBlueprintCacheTag(saved.blueprint.id),
    ...(created ? [getExamCacheTag(saved.blueprint.examId)] : []),
  ]);

  return saved;
}

export async function saveExamBlueprint(sent: SaveExamBlueprintInput): Promise<SavedExamBlueprint> {
  return foundRow((await saveReading(sent, { creates: true })) ?? undefined);
}

/** A stored reading's notice, read again. Null when the reading was merged into another meanwhile. */
export function updateExamBlueprint(
  sent: SaveExamBlueprintInput,
): Promise<SavedExamBlueprint | null> {
  return saveReading(sent, { creates: false });
}
