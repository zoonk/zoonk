import { type ExamWorth } from "@zoonk/core/exams/exam-worth-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { PlaceDot, TextLine } from "./drawing-parts";
import { Stage } from "./stage";
import { SubjectPile } from "./subject-pile";

/** A longer list ends on how many more there are, so none seems left out. */
const SHOWN = 6;
const PERCENT = 100;

/** What an unread notice still shows: a long list, and some of it worth more than the rest. */
const UNREAD = [
  { share: 34, width: 72 },
  { share: 22, width: 54 },
  { share: 15, width: 80 },
  { share: 11, width: 46 },
  { share: 8, width: 66 },
] as const;

function WorthRow({
  most,
  next,
  row: { name, questions, share, width },
}: {
  most: number;
  next: boolean;
  row: WorthRowView;
}) {
  const t = useExtracted();

  return (
    <li
      className={cn(
        "grid grid-cols-[0.9em_minmax(0,1fr)_auto] items-center gap-x-[0.75em] rounded-[0.6em] px-[0.7em] py-[0.3em]",
        next && "bg-muted",
      )}
    >
      <PlaceDot next={next} />
      {name ? (
        <span className={cn("truncate leading-[1.4em]", next ? "font-semibold" : "font-medium")}>
          {name}
        </span>
      ) : (
        <TextLine className="my-[0.45em]" width={width} />
      )}
      {questions && (
        <span className="text-muted-foreground text-[0.85em] tabular-nums">
          {t({
            description: "[assessment-count] How many questions a part or subject has on the exam.",
            message: "{count, plural, one {# question} other {# questions}}",
            values: { count: questions },
          })}
        </span>
      )}
      <span className="bg-foreground/8 col-span-2 col-start-2 mt-[0.28em] h-[0.3em] overflow-hidden rounded-full">
        <span
          className={cn(
            "animate-fill block h-full origin-left rounded-full",
            next ? "bg-foreground" : "bg-foreground/35",
          )}
          style={{ width: `${(share / most) * PERCENT}%` }}
        />
      </span>
    </li>
  );
}

type WorthRowView = { name: string | null; questions: number | null; share: number; width: number };

function toRows(worth: ExamWorth): WorthRowView[] {
  return worth.length > 0
    ? worth
        .slice(0, worth.length > SHOWN ? SHOWN - 1 : SHOWN)
        .map((subject) => ({ ...subject, width: 0 }))
    : UNREAD.map((subject) => ({ ...subject, name: null, questions: null }));
}

/** An exam's subjects by what they count, the first one where a plan starts; only lines while it isn't known. */
export function WorthList({ worth }: { worth: ExamWorth }) {
  const t = useExtracted();
  const rows = toRows(worth);
  const most = Math.max(...rows.map(({ share }) => share));
  const more = Math.max(0, worth.length - rows.length);

  return (
    <ol className="flex flex-col gap-[0.1em] p-[0.6em]">
      {rows.map((row, index) => (
        <WorthRow key={row.name ?? row.width} most={most} next={index === 0} row={row} />
      ))}
      {more > 0 && (
        <li className="text-muted-foreground ps-[2.35em] pt-[0.3em] pb-[0.2em] text-[0.9em]">
          {t({
            description:
              "Ends a short list of an exam's heaviest subjects: how many others it has.",
            message: "{count, plural, one {# more} other {# more}}",
            values: { count: more },
          })}
        </li>
      )}
    </ol>
  );
}

/** The exam's own subjects in a heap, then by what each is worth; only lines in both before that's known. */
export function OrderPicture({
  subjects,
  turned,
  worth,
}: {
  /** Their names in the notice's order; empty before it's read. */
  subjects: readonly string[];
  turned: boolean;
  worth: ExamWorth;
}) {
  return (
    <Stage becomes card={turned && <WorthList worth={worth} />}>
      <SubjectPile
        sorted={turned ? worth.map(({ name }) => name) : []}
        subjects={worth.length > 0 ? subjects : []}
      />
    </Stage>
  );
}
