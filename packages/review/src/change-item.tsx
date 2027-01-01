import {
  type ReviewItem,
  type ReviewPart,
} from "@zoonk/core/brands/changes/get-brand-change-review";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { cn } from "@zoonk/ui/lib/utils";
import {
  EyeIcon,
  EyeOffIcon,
  MinusIcon,
  MoveVerticalIcon,
  PlusIcon,
  TriangleAlertIcon,
  UndoIcon,
} from "lucide-react";
import { ChangedText } from "./changed-text";
import { CoverChange } from "./cover-change";
import { Labeled, Note } from "./labeled";
import { listChanges } from "./list-changes";
import { LookSides } from "./look-sides";
import { MarkedWords } from "./marked-words";
import { type ReviewWords } from "./review-words";
import { ScreenChange, ScreenLine } from "./screen-change";
import { withoutMarks } from "./without-marks";

type Item<Kind extends ReviewItem["kind"]> = Extract<ReviewItem, { kind: Kind }>;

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

const PRESENCE_ICONS = {
  archived: MinusIcon,
  created: PlusIcon,
  hidden: EyeOffIcon,
  removed: MinusIcon,
  restored: UndoIcon,
  shown: EyeIcon,
} as const;

type OutlineLesson = Item<"outline">["lessons"][number];

function LessonHeading({ canDo, description, title }: Omit<OutlineLesson, "items" | "screens">) {
  return (
    <span className="flex flex-col gap-0.5 wrap-anywhere">
      <span className="font-medium">{title}</span>
      <span className="text-muted-foreground text-sm font-normal">{description}</span>
      {canDo && <span className="text-sm font-normal">{canDo}</span>}
    </span>
  );
}

/** Every screen of a lesson that's new, as one read from top to bottom. */
export function NewLesson({ items, words }: { items: OutlineLesson["items"]; words: ReviewWords }) {
  return (
    <div className="flex flex-col divide-y">
      {items
        .map((item) => withoutMarks(item))
        .map((item, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- a lesson's screens never reorder
          <div className="py-5 first:pt-0 last:pb-0" key={index}>
            {item.kind === "screen" ? (
              <ScreenChange isNewLesson item={item} words={words} />
            ) : (
              <ChangeItem item={item} words={words} />
            )}
          </div>
        ))}
    </div>
  );
}

/** A lesson sent whole opens where it's listed, closed at first so a long course can be read. */
function OutlineRow({ lesson, words }: { lesson: OutlineLesson; words: ReviewWords }) {
  const { items, screens, ...heading } = lesson;

  return items.length > 0 ? (
    <Disclosure aside={words.screenCount(screens)} summary={<LessonHeading {...heading} />}>
      <NewLesson items={items} words={words} />
    </Disclosure>
  ) : (
    <div className="py-4 leading-6">
      <LessonHeading {...heading} />
    </div>
  );
}

function Outline({
  item: { description, lessons, title },
  words,
}: {
  item: Item<"outline">;
  words: ReviewWords;
}) {
  return (
    <div className="flex flex-col gap-3">
      {title && (
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold wrap-anywhere">{title}</h3>
          {description && <p className="text-muted-foreground text-sm">{description}</p>}
        </div>
      )}
      <ol className="flex flex-col divide-y border-t">
        {lessons.map((lesson, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- two lessons can share a title, and the list never reorders
          <li key={index}>
            <OutlineRow lesson={lesson} words={words} />
          </li>
        ))}
      </ol>
    </div>
  );
}

function ReleaseMove({
  item: { chapter, name },
  words,
}: {
  item: Item<"release">;
  words: ReviewWords;
}) {
  if (!chapter) {
    return <Labeled label={words.release}>{name}</Labeled>;
  }

  return (
    <Labeled label={words.newChapter}>
      <p className="wrap-anywhere">{chapter.title}</p>
      <ul className="text-muted-foreground flex list-disc flex-col ps-5 text-sm">
        {chapter.topics.map((topic) => (
          <li key={topic}>{topic}</li>
        ))}
      </ul>
    </Labeled>
  );
}

function Rewrite({
  item: { editedByCompany, why },
  words,
}: {
  item: Item<"rewrite">;
  words: ReviewWords;
}) {
  return (
    <>
      {why && <p className="text-muted-foreground text-sm wrap-anywhere">{why}</p>}
      {editedByCompany && <Note icon={TriangleAlertIcon}>{words.replacesEdit}</Note>}
    </>
  );
}

/** A product's picture at the size its page draws it. */
function MarkChange({
  item: { after, before },
  words: { pictures },
}: {
  item: Item<"picture">;
  words: ReviewWords;
}) {
  return (
    <div className="flex gap-6">
      {before && (
        <Labeled label={pictures.removed}>
          <ProductMark className="size-14" image={before} name="" />
        </Labeled>
      )}
      {after && (
        <Labeled label={pictures.added}>
          <ProductMark className="size-14" image={after} name="" />
        </Labeled>
      )}
    </div>
  );
}

export function ChangeItem({
  isDecided = false,
  item,
  words,
}: {
  /** Nobody has to decide on it anymore, so what it replaces isn't there now. */
  isDecided?: boolean;
  item: ReviewItem;
  words: ReviewWords;
}) {
  switch (item.kind) {
    case "cover":
      return <CoverChange item={item} words={words} />;
    case "field":
      return <FieldChange item={item} words={words} />;
    case "forgotten":
      return <Note icon={PRESENCE_ICONS.removed}>{words.forgotten}</Note>;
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
    case "look":
      return <LookSides isDecided={isDecided} item={item} words={words} />;
    case "outline":
      return <Outline item={item} words={words} />;
    case "release":
      return <ReleaseMove item={item} words={words} />;
    case "rewrite":
      return <Rewrite item={item} words={words} />;
    case "merge":
      return (
        <Labeled label={item.into === null ? words.merges.out : words.merges.into}>
          <p className="wrap-anywhere">{item.into ?? item.was}</p>
        </Labeled>
      );
    case "picture":
      return <MarkChange item={item} words={words} />;
    case "presence":
      return <Note icon={PRESENCE_ICONS[item.change]}>{words.presence[item.change]}</Note>;
    case "screen":
      return <ScreenChange item={item} words={words} />;
    case "unseen":
      return <Note icon={EyeOffIcon}>{words.unseen}</Note>;
    default:
      return item satisfies never;
  }
}
