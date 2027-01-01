import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import {
  PictureCard,
  PictureCards,
  type PictureOpen,
  WHOLE_ROW,
} from "@zoonk/learn/_components/picture-card";
import { EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SchoolCrest } from "../class/school-crest";

export type WaitingThing = {
  /** A face, or faces overlapped, in the picture's place. */
  art?: React.ReactNode;
  /** For whoever works at more than one school. */
  crest?: React.ComponentProps<typeof SchoolCrest>["school"] | null;
  key: string;
  /** One short thing more. */
  line?: string | null;
  open: PictureOpen;
  picture?: LessonIcon | null;
  title: string;
};

const MOST = 3;
const MOST_ON_PHONE = 2;

/** So many share the row, whatever number there are, and rows on a phone. */
function getColumns(count: number): React.CSSProperties {
  const share = `(100% - ${count - 1}rem) / ${count}`;

  return {
    gridTemplateColumns: `repeat(auto-fill, minmax(max(${WHOLE_ROW}, 11rem, ${share}), 1fr))`,
  };
}

function WaitingThings({ things }: { things: readonly WaitingThing[] }) {
  return things.map(({ art, crest, key, line, open, picture, title }) => (
    <PictureCard
      art={art}
      key={key}
      mark={crest && <SchoolCrest className="size-5" isNamed school={crest} />}
      open={open}
      picture={picture}
      title={title}
    >
      {line}
    </PictureCard>
  ));
}

/**
 * What waits under a cover, in its `CoverShelf`: three cards, or two rows on a phone, and then how many more. It says
 * how many, since a thing left out in silence is one nobody does.
 */
export function WaitingCards({
  moreHref,
  things,
}: {
  /** Where all of them are. */
  moreHref: string;
  things: readonly WaitingThing[];
}) {
  const t = useExtracted();

  const words = (count: number) =>
    t({
      description:
        "[waiting] Opens the list of everything that waits for somebody, past the first ones.",
      id: "waitingMore",
      message: "{count, number} more",
      values: { count },
    });

  if (things.length === 0) {
    return null;
  }

  const [more, moreOnPhone] = [things.length - MOST, things.length - MOST_ON_PHONE];

  return (
    <PictureCards
      className="@max-[32rem]/cover:[&>li:nth-child(3):not(:last-child)]:hidden"
      data-slot="waiting-cards"
      style={getColumns(more > 0 ? MOST + 1 : MOST)}
    >
      <WaitingThings things={things.slice(0, MOST)} />
      {more > 0 && (
        <PictureCard
          art={
            <span className="bg-background @max-[32rem]/cover:bg-muted grid size-[70cqw] place-items-center rounded-full">
              <EllipsisIcon aria-hidden="true" className="text-muted-foreground size-[45%]" />
            </span>
          }
          open={{ href: moreHref }}
          title={
            <>
              <span className="@max-[32rem]/cover:hidden">{words(more)}</span>
              <span className="@min-[32rem]/cover:hidden">{words(moreOnPhone)}</span>
            </>
          }
        />
      )}
    </PictureCards>
  );
}

/** All of them, the same way, on a page of their own. */
export function WaitingList({ things }: { things: readonly WaitingThing[] }) {
  return (
    <PictureCards data-slot="waiting-list">
      <WaitingThings things={things} />
    </PictureCards>
  );
}
