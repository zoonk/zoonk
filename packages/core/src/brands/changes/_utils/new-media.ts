import { type ContentFixMedia, readContentFixMedia } from "../../../content-fixes/media-schema";

export type NewMedia = {
  /** What it shows or says, in the words it was asked for. */
  about: string | null;
  kind: "icon" | "picture" | "recording";
  /** The real one, for the approver to see or hear; null until it's made. */
  url: string | null;
};

function toNewMedia({ need, result }: ContentFixMedia[number]): NewMedia[] {
  const url = result && result !== "failed" && "url" in result ? result.url : null;

  switch (need.kind) {
    case "picture":
      return [{ about: need.alt ?? need.request, kind: "picture", url }];
    case "ideaIcon":
      return [{ about: need.need.description, kind: "icon", url }];
    case "clip":
      return [{ about: need.text, kind: "recording", url }];
    case "marks":
      return [];
    default:
      return need satisfies never;
  }
}

/** The pictures, recordings and icons a change brings, which no stored screen shows yet. */
export function listNewMedia(media: unknown): NewMedia[] {
  return readContentFixMedia(media).flatMap((entry) => toNewMedia(entry));
}
