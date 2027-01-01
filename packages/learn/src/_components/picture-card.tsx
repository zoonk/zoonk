import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { BusyIcon } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Spinner } from "@zoonk/ui/components/spinner";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useAlreadyKnownWords } from "./already-known-words";
import { type Ground, getGround } from "./ground";
import { LessonPicture } from "./lesson-picture";
import { ListRow, ListRowButton, ListRowContent, ListRowLink, ListRowTitle } from "./list-group";
import { pictureColumns } from "./picture-columns";
import { DoneMark, StatusMark } from "./status-mark";
import { StepStartRow } from "./step-open-failed";
import { type StopOpen } from "./stop-row";

/**
 * So many rem as a card and so many as a row. It's a card everywhere but in a cover's shelf with no
 * room (`CoverShelf` on a phone), so a size with no shelf around it is the card's.
 */
function cardSize({ card, row }: { card: number; row: number | string }): string {
  return `calc(${row} * 1rem + var(--cover-room, 1rem) * (${card} - ${row}))`;
}

/** In rem without the unit, how large a picture is where its card is a row. */
const ROW_PICTURE = "var(--row-picture)";

/** 100% where the cards are rows, and less than nothing where they aren't. */
export const WHOLE_ROW = "100% - var(--cover-room, 1rem) * 999";

/** In rem, the least a card takes beside a cover, and with a row to itself. */
const CARD_BESIDE = 10.5;
const CARD_LEAST = 11;
const CARD_GAP = 1;

/**
 * Pictures over their names. On their own they're cards at every size, from two across to seven;
 * inside a `CoverShelf`, with or without a cover, they're rows on a phone.
 */
export function PictureCards({
  beside,
  className,
  fill = false,
  most,
  style,
  ...props
}: React.ComponentProps<"ul"> & {
  /** How many there are, when they stand beside the shelf's cover if they all fit there. */
  beside?: number;
  /** A few share the whole row. */
  fill?: boolean;
  /** How many share a row at most, so a few are large and one more moves none of them. */
  most?: number;
}) {
  const shelf: CSSPropertiesWithVariables = {
    ...pictureColumns({ fill, least: CARD_LEAST, most, whole: WHOLE_ROW }),
    "--fill-inset": `${cardSize({ card: 0, row: 0.125 })} max(-10px, (var(--cover-room, 1rem) - 1rem) * 999)`,
    "--fill-radius": "calc(var(--radius) + min(4px, var(--cover-room, 1rem) * 999))",
    "--row-picture": 2.75,
    rowGap: cardSize({ card: CARD_GAP, row: 0 }),
    // A shelf's whole row by its width: growing into one would also stretch the cards down a page that fills the screen.
    ...(beside
      ? { flex: `${beside} 1 ${beside * (CARD_BESIDE + CARD_GAP) - CARD_GAP}rem` }
      : { width: "100%" }),
  };

  return (
    <ul
      className={cn("grid min-w-0", className)}
      data-slot="picture-cards"
      style={{ ...shelf, ...style }}
      {...props}
    />
  );
}

const PICTURE_SIZE = 96;

const ITEM_CLASS = "relative isolate flex flex-col";

/** The card is the row's fill at rest, so what a press or the keyboard draws covers it whole. */
const ROW_CLASS =
  "flex-1 flex-col items-center text-center before:inset-(--fill-inset)! before:rounded-(--fill-radius) @max-[32rem]/cover:flex-row @max-[32rem]/cover:text-left";

/** A name starts right under its picture, on one line with the other cards'. */
const CARD_WORDS = {
  marginBottom: cardSize({ card: 1, row: 0 }),
  marginInline: cardSize({ card: 0.75, row: 0 }),
};

/** What a press couldn't do, under the name on a phone and across the card. */
const ERROR_ROOM = {
  paddingInline: `${cardSize({ card: 0.75, row: `(${ROW_PICTURE} + 0.75)` })} ${cardSize({ card: 0.75, row: 0 })}`,
};

const PICTURE_ROOM = {
  height: cardSize({ card: 6, row: ROW_PICTURE }),
  marginBottom: cardSize({ card: 0, row: 0.5 }),
  marginTop: cardSize({ card: 2, row: 0.5 }),
  width: cardSize({ card: 6, row: ROW_PICTURE }),
};

function PictureRoom({ children }: { children: React.ReactNode }) {
  return (
    <span className="@container-size grid shrink-0 place-items-center" style={PICTURE_ROOM}>
      {children}
    </span>
  );
}

/** No wider than nothing on a card; on a row its ink ends where the row does, as `RowChevron`'s. */
const ROW_CHEVRON = {
  marginInlineEnd: "max(var(--edge-pull) * -1, (var(--cover-room, 1rem) - 1rem) * 999)",
  marginInlineStart: cardSize({ card: 0, row: 0.5 }),
  width: cardSize({ card: 0, row: 1 }),
};

/** At a row's end, and in a card's corner: what's there gives way to a spinner while a press waits. */
function RowEnd({ children }: { children?: React.ReactNode }) {
  return (
    <span
      className="absolute flex shrink-0 items-center @max-[32rem]/cover:static"
      style={{ insetInlineEnd: "0.875rem", top: "0.875rem" }}
    >
      <BusyIcon className="min-h-4 min-w-4 items-center">{children}</BusyIcon>
    </span>
  );
}

/** What a press does: a page to open, a start that resolves to false for a failure to show, or anything else. */
export type PictureOpen = StopOpen | { onClick: () => void };

function CardRow({
  children,
  end,
  open,
}: {
  children: React.ReactNode;
  end?: React.ReactNode;
  open?: PictureOpen;
}) {
  if (!open) {
    return (
      <ListRow className={ROW_CLASS}>
        {children}
        {end && <RowEnd>{end}</RowEnd>}
      </ListRow>
    );
  }

  if ("href" in open) {
    return (
      <ListRowLink
        className={ROW_CLASS}
        end={<RowEnd>{end}</RowEnd>}
        href={open.href}
        lessonWritten={open.lessonWritten}
      >
        {children}
      </ListRowLink>
    );
  }

  return "start" in open ? (
    <StepStartRow chevron={false} className={ROW_CLASS} errorStyle={ERROR_ROOM} start={open.start}>
      {children}
      <RowEnd>{end}</RowEnd>
    </StepStartRow>
  ) : (
    <ListRowButton chevron={false} className={ROW_CLASS} onClick={open.onClick}>
      {children}
      <RowEnd>{end}</RowEnd>
    </ListRowButton>
  );
}

/**
 * Behind a card only: a row stands on the page, so there none of it is left. In styles, not classes,
 * which every page would wait for.
 */
const GROUND: React.CSSProperties = {
  clipPath: `inset(-1px calc(${WHOLE_ROW}) -1px -1px)`,
  zIndex: -1,
};

function CardGround({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <span
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 rounded-xl", className)}
      data-slot="picture-card-ground"
      style={{ ...GROUND, ...style }}
    />
  );
}

/**
 * `waiting` isn't ready yet, `making` is being made right now, and `known` is done without being
 * studied.
 */
export type PictureState = "done" | "known" | "making" | "ready" | "waiting";

function isOver(state: PictureState): boolean {
  return state === "done" || state === "known";
}

function StateMark({ mark, state }: { mark?: React.ReactNode; state: PictureState }) {
  const t = useExtracted();
  const alreadyKnown = useAlreadyKnownWords();

  if (state === "making") {
    return <Spinner aria-label={t("Getting ready…")} className="text-muted-foreground" />;
  }

  return isOver(state) ? (
    <>
      {state === "known" ? <StatusMark status="skipped" /> : <DoneMark />}
      <span className="sr-only">
        {state === "known"
          ? alreadyKnown
          : t({
              description:
                "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
              id: "studyItemDone",
              message: "Done",
            })}
      </span>
    </>
  ) : (
    mark
  );
}

/**
 * One thing by its picture, with its name under it: what isn't ready is a line drawing, what's done
 * has a check and a quiet name. One already known stays a drawing, passed over.
 */
export function PictureCard({
  art,
  children,
  chevron = true,
  ground = "neutral",
  mark,
  open,
  picture = null,
  state = "ready",
  title,
}: {
  /** In the picture's place: a face, a ring, any drawing. The room is a container, so `size="88cqw"` follows it from a card to a row. */
  art?: React.ReactNode;
  /** One small thing under the name. */
  children?: React.ReactNode;
  /** Where the card is a row, it ends with a chevron when it opens something. */
  chevron?: boolean;
  ground?: Ground;
  /** In its corner until it's done: a count, a time, an icon. */
  mark?: React.ReactNode;
  /** Left out, it can't be pressed. */
  open?: PictureOpen;
  picture?: LessonIcon | null;
  state?: PictureState;
  title: React.ReactNode;
}) {
  const hasMark = isOver(state) || state === "making" || Boolean(mark);
  const hasChevron = chevron && open !== undefined;

  const end = (hasMark || hasChevron) && (
    <span className="flex items-center">
      {hasMark && <StateMark mark={mark} state={state} />}
      {hasChevron && (
        <ChevronRightIcon
          aria-hidden="true"
          className="text-faint edge h-4 shrink-0"
          style={ROW_CHEVRON}
        />
      )}
    </span>
  );

  return (
    <li className={ITEM_CLASS} data-slot="picture-card" data-state={state}>
      <CardGround {...getGround(ground)} />
      <CardRow end={end} open={open}>
        <PictureRoom>
          {art ?? (
            <LessonPicture
              className="text-muted-foreground size-full"
              drawn={state === "known" || state === "making" || state === "waiting"}
              picture={picture}
              size={PICTURE_SIZE}
            />
          )}
        </PictureRoom>
        <ListRowContent className="min-h-0 justify-start" style={CARD_WORDS}>
          <ListRowTitle
            className={cn(
              "long-words wrap-anywhere",
              isOver(state) && "text-muted-foreground font-normal",
            )}
          >
            {title}
          </ListRowTitle>
          {children && (
            <span
              className="text-muted-foreground mt-auto text-xs"
              data-slot="picture-card-foot"
              style={{ paddingTop: cardSize({ card: 0.5, row: 0.125 }) }}
            >
              <span className="inline-flex items-center gap-1.5">{children}</span>
            </span>
          )}
        </ListRowContent>
      </CardRow>
    </li>
  );
}

/** Where one more would go: the last of the cards. */
export function PictureCardAdd({
  children,
  open,
}: {
  children: React.ReactNode;
  open: PictureOpen;
}) {
  return (
    <li className={ITEM_CLASS} data-slot="picture-card-add">
      <CardGround className="border-input border border-dashed" />
      <CardRow open={open}>
        <PictureRoom>
          <PlusIcon aria-hidden="true" className="text-muted-foreground size-6" />
        </PictureRoom>
        <ListRowContent className="min-h-0 justify-start" style={CARD_WORDS}>
          <ListRowTitle className="long-words text-muted-foreground wrap-anywhere">
            {children}
          </ListRowTitle>
        </ListRowContent>
      </CardRow>
    </li>
  );
}

/** How many wait behind a card, in its corner. What they are is for a screen reader. */
export function PictureCardCount({ count, label }: { count: number; label: string }) {
  return (
    <span className="bg-foreground text-background text-2xs grid h-5 min-w-5 place-items-center rounded-full px-1.5 font-medium tabular-nums">
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** A card's place while what it shows is on its way. */
export function PictureCardSkeleton() {
  return (
    <li className={ITEM_CLASS}>
      <CardGround {...getGround("neutral")} />
      <CardRow>
        <PictureRoom>
          <Skeleton as="span" className="size-full" />
        </PictureRoom>
        <ListRowContent className="min-h-0 justify-start" style={CARD_WORDS}>
          <Skeleton as="span" className="h-3 w-32 max-w-full rounded-sm" />
        </ListRowContent>
      </CardRow>
    </li>
  );
}
