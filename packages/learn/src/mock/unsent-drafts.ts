import {
  mockAnswerEditSchema,
  mockAnswerSchema,
} from "@zoonk/core/exams/mocks/mock-answer-contract";
import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { type MockDraft } from "@zoonk/core/exams/mocks/mock-view-contract";
import { z } from "zod";
import { deviceStorage } from "../_utils/device-storage";
import { sameMockAnswer } from "./mock-answer-progress";

const unsentMockDraftSchema = z.object({
  answer: mockAnswerSchema.nullable(),
  blankPicked: z.boolean().optional(),
  durationMs: z.int().min(0),
  edit: mockAnswerEditSchema.optional(),
  flagged: z.boolean(),
  itemId: z.string().min(1),
});

export type PendingMockDraft = MockDraft &
  Pick<z.infer<typeof unsentMockDraftSchema>, "blankPicked" | "edit">;

const storedMockDraftSchema = z.object({ draft: unsentMockDraftSchema, keptAt: z.int().min(0) });

let lastKeptAt = 0;

function nextKeptAt(): number {
  const now = Date.now();
  lastKeptAt = now > lastKeptAt ? now : lastKeptAt + 1;
  return lastKeptAt;
}

function getPrefix(blockId: string): string {
  return `mock:${blockId}:`;
}

function getDraftKey({ blockId, itemId }: { blockId: string; itemId: string }): string {
  return `${getPrefix(blockId)}${itemId}`;
}

function isSameDraft(first: PendingMockDraft, second: PendingMockDraft): boolean {
  return (
    first.durationMs === second.durationMs &&
    first.flagged === second.flagged &&
    first.edit?.writer === second.edit?.writer &&
    first.edit?.order === second.edit?.order &&
    sameMockAnswer(first.answer, second.answer)
  );
}

/**
 * One key per question avoids cross-tab read-modify-write races on a shared array. `keepPlace`
 * mirrors the queue: a newer answer takes an older one's place only while that one is still in line.
 */
export function keepUnsentMockDraft({
  blockId,
  draft,
  keepPlace,
}: {
  blockId: string;
  draft: PendingMockDraft;
  keepPlace: boolean;
}) {
  const key = getDraftKey({ blockId, itemId: draft.itemId });
  const existing = storedMockDraftSchema.safeParse(deviceStorage.getJson(key));
  const keptAt = keepPlace && existing.success ? existing.data.keptAt : nextKeptAt();

  deviceStorage.set(key, JSON.stringify({ draft, keptAt }));
}

/** Removes the question's entry only if storage still holds this exact version. */
export function dropUnsentMockDraft({
  blockId,
  draft,
}: {
  blockId: string;
  draft: PendingMockDraft;
}) {
  const key = getDraftKey({ blockId, itemId: draft.itemId });
  const parsed = storedMockDraftSchema.safeParse(deviceStorage.getJson(key));

  if (parsed.success && isSameDraft(parsed.data.draft, draft)) {
    deviceStorage.remove(key);
  }
}

/** The current section's kept answers in the order first kept; a finished mock keeps none. */
export function restoreUnsentMockDrafts({
  blockId,
  view,
}: {
  blockId: string;
  view: MockView;
}): PendingMockDraft[] {
  const keys = deviceStorage.keys(getPrefix(blockId));

  if (view.status === "finished" || view.status === "expired") {
    keys.forEach((key) => deviceStorage.remove(key));
    return [];
  }

  const questions = view.current?.questions.map((question) => question.itemId) ?? [];

  return keys
    .flatMap((key) => {
      const parsed = storedMockDraftSchema.safeParse(deviceStorage.getJson(key));
      return parsed.success && questions.includes(parsed.data.draft.itemId) ? [parsed.data] : [];
    })
    .toSorted((first, second) => first.keptAt - second.keptAt)
    .map((entry) => entry.draft);
}

/** A handed-in section's answers can't be saved again. */
export function clearHandedInMockDrafts({
  blockId,
  next,
  previous,
}: {
  blockId: string;
  next: MockView;
  previous: MockView;
}) {
  if (previous.current?.section === next.current?.section) {
    return;
  }

  for (const question of previous.current?.questions ?? []) {
    deviceStorage.remove(getDraftKey({ blockId, itemId: question.itemId }));
  }
}
