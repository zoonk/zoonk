import {
  type ReviewItem,
  type ReviewLine,
  type ScreenPicture,
} from "@zoonk/core/brands/changes/get-brand-change-review";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, EyeOffIcon, XIcon } from "lucide-react";
import { ChangedText } from "./changed-text";
import { Labeled, Note } from "./labeled";
import { type ReviewWords } from "./review-words";
import { ReviewedPicture } from "./reviewed-picture";

type Screen = Extract<ReviewItem, { kind: "screen" }>;

/** The step with the mistake, which is the one to pick, or a right answer. */
const MARKS = {
  answer: { Icon: CheckIcon, look: "border-success bg-success text-background" },
  step: { Icon: XIcon, look: "border-destructive bg-destructive text-background" },
} as const;

/** Whether it was the one to pick, and is. A line that goes keeps the mark it had. */
function getPick({ after, correct }: ReviewLine): { is: boolean; was: boolean } {
  const was = correct?.before ?? false;
  return { is: after === null ? was : (correct?.after ?? false), was };
}

function pickedLabel({ is, was }: { is: boolean; was: boolean }, told: ReviewWords["answers"]) {
  if (is) {
    return was ? told.is : told.added;
  }

  return was ? told.removed : null;
}

function PickLine({ line, words }: { line: ReviewLine; words: ReviewWords }) {
  const { is: isPicked, was } = getPick(line);
  const { Icon, look } = MARKS[line.role === "step" ? "step" : "answer"];

  const label = pickedLabel(
    { is: isPicked, was },
    line.role === "step" ? words.mistakes : words.answers,
  );

  return (
    <p className="flex items-start gap-2.5">
      <span
        aria-hidden="true"
        className={cn(
          "mt-1 grid size-4 shrink-0 place-items-center rounded-full border",
          isPicked && look,
        )}
      >
        {isPicked && <Icon className="size-3" strokeWidth={3} />}
      </span>
      <span className="min-w-0 wrap-anywhere">
        <ChangedText after={line.after} before={line.before} />
        {label && (
          <span className={cn("ms-2 text-xs", isPicked === was ? "sr-only" : "font-medium")}>
            {label}
          </span>
        )}
      </span>
    </p>
  );
}

export function ScreenLine({ line, words }: { line: ReviewLine; words: ReviewWords }) {
  if (line.role === "answer" || line.role === "step") {
    return <PickLine line={line} words={words} />;
  }

  return line.role === "title" ? (
    <h3 className="text-section wrap-anywhere">
      <ChangedText after={line.after} before={line.before} />
    </h3>
  ) : (
    <p className="wrap-anywhere whitespace-pre-line">
      <ChangedText after={line.after} before={line.before} />
    </p>
  );
}

function PictureSide({
  label,
  picture,
}: {
  /** What happens to it; null for one that stays. */
  label: string | null;
  picture: ScreenPicture;
}) {
  return (
    <figure className="flex flex-col gap-1">
      {label && <figcaption className="text-muted-foreground text-xs">{label}</figcaption>}
      <ReviewedPicture picture={picture} />
    </figure>
  );
}

/** Moving its ring or showing another part of it changes what people see, though the file is the same. */
function isShownAsBefore(after: ScreenPicture, before: ScreenPicture | null): boolean {
  return JSON.stringify(after) === JSON.stringify(before);
}

function PictureChange({
  isNew,
  picture: { after, before },
  words,
}: {
  isNew: boolean;
  picture: Screen["picture"];
  words: ReviewWords;
}) {
  if (after && (isNew || isShownAsBefore(after, before))) {
    return <PictureSide label={null} picture={after} />;
  }

  return before || after ? (
    <div className="grid gap-3 sm:grid-cols-2">
      {before && <PictureSide label={words.pictures.removed} picture={before} />}
      {after && <PictureSide label={words.pictures.added} picture={after} />}
    </div>
  ) : null;
}

/** What happens to a screen, among others that stay. */
function getScreenNote({ change, was }: Screen, words: ReviewWords): string | null {
  if (change !== "changed") {
    return words.screens[change];
  }

  return was === null ? null : words.moved;
}

export function ScreenChange({
  isNewLesson = false,
  item,
  words,
}: {
  /** All of its lesson is new, which is said once, over it. */
  isNewLesson?: boolean;
  item: Screen;
  words: ReviewWords;
}) {
  const { facts, hasUnseen, lines, optionPictures, picture } = item;
  const note = isNewLesson ? null : getScreenNote(item, words);

  return (
    <div className="flex flex-col gap-3">
      {note && <p className="text-muted-foreground text-xs">{note}</p>}
      {lines.map((line, index) => (
        <div
          className={cn(
            line.role === "text" &&
              lines[index - 1]?.role === "answer" &&
              "text-muted-foreground -mt-2 ps-6.5 text-sm",
          )}
          // oxlint-disable-next-line react/no-array-index-key -- a screen's lines never reorder
          key={index}
        >
          <ScreenLine line={line} words={words} />
        </div>
      ))}
      <PictureChange isNew={isNewLesson} picture={picture} words={words} />
      {optionPictures.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {optionPictures.map(({ option, picture: shown }) => (
            <li key={option}>
              <PictureSide label={option} picture={{ ...shown, frame: null, ring: null }} />
            </li>
          ))}
        </ul>
      )}
      {facts.map(({ after, before, part }) => (
        <Labeled key={`${part}${after ?? before ?? ""}`} label={words.parts[part]}>
          <p className="wrap-anywhere whitespace-pre-line">
            <ChangedText after={after} before={isNewLesson ? after : before} />
          </p>
        </Labeled>
      ))}
      {hasUnseen && <Note icon={EyeOffIcon}>{words.unseen}</Note>}
    </div>
  );
}
