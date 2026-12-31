import { type ReviewItem } from "@zoonk/core/brands/changes/get-brand-change-review";
import { LessonCoverPicture } from "@zoonk/player/lesson/_components/lesson-cover-picture";
import { Labeled } from "./labeled";
import { type ReviewWords } from "./review-words";

const WIDTH = 24;

/** What stands beside a lesson's title on the page, and what did before. */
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
      {covers.map(({ cover: { icon }, label }) => (
        <Labeled key={label} label={label}>
          {icon ? (
            <LessonCoverPicture className="size-6" cover={{ icon, picture: null }} width={WIDTH} />
          ) : (
            words.ownPicture
          )}
        </Labeled>
      ))}
    </div>
  );
}
