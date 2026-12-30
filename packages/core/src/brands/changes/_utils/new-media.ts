import { type ContentFixMedia, readContentFixMedia } from "../../../content-fixes/media-schema";
import { type ReviewPicture } from "./review-names";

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
    case "icon":
      return [{ about: need.need.name, kind: "icon", url }];
    case "ideaIcon":
      return [{ about: need.ideas[need.index]?.text ?? null, kind: "icon", url }];
    case "clip":
      return [{ about: need.text, kind: "recording", url }];
    case "marks":
      return [];
    default:
      return need satisfies never;
  }
}

/** The pictures already drawn, by the key a screen asks for its own with. */
export function listDrawn(media: unknown): Map<string, ReviewPicture> {
  return new Map(
    readContentFixMedia(media).flatMap(({ need, result }) =>
      need.kind === "picture" && result && result !== "failed" && result.kind === "picture"
        ? [
            [
              need.key,
              { alt: need.alt ?? null, clipUrl: null, height: null, url: result.url, width: null },
            ] as const,
          ]
        : [],
    ),
  );
}

/** The pictures, recordings and icons a change brings, which no stored screen shows yet. */
export function listNewMedia(media: unknown): NewMedia[] {
  return readContentFixMedia(media).flatMap((entry) => toNewMedia(entry));
}
