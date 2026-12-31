import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { type LearnKind } from "./kind-tile";
import { ListRowTrailing } from "./list-group";
import { PictureCard, PictureCards, type PictureState } from "./picture-card";
import { StopPicture } from "./stop-picture";
import { type StopOpen } from "./stop-row";

/** A stage's own sizes: 48px rows on a phone, and under the cover cards that share the whole row. */
const STAGE_CARDS: CSSPropertiesWithVariables = {
  "--row-picture": 2,
  gridTemplateColumns: "repeat(auto-fit, minmax(7.25rem, 1fr))",
};

/** A stage's lessons: rows on a phone, and where their shelf has room (`CoverShelf`) a card each. */
export function StageLessons({
  count,
  ...props
}: Omit<React.ComponentProps<"ul">, "style"> & {
  /** Every card has to fit beside the cover for one to stand there. */
  count: number;
}) {
  return <PictureCards beside={count} data-slot="stage-lessons" style={STAGE_CARDS} {...props} />;
}

const PICTURE_SIZE = 96;
/** By the screen, which is the closest a picture can tell its shelf's room by. */
const PICTURE_SIZES = "(width >= 35rem) 6rem, 2rem";

function getState({ done, known }: { done: boolean; known: boolean }): PictureState {
  if (known) {
    return "known";
  }

  return done ? "done" : "ready";
}

/**
 * One lesson of a stage: waiting as a line drawing, learned in color with a check. One the learner
 * already knew stays a drawing, passed over.
 */
export function StageLesson({
  detail,
  done = false,
  kind = "lesson",
  known = false,
  open,
  picture,
  title,
}: {
  /** At the row's end, such as the stage a fight left to win follows. */
  detail?: string;
  done?: boolean;
  kind?: LearnKind;
  known?: boolean;
  /** Left out, the row can't be pressed. */
  open?: StopOpen;
  picture: LessonIcon | null;
  title: string;
}) {
  return (
    <PictureCard
      art={
        <StopPicture
          drawn={!done || known}
          kind={kind}
          picture={picture}
          size={PICTURE_SIZE}
          sizes={PICTURE_SIZES}
        />
      }
      chevron={false}
      mark={detail && <ListRowTrailing>{detail}</ListRowTrailing>}
      open={open}
      state={getState({ done, known })}
      title={title}
    />
  );
}
