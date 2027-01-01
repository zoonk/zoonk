import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import {
  PictureCard,
  PictureCards,
  type PictureOpen,
  type PictureState,
} from "@zoonk/learn/_components/picture-card";
import { pictureColumns } from "@zoonk/learn/_components/picture-columns";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CountMark } from "./count-mark";
import { type PictureKind, getKindPicture } from "./kind-stickers";

/** In rem, so a class's seven are one row beside the menu. */
const LEAST = 9;
/** In rem, the most one of a few takes, so a card alone on a computer is still a card. */
const WIDEST = 18;

const COLUMNS: CSSPropertiesWithVariables = {
  ...pictureColumns({ fill: true, least: LEAST }),
  "--fill-inset": "0px",
  // The cards of a cover's shelf share its row. On a page that's a column, that would stretch them down it.
  flex: "none",
};

/**
 * Two in a row on a phone, where they're shorter so more of them are in sight, and up to seven in one where there's
 * room. They go after a cover's `CoverShelf`, not in it, which would make them rows.
 */
export function Doors({
  className,
  count,
  style,
  ...props
}: React.ComponentProps<typeof PictureCards> & {
  /** How many there are, where that may be one or two. Left out, they share the whole row. */
  count?: number;
}) {
  return (
    <PictureCards
      className={cn("max-sm:[--cover-room:0.5rem]", className)}
      style={{ ...COLUMNS, ...(count && { maxWidth: `${count * WIDEST}rem` }), ...style }}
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

/** One page to open, by its picture and its name. */
export function Door({
  count,
  isLocked = false,
  isPicked = false,
  open,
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
  /** Left out, it can't be opened. */
  open?: PictureOpen;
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
