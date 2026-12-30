import { type ReviewItem } from "@zoonk/core/brands/changes/get-brand-change-review";
import { ReadAloud } from "./read-aloud";
import { type ReviewWords } from "./review-words";
import { ReviewedPicture } from "./reviewed-picture";

type Option = Extract<ReviewItem, { kind: "screen" }>["optionPictures"][number];

function OptionPicture({ note, picture, words }: OptionSide & { words: ReviewWords }) {
  return (
    <div className="mt-2 flex flex-col gap-2 ps-6.5">
      {note && <p className="text-muted-foreground text-xs">{note}</p>}
      <ReviewedPicture picture={{ ...picture, frame: null, ring: null }} />
      {picture.alt && <ReadAloud words={words}>{picture.alt}</ReadAloud>}
    </div>
  );
}

type OptionSide = { note: string | null; picture: NonNullable<Option["after"]> };

/** What an option shows, with what it showed when either its picture or what that says changes. */
export function OptionPictures({
  isNew,
  option: { after, before },
  words,
}: {
  isNew: boolean;
  option: Option;
  words: ReviewWords;
}) {
  const isSame = JSON.stringify(after) === JSON.stringify(before);

  return (
    <>
      {before && !isSame && (
        <OptionPicture note={words.pictures.removed} picture={before} words={words} />
      )}
      {after && (
        <OptionPicture
          note={isNew || isSame ? null : words.pictures.added}
          picture={after}
          words={words}
        />
      )}
    </>
  );
}
