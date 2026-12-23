import { type ReviewedChange } from "@zoonk/core/brands/changes/get-brand-change-review";
import { Labeled } from "./labeled";
import { type ReviewWords } from "./review-words";

type Media = ReviewedChange["newMedia"][number];

function Made({ about, kind, url }: Media & { url: string }) {
  if (kind === "recording") {
    return (
      <audio className="w-full max-w-md" controls preload="none" src={url}>
        <track kind="captions" />
      </audio>
    );
  }

  return (
    // oxlint-disable-next-line nextjs/no-img-element -- A stored file, already sized; the package has no Next.js.
    <img
      alt={about ?? ""}
      className={kind === "icon" ? "size-12" : "w-full rounded-xl border"}
      src={url}
    />
  );
}

/** What a change brings that isn't words: what was asked for, then the real thing to see or hear. */
export function NewMediaList({
  change: { media, newMedia },
  words,
}: {
  change: Pick<ReviewedChange, "media" | "newMedia">;
  words: ReviewWords;
}) {
  return newMedia.map(({ about, kind, url }, index) => {
    // A picture that's drawn shows on the screen it's for.
    if (url === null ? media !== "needed" : kind === "picture") {
      return null;
    }

    return (
      // oxlint-disable-next-line react/no-array-index-key -- a change's media never reorder
      <Labeled key={index} label={words.newMedia[url ? "made" : "needed"][kind]}>
        {url && <Made about={about} kind={kind} url={url} />}
        {about && (!url || kind === "recording") && <p className="wrap-anywhere">{about}</p>}
      </Labeled>
    );
  });
}
