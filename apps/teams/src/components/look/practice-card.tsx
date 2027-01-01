import { getGround } from "@zoonk/learn/_components/ground";
import { type FaceState } from "@zoonk/learn/_components/person-face";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { type FaceLook } from "./face/face-look";
import { type FaceMood } from "./face/face-mood";
import { type DrawnPerson } from "./face/pick-look";
import { type Opens, OpensBox } from "./opens";
import { BubbleTail, PracticeFace, Said } from "./practice-face";

/** One under the other on a phone, up to four across beside a sidebar. */
export function PracticeCards({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <div className="@container/practice">
      <ul
        className={cn(
          "grid grid-cols-1 gap-3 @xl/practice:auto-rows-[minmax(5.75rem,auto)_auto_auto] @xl/practice:grid-cols-[repeat(auto-fill,minmax(15.5rem,1fr))] @xl/practice:gap-4",
          className,
        )}
        data-slot="practice-cards"
        {...props}
      />
    </div>
  );
}

/** A card's bubble, face and caption each share a line with its neighbors', however long the words. */
export const PRACTICE_CARD_ROWS_CLASS =
  "flex @xl/practice:row-span-3 @xl/practice:grid @xl/practice:grid-rows-subgrid @xl/practice:gap-y-0";

const CARD_CLASS =
  "hover:after:bg-foreground/3 active:after:bg-foreground/6 relative w-full flex-1 rounded-xl p-4 after:pointer-events-none after:absolute after:inset-0 after:rounded-xl";

/** Side by side on a phone; a bubble over a face where there's room. */
const PERSON_CLASS =
  "[--surface-3:color-mix(in_srgb,var(--foreground)_14%,transparent)] grid grid-cols-[auto_minmax(0,1fr)] grid-rows-[1fr_auto_auto_1fr] items-center gap-x-4 text-start @xl/practice:row-span-3 @xl/practice:grid-cols-1 @xl/practice:grid-rows-subgrid @xl/practice:justify-items-center @xl/practice:p-5 @xl/practice:text-center";

/** Somebody to practice with, by their face and the first thing they say. */
export function PracticeCard({
  children,
  look,
  mood,
  open,
  person,
  says,
  state,
  who,
}: {
  /** One small thing beside who they are, such as a `PeopleMeter`. */
  children?: React.ReactNode;
  look?: FaceLook;
  mood?: FaceMood;
  open?: Opens;
  person: DrawnPerson;
  /** Without quotation marks. */
  says: string;
  state?: FaceState;
  /** Their name and what they are to whoever practices: "Diane, a customer". */
  who: string;
}) {
  const ground = getGround("conversation");

  return (
    <li className={PRACTICE_CARD_ROWS_CLASS} data-slot="practice-card">
      <OpensBox className={cn(CARD_CLASS, PERSON_CLASS, ground.className)} open={open}>
        <span className="long-words @xl/practice:bg-background relative col-start-2 row-start-2 text-sm font-medium text-pretty wrap-anywhere @xl/practice:col-start-1 @xl/practice:row-start-1 @xl/practice:self-start @xl/practice:rounded-2xl @xl/practice:px-3.5 @xl/practice:py-2.5 @xl/practice:text-balance">
          <Said words={says} />
          <BubbleTail className="hidden @xl/practice:block" />
        </span>
        <PracticeFace
          className="col-start-1 row-span-4 row-start-1 [--practice-face:4.5rem] @xl/practice:row-span-1 @xl/practice:row-start-2 @xl/practice:mt-5 @xl/practice:[--practice-face:6rem]"
          look={look}
          mood={mood}
          person={person}
          size="var(--practice-face)"
          state={state}
        />
        <span className="text-muted-foreground col-start-2 row-start-3 mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs @xl/practice:col-start-1 @xl/practice:mt-3 @xl/practice:justify-center @xl/practice:self-start">
          {who}
          {children}
        </span>
      </OpensBox>
    </li>
  );
}

/** Where somebody of one's own would go: the last of the cards. */
export function PracticeCardAdd({
  children,
  note,
  open,
}: {
  children: React.ReactNode;
  /** A few words under it, such as who sees it. */
  note?: React.ReactNode;
  open: Opens;
}) {
  return (
    <li className={PRACTICE_CARD_ROWS_CLASS} data-slot="practice-card-add">
      <OpensBox
        className={cn(
          CARD_CLASS,
          "border-input flex min-h-26 items-center gap-4 border border-dashed text-start @xl/practice:row-span-3 @xl/practice:flex-col @xl/practice:justify-center @xl/practice:gap-3 @xl/practice:text-center",
        )}
        open={open}
      >
        <span className="grid size-18 shrink-0 place-items-center @xl/practice:size-6">
          <PlusIcon aria-hidden="true" className="text-muted-foreground size-6" />
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <span className="long-words text-sm font-medium wrap-anywhere">{children}</span>
          {note && <span className="text-muted-foreground text-xs">{note}</span>}
        </span>
      </OpensBox>
    </li>
  );
}
