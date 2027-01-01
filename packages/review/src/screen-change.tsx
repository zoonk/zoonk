import {
  type ReviewItem,
  type ReviewLine,
  type ScreenPicture,
} from "@zoonk/core/brands/changes/get-brand-change-review";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { ProductPlace } from "@zoonk/player/lesson/_components/product-place";
import { WaysCompared } from "@zoonk/player/lesson/_components/ways-compared";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { findCodeFences } from "@zoonk/utils/code-fence";
import { CheckIcon, EyeOffIcon, XIcon } from "lucide-react";
import { ChangedText } from "./changed-text";
import { Labeled, Note } from "./labeled";
import { OptionPictures } from "./option-pictures";
import { ReadAloud } from "./read-aloud";
import { type ReviewWords } from "./review-words";
import { ReviewedPicture } from "./reviewed-picture";
import { ScreenChart } from "./screen-chart";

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

/** Code reads as code, not as marks around words, until some of it changes. */
function readsAsCode({ after, before }: ReviewLine): boolean {
  return (
    after !== null &&
    (before === null || before === after) &&
    findCodeFences(after.split("\n")).length > 0
  );
}

export function ScreenLine({ line, words }: { line: ReviewLine; words: ReviewWords }) {
  if (line.role === "answer" || line.role === "step") {
    return <PickLine line={line} words={words} />;
  }

  if (line.after !== null && readsAsCode(line)) {
    return <RichTextBlocks className="w-full" text={line.after} />;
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

function ScreenLines({
  isNew,
  item: { lines, optionPictures },
  words,
}: {
  isNew: boolean;
  item: Pick<Screen, "lines" | "optionPictures">;
  words: ReviewWords;
}) {
  const answers = lines.filter(({ role }) => role === "answer");

  const optionOf = (line: ReviewLine | undefined) =>
    optionPictures.find(({ index }) => line !== undefined && answers[index] === line);

  const unplaced = optionPictures.filter(({ index }) => !answers[index]);

  return (
    <>
      {lines.map((line, index) => {
        const option = optionOf(line);
        const above = lines[index - 1];

        return (
          <div
            className={cn(
              line.role === "text" &&
                above?.role === "answer" &&
                !optionOf(above) &&
                "text-muted-foreground -mt-2 ps-6.5 text-sm",
            )}
            // oxlint-disable-next-line react/no-array-index-key -- a screen's lines never reorder
            key={index}
          >
            <ScreenLine line={line} words={words} />
            {option && <OptionPictures isNew={isNew} option={option} words={words} />}
          </div>
        );
      })}
      {unplaced.map((option) => (
        <OptionPictures isNew={isNew} key={option.index} option={option} words={words} />
      ))}
    </>
  );
}

type Figure = NonNullable<Screen["figure"]["after"]>;

function FigureSide({
  figure: { chart, compare, place },
  isPage,
  note,
}: {
  figure: Figure;
  isPage: boolean;
  note: string | null;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {note && <p className="text-muted-foreground text-xs">{note}</p>}
      <div className="review-figure">
        {chart && <ScreenChart chart={chart} isPlain={isPage} />}
        {compare && <WaysCompared compare={compare} />}
        {place && <ProductPlace place={place} />}
      </div>
    </div>
  );
}

function FigureChange({
  item: {
    figure: { after, before },
    isPage,
  },
  isNew,
  words: { screens },
}: {
  isNew: boolean;
  item: Pick<Screen, "figure" | "isPage">;
  words: ReviewWords;
}) {
  const isSame = JSON.stringify(after) === JSON.stringify(before);

  return (
    <>
      {before && !isSame && <FigureSide figure={before} isPage={isPage} note={screens.removed} />}
      {after && (
        <FigureSide figure={after} isPage={isPage} note={isNew || isSame ? null : screens.added} />
      )}
    </>
  );
}

type Button = NonNullable<Screen["button"]["after"]>;

function ButtonSide({ button: { label, url }, note }: { button: Button; note: string | null }) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      {note && <p className="text-muted-foreground text-xs">{note}</p>}
      <span className={buttonVariants({ size: "sm" })}>{label}</span>
      <a
        className="text-muted-foreground text-sm wrap-anywhere underline underline-offset-4"
        href={url}
        rel="noreferrer"
        target="_blank"
      >
        {url}
      </a>
    </div>
  );
}

function ButtonChange({
  button: { after, before },
  isNew,
  words: { screens },
}: {
  button: Screen["button"];
  isNew: boolean;
  words: ReviewWords;
}) {
  const isSame = after?.label === before?.label && after?.url === before?.url;

  return (
    <>
      {before && !isSame && <ButtonSide button={before} note={screens.removed} />}
      {after && <ButtonSide button={after} note={isNew || isSame ? null : screens.added} />}
    </>
  );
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
  const { button, facts, hasUnseen, isProduct, picture } = item;
  const note = isNewLesson ? null : getScreenNote(item, words);
  const read = <ScreenLines isNew={isNewLesson} item={item} words={words} />;

  return (
    <div className="flex flex-col gap-3">
      {note && <p className="text-muted-foreground text-xs">{note}</p>}
      {!isProduct && read}
      <PictureChange isNew={isNewLesson} picture={picture} words={words} />
      {isProduct && read}
      <FigureChange item={item} isNew={isNewLesson} words={words} />
      <ButtonChange button={button} isNew={isNewLesson} words={words} />
      {facts.map(({ after, before, part }) => {
        const text = <ChangedText after={after} before={isNewLesson ? after : before} />;

        return part === "alt" ? (
          <ReadAloud key={part} words={words}>
            {text}
          </ReadAloud>
        ) : (
          <Labeled key={`${part}${after ?? before ?? ""}`} label={words.parts[part]}>
            <p className="wrap-anywhere whitespace-pre-line">{text}</p>
          </Labeled>
        );
      })}
      {hasUnseen && <Note icon={EyeOffIcon}>{words.unseen}</Note>}
    </div>
  );
}
