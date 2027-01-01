import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import {
  PictureCard,
  PictureCards,
  type PictureOpen,
  type PictureState,
} from "@zoonk/learn/_components/picture-card";
import { pictureColumns } from "@zoonk/learn/_components/picture-columns";
import { ProgressRing } from "@zoonk/learn/_components/progress-ring";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CountMark } from "./count-mark";
import { type PictureKind, getKindPicture } from "./kind-stickers";

/** In rem, so a class's doors are one row beside the menu. */
const LEAST = 9;

function getColumns(fill: boolean): string {
  return String(pictureColumns({ fill, least: LEAST }).gridTemplateColumns);
}

const COLUMNS: CSSPropertiesWithVariables = {
  ...pictureColumns({ least: LEAST }),
  "--few": getColumns(false),
  "--fill-inset": "0px",
  "--many": getColumns(true),
  // The cards of a cover's shelf share its row. On a page that's a column, that would stretch them down it.
  flex: "none",
  gridTemplateColumns: "var(--columns)",
};

/**
 * A card alone keeps the size it has among others: half a phone, and at most 18rem on a computer, where four fill the
 * row. The answers of a question share its column.
 */
const SIZES =
  "[--columns:var(--few)] sm:[--columns:var(--many)] sm:has-[>:last-child:nth-child(1)]:max-w-72 sm:has-[>:last-child:nth-child(2)]:max-w-144 sm:has-[>:last-child:nth-child(3)]:max-w-216 in-data-[slot=question-page]:mx-auto in-data-[slot=question-page]:w-full in-data-[slot=question-page]:[--columns:var(--many)]";

/**
 * Two in a row on a phone, where they're shorter so more of them are in sight, and up to seven in one where there's
 * room. They go after a cover's `CoverShelf`, not in it, which would make them rows.
 */
export function Doors({ className, style, ...props }: React.ComponentProps<typeof PictureCards>) {
  return (
    <PictureCards
      className={cn("max-sm:[--cover-room:0.5rem]", SIZES, className)}
      style={{ ...COLUMNS, ...style }}
      {...props}
    />
  );
}

function LockMark() {
  const t = useExtracted();

  return (
    <>
      <LockIcon aria-hidden="true" className="text-muted-foreground size-4" />
      <span className="sr-only">
        {t({
          description:
            "Said by a screen reader after the name of a page that asks for a code first.",
          message: "Locked",
        })}
      </span>
    </>
  );
}

function PickedMark() {
  const t = useExtracted();

  return (
    <>
      <DoneMark />
      <span className="sr-only">
        {t({
          description: "Said by a screen reader after the name of an answer somebody chose.",
          message: "Picked",
        })}
      </span>
    </>
  );
}

/** In the ring's own 100 units: heavy enough to read at the size of a check. */
const RING_STROKE = 15;

/** One page to open, by its picture and its name. */
export function Door({
  count,
  isLocked = false,
  isPicked = false,
  mark,
  open,
  progress,
  state,
  title,
  ...shown
}: (
  | {
      /** In the picture's place, such as faces (`size="38cqw"`). */
      art: React.ReactNode;
    }
  | { kind: PictureKind }
  | { picture: LessonIcon | null }
) & {
  children?: React.ReactNode;
  /** Black is something to do, and amber somebody who needs whoever is reading. */
  count?: { label: string; tone?: "needed" | "todo"; value: number };
  /** Opens after a second step. */
  isLocked?: boolean;
  /** One of the answers somebody chose, where a question takes several. */
  isPicked?: boolean;
  /** Anything else in its corner, such as how far along something is. */
  mark?: React.ReactNode;
  /** Left out, it can't be opened. */
  open?: PictureOpen;
  /** How much of it is done, before all of it is. */
  progress?: { label: string; share: number };
  /** `done` has its check. */
  state?: PictureState;
  title: string;
}) {
  const { children } = shown;

  const picture = "kind" in shown ? getKindPicture(shown.kind) : null;

  return (
    <PictureCard
      art={"art" in shown ? shown.art : undefined}
      chevron={false}
      ground={isPicked ? "learn" : undefined}
      mark={
        (isLocked && <LockMark />) ||
        (isPicked && <PickedMark />) ||
        mark ||
        (progress && progress.share > 0 && (
          <>
            <ProgressRing className="size-5" share={progress.share} strokeWidth={RING_STROKE} />
            <span className="sr-only">{progress.label}</span>
          </>
        )) ||
        (count && count.value > 0 && (
          <CountMark count={count.value} label={count.label} tone={count.tone} />
        ))
      }
      open={open}
      picture={"picture" in shown ? shown.picture : picture}
      state={state}
      title={title}
    >
      {children}
    </PictureCard>
  );
}
