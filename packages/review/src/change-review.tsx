import {
  type ReviewItem,
  type ReviewLine,
  type ReviewPart,
  type ReviewPicture,
  type ReviewedChange,
} from "@zoonk/core/brands/changes/get-brand-change-review";
import { cn } from "@zoonk/ui/lib/utils";
import {
  CheckIcon,
  EyeOffIcon,
  ImageIcon,
  MinusIcon,
  MoveVerticalIcon,
  PlusIcon,
  UndoIcon,
} from "lucide-react";
import { ChangedText } from "./changed-text";
import { listChanges } from "./list-changes";
import { MarkedWords } from "./marked-words";
import { type ReviewWords } from "./review-words";

type Item<Kind extends ReviewItem["kind"]> = Extract<ReviewItem, { kind: Kind }>;

function Note({ children, icon: Icon }: { children: React.ReactNode; icon: typeof CheckIcon }) {
  return (
    <p className="text-muted-foreground flex items-center gap-2 text-sm">
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {children}
    </p>
  );
}

function Labeled({ children, label }: { children: React.ReactNode; label: string | null }) {
  return (
    <div className="flex flex-col gap-1">
      {label && <h3 className="text-muted-foreground text-xs">{label}</h3>}
      {children}
    </div>
  );
}

function valueOf(part: ReviewPart | null, value: string | null, words: ReviewWords) {
  return value !== null && part ? (words.values[part]?.[value] ?? value) : value;
}

/** Read as one thing: a marked piece of an address hides where the rest of it goes. */
const READ_WHOLE: ReadonlySet<ReviewPart> = new Set(["applyUrl", "color", "website"]);

function Swatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="ring-foreground/10 size-6 rounded-md ring-1 ring-inset"
      style={{ backgroundColor: color }}
    />
  );
}

function FieldChange({
  item: { after, before, part },
  words,
}: {
  item: Item<"field">;
  words: ReviewWords;
}) {
  const isTitle = part === "title" || part === "name";

  return (
    <Labeled label={part ? words.parts[part] : null}>
      {part === "color" && (
        <span className="flex gap-2 pt-1">
          {[before, after].map((color) => color && <Swatch color={color} key={color} />)}
        </span>
      )}
      <p className={cn("wrap-anywhere", isTitle && "text-section")}>
        {before === null ? (
          valueOf(part, after, words)
        ) : (
          <ChangedText
            after={valueOf(part, after, words)}
            before={valueOf(part, before, words)}
            isWhole={part !== null && READ_WHOLE.has(part)}
          />
        )}
      </p>
    </Labeled>
  );
}

/** One list as it will be, with what leaves struck out at its end and what moves marked. */
function ListChange({
  item: { after, before, of },
  words,
}: {
  item: Item<"list">;
  words: ReviewWords;
}) {
  const nameOf = (entry: string) =>
    of === "languages" ? (words.languages[entry] ?? entry) : entry;

  const changes = listChanges({ after, before });
  const removed = before.filter((_, index) => changes.before[index] === "removed");
  const Rows = of === "languages" ? "ul" : "ol";

  return (
    <Labeled label={words.lists[of]}>
      <Rows className={cn("flex flex-col gap-1.5", Rows === "ol" && "list-decimal ps-5")}>
        {after.map((entry, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- two entries can read the same, and the list never reorders
          <li className="wrap-anywhere" key={index}>
            {changes.after[index] === "added" ? (
              <MarkedWords kind="added" text={nameOf(entry)} />
            ) : (
              nameOf(entry)
            )}
            {changes.after[index] === "moved" && (
              <span className="text-muted-foreground ms-2 inline-flex items-center gap-1 text-xs">
                <MoveVerticalIcon aria-hidden="true" className="size-3" />
                {words.moved}
              </span>
            )}
          </li>
        ))}
      </Rows>
      {removed.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {removed.map((entry, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- as above
            <li className="wrap-anywhere" key={index}>
              <MarkedWords kind="removed" text={nameOf(entry)} />
            </li>
          ))}
        </ul>
      )}
    </Labeled>
  );
}

function rightnessLabel({ after, before }: NonNullable<ReviewLine["correct"]>, words: ReviewWords) {
  if (after) {
    return before ? words.right : words.nowRight;
  }

  return before ? words.noLongerRight : null;
}

function AnswerLine({ line, words }: { line: ReviewLine; words: ReviewWords }) {
  const isRight = line.correct?.after ?? false;
  const label = line.correct && rightnessLabel(line.correct, words);
  const changesRight = line.correct !== null && line.correct.after !== line.correct.before;

  return (
    <p className="flex items-start gap-2.5">
      <span
        aria-hidden="true"
        className={cn(
          "mt-1 grid size-4 shrink-0 place-items-center rounded-full border",
          isRight && "border-success bg-success text-background",
        )}
      >
        {isRight && <CheckIcon className="size-3" strokeWidth={3} />}
      </span>
      <span className="min-w-0 wrap-anywhere">
        <ChangedText after={line.after} before={line.before} />
        {label && (
          <span className={cn("ms-2 text-xs", changesRight ? "font-medium" : "sr-only")}>
            {label}
          </span>
        )}
      </span>
    </p>
  );
}

function ScreenLine({ line, words }: { line: ReviewLine; words: ReviewWords }) {
  if (line.role === "answer") {
    return <AnswerLine line={line} words={words} />;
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
  picture: ReviewPicture;
}) {
  return (
    <figure className="flex flex-col gap-1">
      {label && <figcaption className="text-muted-foreground text-xs">{label}</figcaption>}
      {/* oxlint-disable-next-line nextjs/no-img-element -- A stored lesson picture, already sized; the package has no Next.js. */}
      <img alt={picture.alt ?? ""} className="w-full rounded-xl border" src={picture.url} />
    </figure>
  );
}

function PictureChange({
  picture: { after, before },
  words,
}: {
  picture: Item<"screen">["picture"];
  words: ReviewWords;
}) {
  if (after && after.url === before?.url) {
    return <PictureSide label={null} picture={after} />;
  }

  return before || after ? (
    <div className="grid gap-3 sm:grid-cols-2">
      {before && <PictureSide label={words.pictures.removed} picture={before} />}
      {after && <PictureSide label={words.pictures.added} picture={after} />}
    </div>
  ) : null;
}

function ScreenChange({ item, words }: { item: Item<"screen">; words: ReviewWords }) {
  const { change, hasUnseen, lines, picture, was } = item;

  return (
    <div className="flex flex-col gap-3">
      {(change !== "changed" || was !== null) && (
        <p className="text-muted-foreground text-xs">
          {change === "changed" ? words.moved : words.screens[change]}
        </p>
      )}
      {lines.map((line, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- a screen's lines never reorder
        <ScreenLine key={index} line={line} words={words} />
      ))}
      <PictureChange picture={picture} words={words} />
      {hasUnseen && <Note icon={EyeOffIcon}>{words.unseen}</Note>}
    </div>
  );
}

const PRESENCE_ICONS = {
  archived: MinusIcon,
  created: PlusIcon,
  removed: MinusIcon,
  restored: UndoIcon,
} as const;

function Outline({ description, lessons, title }: Item<"outline">) {
  return (
    <div className="flex flex-col gap-3">
      {title && (
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold wrap-anywhere">{title}</h3>
          {description && <p className="text-muted-foreground text-sm">{description}</p>}
        </div>
      )}
      <ol className="flex list-decimal flex-col gap-3 ps-5">
        {lessons.map((lesson, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- two lessons can share a title, and the list never reorders
          <li className="wrap-anywhere" key={index}>
            <span className="font-medium">{lesson.title}</span>
            <span className="text-muted-foreground block text-sm">{lesson.description}</span>
            {lesson.canDo && <span className="block text-sm">{lesson.canDo}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function ItemView({ item, words }: { item: ReviewItem; words: ReviewWords }) {
  switch (item.kind) {
    case "field":
      return <FieldChange item={item} words={words} />;
    case "lesson":
      return (
        <Labeled label={item.of === "ideas" ? words.ideas : words.words}>
          {item.lines.map((line, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- the lines never reorder
            <ScreenLine key={index} line={line} words={words} />
          ))}
          {item.hasUnseen && <Note icon={EyeOffIcon}>{words.unseen}</Note>}
        </Labeled>
      );
    case "list":
      return <ListChange item={item} words={words} />;
    case "outline":
      return <Outline {...item} />;
    case "presence":
      return <Note icon={PRESENCE_ICONS[item.change]}>{words.presence[item.change]}</Note>;
    case "screen":
      return <ScreenChange item={item} words={words} />;
    default:
      return item satisfies never;
  }
}

/** One change as the people who read it will see it, with what goes struck out and what's new marked. */
export function ChangeReview({
  change: { items, media, title, unit },
  words,
}: {
  change: ReviewedChange;
  words: ReviewWords;
}) {
  const heading = title ?? words.units[unit];

  // A lone screen that opens with its own title needs no second one over it.
  const [only] = items;
  const [first] = items.length === 1 && only?.kind === "screen" ? only.lines : [];

  return (
    <article className="flex flex-col gap-6 rounded-2xl border p-5 leading-7 sm:p-8">
      {heading && (
        <h2
          className={cn(first?.role === "title" ? "text-muted-foreground text-sm" : "text-section")}
        >
          {heading}
        </h2>
      )}
      {items.map((item, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- a change's items never reorder
        <ItemView item={item} key={index} words={words} />
      ))}
      {media !== "ready" && (
        <Note icon={ImageIcon}>{media === "failed" ? words.drawingFailed : words.drawing}</Note>
      )}
    </article>
  );
}
