import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { TricksterFace } from "@zoonk/ui/components/trickster-face";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon } from "lucide-react";
import { CoverPaper } from "./cover-paper";
import { COVER_ART_WIDTH, COVER_ROOM, coverSize, coverSquare } from "./cover-size";
import { type Ground, getGround } from "./ground";
import { KindIcon, type LearnKind } from "./kind-tile";
import { LessonIconSvgDrawing } from "./lesson-icon-drawing";
import { LessonPicture } from "./lesson-picture";

/**
 * What a cover is about: a lesson by its own picture, the rest of Learn's by their marks. Outside
 * Learn it's a sticker or any drawing, such as faces, on the ground its screen gives it.
 */
export type CoverSubject =
  | { kind: Exclude<LearnKind, "lesson"> | "goalEnd" }
  | {
      /** As large as it draws itself: `CoverFaces`, a crest. */
      drawing: React.ReactNode;
      ground: Ground;
      kind: "drawing";
    }
  | {
      ground: Ground;
      /** Not ready yet: a line drawing with no color behind it. */
      held?: boolean;
      kind: "sticker";
      picture: LessonIcon | null;
    }
  | {
      /** A lesson that can't start yet, which keeps its place without its color. */
      held?: boolean;
      kind: "lesson";
      picture: LessonIcon | null;
    };

/** Each mark's own hue as a wash behind it. */
const TINT_CLASS = {
  challenge: "bg-trickster/15",
  conversation: "bg-kind-conversation/15",
  essay: "bg-kind-conversation/15",
  goalEnd: "bg-success/15",
  lesson: "bg-success/15",
  mindMap: "bg-kind-mind-map/15",
  mistakes: "bg-kind-review/15",
  mock: "bg-kind-mock/15",
  practice: "bg-kind-review/15",
  review: "bg-kind-review/15",
  test: "bg-kind-mock/15",
} as const satisfies Readonly<Record<LearnKind | "goalEnd", string>>;

function getTint(subject: CoverSubject): { className?: string; style?: React.CSSProperties } {
  if ("held" in subject && subject.held) {
    return { className: "bg-surface-3/60" };
  }

  return "ground" in subject ? getGround(subject.ground) : { className: TINT_CLASS[subject.kind] };
}

function hasPicture(
  subject: CoverSubject,
): subject is Extract<CoverSubject, { picture: LessonIcon | null }> & { picture: LessonIcon } {
  return "picture" in subject && subject.picture !== null;
}

const PICTURE_SIZE = 160;
const PICTURE = { phone: 7, wide: 10 };
const LARGE_PICTURE = { phone: 8, wide: 8 };
const MARK = { phone: 3.5, wide: 5.5 };
const LARGE_MARK = { phone: 3.5, wide: 3.5 };
/** A lesson's picture is a sticker, put down by hand. */
const STICKER_TILT = "6deg";

/** A picture or a face, which a low panel shrinks (`CoverArt`). */
function CoverObject({
  children,
  isLarge,
  tilt,
}: {
  children: React.ReactNode;
  isLarge: boolean;
  tilt?: string;
}) {
  return (
    <span
      className="relative block max-h-[82%] *:size-full"
      style={{ ...coverSquare(isLarge ? LARGE_PICTURE : PICTURE), rotate: tilt }}
    >
      {children}
    </span>
  );
}

function CoverMark({ isLarge, subject }: { isLarge: boolean; subject: CoverSubject }) {
  if (subject.kind === "challenge") {
    return (
      <CoverObject isLarge={isLarge}>
        <TricksterFace />
      </CoverObject>
    );
  }

  if (subject.kind === "drawing") {
    return <span className="relative flex">{subject.drawing}</span>;
  }

  if (hasPicture(subject)) {
    return (
      <CoverObject isLarge={isLarge} tilt={isLarge ? undefined : STICKER_TILT}>
        <LessonPicture
          className={subject.kind === "sticker" ? "text-muted-foreground" : undefined}
          drawn={subject.held}
          picture={subject.picture}
          size={PICTURE_SIZE}
        />
      </CoverObject>
    );
  }

  return (
    <span
      className={cn(
        "relative block max-h-[60%] *:size-full",
        (subject.kind === "goalEnd" || (subject.kind === "lesson" && !subject.held)) &&
          "*:text-success",
      )}
      style={coverSquare(isLarge ? LARGE_MARK : MARK)}
    >
      {subject.kind === "goalEnd" ? (
        <FlagIcon aria-hidden="true" />
      ) : (
        <KindIcon kind={subject.kind === "sticker" ? "lesson" : subject.kind} />
      )}
    </span>
  );
}

const PAPER_PICTURE = 60;
const PAPER_MARK = 46;

/** The paper behind a cover's own picture or mark; what's held goes without, as it does without color. */
function SubjectPaper({ subject }: { subject: CoverSubject }) {
  if (subject.kind === "drawing") {
    return null;
  }

  if (subject.kind !== "lesson" && subject.kind !== "sticker") {
    return (
      <CoverPaper size={PAPER_MARK}>
        {subject.kind === "challenge" && <TricksterFace className="size-full" />}
        {subject.kind === "goalEnd" && <FlagIcon className="text-success" size={PAPER_MARK} />}
        {subject.kind !== "challenge" && subject.kind !== "goalEnd" && (
          <KindIcon kind={subject.kind} size={PAPER_MARK} />
        )}
      </CoverPaper>
    );
  }

  if (subject.held) {
    return null;
  }

  return subject.picture ? (
    <CoverPaper size={PAPER_PICTURE}>
      <LessonIconSvgDrawing
        className={subject.kind === "lesson" ? "text-success" : undefined}
        icon={subject.picture}
        size={PAPER_PICTURE}
      />
    </CoverPaper>
  ) : (
    <CoverPaper size={PAPER_MARK}>
      <KindIcon
        className={subject.kind === "lesson" ? "text-success" : undefined}
        kind="lesson"
        size={PAPER_MARK}
      />
    </CoverPaper>
  );
}

export function CoverPicture({
  children,
  className,
  isLarge = false,
  paper,
  style,
  subject,
  ...props
}: Omit<React.ComponentProps<"span">, "role"> & {
  /** Its picture a size up, where it's a screen's one object. */
  isLarge?: boolean;
  /** Behind its picture. */
  paper?: React.ReactNode;
  subject: CoverSubject;
}) {
  const tint = getTint(subject);

  return (
    <span
      className={cn(
        "relative flex items-center justify-center overflow-hidden",
        tint.className,
        className,
      )}
      data-kind={subject.kind}
      data-slot="cover-picture"
      style={{ ...tint.style, ...style }}
      {...props}
    >
      {paper}
      <CoverMark isLarge={isLarge} subject={subject} />
      {children}
    </span>
  );
}

/**
 * What's next with the rest of its stage (`StageLessons`). On a phone the lessons are rows under the
 * cover; where there's room each is a card, beside the cover when they all fit there and in a row
 * under it when they don't.
 */
export function CoverShelf({ children, className, ...props }: React.ComponentProps<"div">) {
  return (
    <div className={cn("@container/cover w-full", className)} data-slot="cover-shelf" {...props}>
      <div className="flex flex-wrap gap-4" style={COVER_ROOM}>
        {children}
      </div>
    </div>
  );
}

/**
 * What's next: its picture, its name, a line about it and its one action. On a phone the picture runs
 * past the page's gutter to both edges of the screen, with the words under it on the page's own edge.
 * Where there's room it's one card, the picture at its end. The words stand on the card's lower edge,
 * so the action keeps its place whatever the name's length.
 */
export function Cover({ className, ...props }: React.ComponentProps<"section">) {
  return (
    <section
      className={cn("relative flex min-w-0 flex-col", className)}
      data-slot="cover"
      style={{ flex: "2 1 30rem", minHeight: coverSize({ phone: 0, wide: 14 }) }}
      {...props}
    />
  );
}

/** Edge to edge on a phone, then the whole card, under the words. */
export const COVER_ART_CLASS =
  "-mx-(--page-gutter,0px) h-[clamp(6.5rem,18dvh,9.5rem)] @max-[17rem]/cover:h-16 @min-[32rem]/cover:absolute @min-[32rem]/cover:inset-0 @min-[32rem]/cover:mx-0 @min-[32rem]/cover:h-auto @min-[32rem]/cover:rounded-xl";

export function CoverArt({
  className,
  subject,
  ...props
}: React.ComponentProps<typeof CoverPicture>) {
  return (
    <CoverPicture
      className={cn(COVER_ART_CLASS, className)}
      paper={<SubjectPaper subject={subject} />}
      style={{
        // All but the picture's part, or nothing on a phone.
        paddingInlineStart: `clamp(0px, var(--cover-room, 0rem) * 999, 100% - ${COVER_ART_WIDTH}rem)`,
      }}
      subject={subject}
      {...props}
    />
  );
}

/** A few words on the picture's corner, where they take no line from what's under it. */
export function CoverTag({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("bg-background absolute top-3 flex rounded-sm", className)}
      data-slot="cover-tag"
      style={{ insetInlineEnd: coverSize({ phone: 0, wide: 0.75 }) }}
      {...props}
    />
  );
}

export function CoverBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("relative mt-auto flex min-w-0 flex-col", className)}
      data-slot="cover-body"
      style={{
        paddingBlock: `${coverSize({ phone: 1, wide: 2 })} ${coverSize({ phone: 0, wide: 2 })}`,
        paddingInline: `${coverSize({ phone: 0, wide: 2 })} ${coverSize({ phone: 0, wide: COVER_ART_WIDTH })}`,
      }}
      {...props}
    />
  );
}

export function CoverTitle({
  as: Heading = "h2",
  children,
  className,
  ...props
}: React.ComponentProps<"h2"> & {
  /** `h1` where the cover is the whole page, whose name this is then. */
  as?: "h1" | "h2";
}) {
  return (
    <Heading
      className={cn(
        "long-words max-w-lg text-lg leading-snug font-semibold tracking-tight text-balance wrap-anywhere @min-[32rem]/cover:text-2xl @min-[32rem]/cover:leading-tight",
        className,
      )}
      data-slot="cover-title"
      {...props}
    >
      {children}
    </Heading>
  );
}

/**
 * Room for two lines always on a phone, so the action under it holds its place from one cover to the
 * next. Text set very large puts it under the action instead, which keeps that on the first screen.
 */
export function CoverLine({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "text-muted-foreground mt-1 min-h-[2lh] max-w-lg text-sm leading-relaxed text-pretty @max-[17rem]/cover:order-last @max-[17rem]/cover:mt-4 @max-[17rem]/cover:min-h-0 @min-[32rem]/cover:mt-2 @min-[32rem]/cover:min-h-0 @min-[32rem]/cover:text-base @min-[32rem]/cover:leading-snug",
        className,
      )}
      data-slot="cover-line"
      {...props}
    />
  );
}

/**
 * The main action, alone or last beside another; two that don't fit on one line take one each. They
 * share the width of a phone, and where there's room they start at the words' edge.
 */
export function CoverActions({ className, ...props }: React.ComponentProps<"div">) {
  const style: CSSPropertiesWithVariables = {
    // From nothing, each is as wide as its label before they share what's left.
    "--cover-action": coverSize({ phone: 6, wide: 0 }),
    marginTop: coverSize({ phone: 0.875, wide: 1.25 }),
    minWidth: coverSize({ phone: 0, wide: 12 }),
  };

  return (
    <div
      className={cn(
        "flex flex-wrap gap-2 *:min-w-fit *:flex-1 *:basis-(--cover-action) @min-[32rem]/cover:self-start @min-[32rem]/cover:*:min-w-max",
        className,
      )}
      data-slot="cover-actions"
      style={style}
      {...props}
    />
  );
}
