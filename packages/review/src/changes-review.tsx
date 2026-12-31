import { type ReviewedChange } from "@zoonk/core/brands/changes/get-brand-change-review";
import { cn } from "@zoonk/ui/lib/utils";
import { ImageIcon, PlusIcon } from "lucide-react";
import { ChangeItem, NewLesson } from "./change-item";
import { Note } from "./labeled";
import { LessonBoard, listBoardScreens } from "./lesson-board";
import { NewMediaList } from "./new-media";
import { type ReviewWords } from "./review-words";

const CARD_CLASS = "rounded-2xl border p-5 leading-7 sm:p-8";

/** What happened to a change, by its status; one left out says nothing. */
type StatusNotes = Partial<Record<ReviewedChange["status"], string>>;

function StatusNote({ notes, status }: { notes: StatusNotes; status: ReviewedChange["status"] }) {
  return notes[status] ? <p className="text-muted-foreground text-sm">{notes[status]}</p> : null;
}

function isRewrite({ items }: ReviewedChange): boolean {
  return items.length > 0 && items.every((item) => item.kind === "rewrite");
}

/** Lessons written again have nothing to read yet, so they're one list instead of a card each. */
function RewriteList({
  changes,
  notes,
  words,
}: {
  changes: readonly ReviewedChange[];
  notes: StatusNotes;
  words: ReviewWords;
}) {
  return (
    <article className={cn("flex flex-col gap-4", CARD_CLASS)}>
      <h2 className="text-section">{words.rewrites}</h2>
      <ul className="flex flex-col divide-y">
        {changes.map((change) => (
          <li className="flex flex-col gap-1 py-4 first:pt-0 last:pb-0" key={change.id}>
            <h3 className="font-medium wrap-anywhere">{change.title}</h3>
            {change.items.map((item, index) => (
              // oxlint-disable-next-line react/no-array-index-key -- a change's items never reorder
              <ChangeItem item={item} key={index} words={words} />
            ))}
            <StatusNote notes={notes} status={change.status} />
          </li>
        ))}
      </ul>
    </article>
  );
}

/** Everything proposed together, in the order it was, with what happened to each in `notes`. */
export function ChangesReview({
  changes,
  notes,
  words,
}: {
  changes: readonly ReviewedChange[];
  notes: StatusNotes;
  words: ReviewWords;
}) {
  const rewrites = changes.filter((change) => isRewrite(change));

  return (
    <>
      {changes
        .filter((change) => !isRewrite(change))
        .map((change) => (
          <div className="flex flex-col gap-2" key={change.id}>
            {listBoardScreens(change).length > 0 ? (
              <NewPageLesson change={change} words={words} />
            ) : (
              <ChangeReview change={change} words={words} />
            )}
            <StatusNote notes={notes} status={change.status} />
          </div>
        ))}
      {rewrites.length > 0 && <RewriteList changes={rewrites} notes={notes} words={words} />}
    </>
  );
}

/** The screens of a lesson that's all new, which read as one. */
function readNewLesson(items: ReviewedChange["items"]) {
  return items.some((item) => item.kind === "presence" && item.change === "created")
    ? items.filter((item) => item.kind === "screen" || item.kind === "lesson")
    : [];
}

function NewPageLesson({ change, words }: { change: ReviewedChange; words: ReviewWords }) {
  const title = change.title ?? words.presence.created;

  return (
    <article className="@container flex flex-col gap-4 border-t pt-6">
      <h2 className="text-section flex gap-2">
        <span className="flex h-lh shrink-0 items-center">
          <PlusIcon aria-hidden="true" className="text-muted-foreground size-5" />
        </span>
        <span className="sr-only">{words.presence.created}</span>
        <span className="min-w-0 wrap-anywhere">{title}</span>
      </h2>
      <LessonBoard
        facts={change.items.filter(({ kind }) => kind !== "presence" && kind !== "screen")}
        screens={listBoardScreens(change)}
        title={title}
        words={words}
      />
      <Drawing change={change} words={words} />
    </article>
  );
}

function Drawing({
  change: { media, newMedia },
  words,
}: {
  change: Pick<ReviewedChange, "media" | "newMedia">;
  words: ReviewWords;
}) {
  return (
    <>
      <NewMediaList change={{ media, newMedia }} words={words} />
      {(media === "failed" || media === "waiting") && (
        <Note icon={ImageIcon}>{media === "failed" ? words.drawingFailed : words.drawing}</Note>
      )}
    </>
  );
}

/** One change as the people who read it will see it, with what goes struck out and what's new marked. */
function ChangeReview({
  change: { items, media, newMedia, status, title, unit },
  words,
}: {
  change: ReviewedChange;
  words: ReviewWords;
}) {
  const isLook = items.length > 0 && items.every((item) => item.kind === "look");
  const heading = title ?? (isLook ? words.look.title : words.units[unit]);
  const lesson = readNewLesson(items);
  const told = items.filter((item) => !lesson.some((entry) => entry === item));

  // A lone screen that opens with its own title needs no second one over it.
  const [only] = items;
  const [first] = items.length === 1 && only?.kind === "screen" ? only.lines : [];

  return (
    <article className={cn("flex flex-col gap-6", CARD_CLASS)}>
      {heading && (
        <h2
          className={cn(first?.role === "title" ? "text-muted-foreground text-sm" : "text-section")}
        >
          {heading}
        </h2>
      )}
      {told.map((item, index) => (
        <ChangeItem
          isDecided={status !== "approved" && status !== "proposed"}
          item={item}
          // oxlint-disable-next-line react/no-array-index-key -- a change's items never reorder
          key={index}
          words={words}
        />
      ))}
      {lesson.length > 0 && <NewLesson items={lesson} words={words} />}
      <Drawing change={{ media, newMedia }} words={words} />
    </article>
  );
}
