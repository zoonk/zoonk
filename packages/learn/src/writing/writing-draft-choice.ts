import { type WritingDraft } from "@zoonk/core/exams/essays/writing-contract";
import { deviceStorage } from "../_utils/device-storage";

/**
 * What this device typed, with the admission it was typed under and the saved draft's revision it
 * was typed over. Null admission: typed on a block the server hadn't admitted yet. `graded`: the
 * answer these are edits of, typed after it was graded (a retried send that came back with the
 * grade of the text sent first), kept for the block's next rewrite.
 */
export type Kept = { admissionId: string | null; base: number; graded?: string; text: string };

/** A saved draft on the server, as a conflict or a save's answer returns it. */
export type ServerDraft = { revision: number; text: string };

/**
 * Where the server's copy stands as far as this editor knows: the base of its next save. Null text:
 * nothing saved yet, so even an emptied field is saved and opens to write next time.
 */
export type DraftPosition = { admissionId: string | null; revision: number; text: string | null };

export function keptDraftKey(blockId: string): string {
  return `writing:${blockId}`;
}

export function parseKeptDraft(raw: string | null): Kept | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("base" in parsed) ||
      !("text" in parsed) ||
      typeof parsed.base !== "number" ||
      typeof parsed.text !== "string"
    ) {
      return null;
    }

    const admissionId =
      "admissionId" in parsed && typeof parsed.admissionId === "string" ? parsed.admissionId : null;

    const graded =
      "graded" in parsed && typeof parsed.graded === "string" ? parsed.graded : undefined;

    return { admissionId, base: parsed.base, text: parsed.text, ...(graded && { graded }) };
  } catch {
    return null;
  }
}

export function keepDraftText(blockId: string, kept: Kept) {
  const raw = JSON.stringify({ ...kept, version: crypto.randomUUID() });
  return deviceStorage.set(keptDraftKey(blockId), raw) ? raw : null;
}

/**
 * Edits this device kept for the rewrite of the block's newest answer: `over` is the answer they
 * were typed over, which another device may have rewritten since.
 */
export type UnsentEdit = { over: string; text: string };

/**
 * Edits typed after one of the block's answers was graded, whichever admission the block names by
 * now, or typed under the admission it names, which has nothing saved.
 */
export function getUnsentEdit({
  admissionId,
  kept,
  latest,
}: {
  admissionId: string | null;
  kept: Kept | null;
  latest: { attemptId: string; text: string };
}): UnsentEdit | null {
  const over = kept?.graded ?? (kept?.admissionId === admissionId ? latest.attemptId : null);

  return over && kept && kept.text.trim() !== "" && kept.text !== latest.text
    ? { over, text: kept.text }
    : null;
}

/**
 * This device's copy for the admission the learner is writing under now: typed under it, or edits
 * kept after one of the block's answers was graded, which nothing saved under it has seen yet.
 * Never a copy typed under an earlier admission (a rewrite, another device's new start).
 */
export function keptFor(kept: Kept | null, admissionId: string | null): Kept | null {
  if (kept?.admissionId === admissionId) {
    return kept;
  }

  return kept?.graded ? { admissionId, base: 0, graded: kept.graded, text: kept.text } : null;
}

/**
 * What the editor opens with: this device's copy for the admission, else the saved draft. An edit
 * typed over an older revision than the server's isn't chosen by number: the learner is asked. A
 * cleared field is an edit like any other.
 */
export function openDraft({
  admissionId,
  kept,
  saved,
}: {
  admissionId: string | null;
  kept: Kept | null;
  saved: WritingDraft | null;
}): { conflict: ServerDraft | null; position: DraftPosition; text: string } {
  const position = saved
    ? { admissionId: saved.admissionId, revision: saved.revision, text: saved.text }
    : { admissionId, revision: 0, text: "" };

  const ours = keptFor(kept, admissionId);

  if (!ours) {
    return { conflict: null, position, text: position.text };
  }

  if (!saved || ours.base >= saved.revision || ours.text === saved.text) {
    return { conflict: null, position, text: ours.text };
  }

  // Until the learner answers, edits here stay typed over the revision they were typed over.
  return {
    conflict: { revision: saved.revision, text: saved.text },
    position: { ...position, revision: ours.base },
    text: ours.text,
  };
}

/** What's typed when a grade came back for `answer`, kept for the block's next rewrite if it differs. */
export function keptAfterGrade({
  answer,
  position,
  typed,
}: {
  answer: { attemptId: string; text: string };
  position: DraftPosition;
  typed: string;
}): Kept | null {
  return answer.text === typed
    ? null
    : {
        admissionId: position.admissionId,
        base: position.revision,
        graded: answer.attemptId,
        text: typed,
      };
}

/**
 * A save of `sent` came back as `revision`: the server holds it now. Anything typed since stays
 * this device's copy, over the new revision, to be saved next; nothing typed is kept when it's all
 * on the server.
 */
export function acknowledgeSave({
  admissionId,
  latest,
  revision,
  sent,
}: {
  admissionId: string;
  latest: string;
  revision: number;
  sent: string;
}): { kept: Kept | null; position: DraftPosition } {
  return {
    kept: latest === sent ? null : { admissionId, base: revision, text: latest },
    position: { admissionId, revision, text: sent },
  };
}
