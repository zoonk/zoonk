import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import {
  Cover,
  CoverActions,
  CoverArt,
  CoverBody,
  CoverLine,
  type CoverSubject,
  CoverTag,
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

function toSubject(art: Art, ground: CoverGround): CoverSubject {
  return "art" in art
    ? { drawing: art.art, ground: GROUNDS[ground], kind: "drawing" }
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
  line,
  note,
  tag,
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
  line?: React.ReactNode;
  /** Small, under the buttons. */
  note?: React.ReactNode;
  tag?: React.ReactNode;
  title: React.ReactNode;
}) {
  const isAlarm = ground === "alarm";

  return (
    <Cover data-ground={ground}>
      <CoverArt
        className={cn(isAlarm && "bg-warning")}
        subject={toSubject("art" in art ? { art: art.art } : { picture: art.picture }, ground)}
      />
      {tag && <CoverTag>{tag}</CoverTag>}
      <CoverBody>
        <CoverTitle className={cn(isAlarm && ALARM_INK_CLASS)}>{title}</CoverTitle>
        {(line || chip) && (
          <div className="mt-1 flex min-h-9 items-center justify-between gap-3 @min-[32rem]/cover:min-h-0">
            {line && (
              <CoverLine className={cn("mt-0 min-h-0", isAlarm && ALARM_INK_CLASS)}>
                {line}
              </CoverLine>
            )}
            {chip && <span className="ms-auto shrink-0 @min-[32rem]/cover:hidden">{chip}</span>}
          </div>
        )}
        {fields && <div className="mt-4 flex flex-wrap gap-2">{fields}</div>}
        {(actions || chip) && (
          <div
            className={cn(
              "flex flex-wrap items-center gap-x-3 *:data-[slot=cover-actions]:grow @min-[32rem]/cover:*:data-[slot=cover-actions]:grow-0",
              !actions && "@max-[32rem]/cover:hidden",
            )}
          >
            {actions && <CoverActions>{actions}</CoverActions>}
            {chip && <span className="mt-5 hidden shrink-0 @min-[32rem]/cover:block">{chip}</span>}
          </div>
        )}
        {note && (
          <div className="text-muted-foreground mt-3 text-center text-sm @min-[32rem]/cover:text-start">
            {note}
          </div>
        )}
      </CoverBody>
    </Cover>
  );
}
