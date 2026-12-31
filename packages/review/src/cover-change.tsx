import { type ReviewItem } from "@zoonk/core/brands/changes/get-brand-change-review";
import { LessonCoverPicture } from "@zoonk/player/lesson/_components/lesson-cover-picture";
import { Labeled } from "./labeled";
import { type ReviewWords } from "./review-words";

const WIDTH = 48;

/** The small picture beside a lesson's title on the page, and the one before it. */
export function CoverChange({
  item: { after, before },
  words,
}: {
  item: Extract<ReviewItem, { kind: "cover" }>;
  words: ReviewWords;
}) {
  const covers = before
    ? [
        { cover: before, label: words.pictures.removed },
        { cover: after, label: words.pictures.added },
      ]
    : [{ cover: after, label: words.parts.cover }];

  return (
    <div className="flex gap-6">
      {covers.map(({ cover: { drawing }, label }) => (
        <Labeled key={label} label={label}>
          {drawing ? (
            <LessonCoverPicture
              className="size-12"
              cover={{ drawing, picture: null }}
              width={WIDTH}
            />
          ) : (
            words.ownPicture
          )}
        </Labeled>
      ))}
    </div>
  );
}
