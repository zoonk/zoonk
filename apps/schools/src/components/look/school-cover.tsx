import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import {
  Cover,
  CoverActions,
  CoverArt,
  CoverBody,
  CoverLine,
  type CoverSubject,
  CoverTitle,
} from "@zoonk/learn/_components/cover";
import { cn } from "@zoonk/ui/lib/utils";

/**
 * `calm` has nothing to do in it, `next` is what's now or next, `needed` somebody who needs whoever is reading, `language` a language and `unwritten`
 * what nobody wrote yet. `alarm` is only a child nobody can find.
 */
export type CoverGround = "alarm" | "calm" | "language" | "needed" | "next" | "unwritten";

const GROUNDS = {
  alarm: "attention",
  calm: "neutral",
  language: "conversation",
  needed: "attention",
  next: "learn",
  unwritten: "neutral",
} as const satisfies Readonly<Record<CoverGround, string>>;

/** For a plain button or a field on a cover, which has no fill of its own and would take the cover's color. */
export const ON_COVER_CLASS = "bg-background hover:bg-background/70";

const ALARM_INK_CLASS = "@min-[32rem]/cover:text-foreground @min-[32rem]/cover:dark:text-black";

type Art =
  | {
      /** As large as it draws itself: `CoverFaces`, a class's circle. */
      art: React.ReactNode;
    }
  | { picture: LessonIcon | null };

/** With large text a phone's cover is a low strip, where a face or a ring would lose its top and its bottom. */
const LOW_STRIP_CLASS = "flex @max-[17rem]/cover:[zoom:0.5]";

function toSubject(art: Art, ground: CoverGround): CoverSubject {
  return "art" in art
    ? {
        drawing: <span className={LOW_STRIP_CLASS}>{art.art}</span>,
        ground: GROUNDS[ground],
        kind: "drawing",
      }
    : {
        ground: GROUNDS[ground],
        held: ground === "unwritten",
        kind: "sticker",
        picture: art.picture,
      };
}

/**
 * What a page is about now: one picture, a name, a line and its button. It goes in a `CoverShelf`, with what waits
 * after it. Two answers of the same weight are two `outline` buttons.
 */
export function SchoolCover({
  actions,
  chip,
  fields,
  ground = "next",
  isPageTitle = false,
  line,
  note,
  title,
  ...art
}: Art & {
  /** The black button, or two plain ones. Left out where there's nothing to press. */
  actions?: React.ReactNode;
  /** Beside the line on a phone and after the buttons where there's room, such as who's here or "1 of 3". */
  chip?: React.ReactNode;
  /** Already filled in, between the line and the button: whom it's for and by when. */
  fields?: React.ReactNode;
  ground?: CoverGround;
  /** Nothing over it says what the page is, as on a topic's own page. */
  isPageTitle?: boolean;
  line?: React.ReactNode;
  /** Small, under the buttons. */
  note?: React.ReactNode;
  title: React.ReactNode;
}) {
  const isAlarm = ground === "alarm";

  return (
    <Cover data-ground={ground}>
      <CoverArt
        className={cn(isAlarm && "bg-warning")}
        subject={toSubject("art" in art ? { art: art.art } : { picture: art.picture }, ground)}
      />
      <CoverBody>
        <CoverTitle
          aria-level={isPageTitle ? 1 : undefined}
          className={cn(isAlarm && ALARM_INK_CLASS)}
        >
          {title}
        </CoverTitle>
        {/* The chip ends the line's row on a phone and the buttons' where there's room, so what's here is laid out once. */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 @min-[32rem]/cover:flex @min-[32rem]/cover:flex-wrap">
          {line && (
            <CoverLine
              className={cn(
                // A row of its own where there's room, its words clear of the cover's paper.
                "col-start-1 row-start-1 min-h-0 @min-[32rem]/cover:w-full @min-[32rem]/cover:max-w-none @min-[32rem]/cover:pe-[max(0px,100%-var(--container-lg))]",
                isAlarm && ALARM_INK_CLASS,
              )}
            >
              {line}
            </CoverLine>
          )}
          {fields && <div className="col-span-2 mt-4 flex w-full flex-wrap gap-2">{fields}</div>}
          {actions && <CoverActions className="col-span-2">{actions}</CoverActions>}
          {chip && (
            <span
              className={cn(
                "row-start-1 mt-1 shrink-0 @min-[32rem]/cover:mt-5",
                line ? "col-start-2" : "col-span-2 justify-self-start",
              )}
            >
              {chip}
            </span>
          )}
        </div>
        {note && (
          <div
            className={cn(
              "text-muted-foreground mt-3 flex text-sm",
              actions && "justify-center @min-[32rem]/cover:justify-start",
            )}
          >
            {note}
          </div>
        )}
      </CoverBody>
    </Cover>
  );
}
