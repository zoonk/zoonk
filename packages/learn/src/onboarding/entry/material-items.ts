import { getSourceHost } from "../../_utils/source-host";
import { type AttachOutcome } from "../onboarding-actions";
import { type MaterialKind, type StartAttachment } from "./material-goal";
import { getPastedTitle } from "./pasted-material";

/**
 * `full`: as many as the box takes are in; `tooLong`: a paste past what a text can hold;
 * `unreadableLink`: a page with nothing to read on it. A guest's material past their bounds stays as
 * its chip instead.
 */
export type AttachFailure =
  | Exclude<AttachOutcome, { status: "attached" | "overBound" }>
  | { status: "full" | "tooLong" | "unreadableLink" };

export function localId(): string {
  return `local:${crypto.randomUUID()}`;
}

/** Material kept on this device until the goal is sent. */
export function toHeldText(text: string): StartAttachment {
  return {
    held: true,
    id: localId(),
    kind: "text",
    readStatus: "readable",
    text,
    title: getPastedTitle(text),
  };
}

export function toHeldLink(url: string): StartAttachment {
  return {
    held: true,
    id: localId(),
    kind: "link",
    readStatus: "readable",
    title: getSourceHost(url),
    url,
  };
}

export function fileKind(file: File): MaterialKind {
  return file.type.startsWith("image/") ? "image" : "file";
}

export function withoutItem({ id, items }: { id: string; items: StartAttachment[] }) {
  const gone = items.find((item) => item.id === id);

  if (gone?.preview) {
    URL.revokeObjectURL(gone.preview);
  }

  return items.filter((item) => item.id !== id);
}
