import { type ExamWorth } from "@zoonk/core/exams/exam-worth-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { PaperDesk, PlaceDot, TextLine } from "./paper-desk";
import { LINE_WIDTHS, NoticePaper } from "./papers";

const SHOWN = 5;
const PERCENT = 100;

/** What an unread notice still shows: a long list, and some of it worth more than the rest. */
const UNREAD = [34, 22, 15, 11, 8];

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
        "grid grid-cols-[0.9em_minmax(0,1fr)_auto] items-center gap-x-[0.75em] rounded-[0.6em] px-[0.7em] py-[0.42em]",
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

/** An exam's heaviest subjects, the first one where a plan starts; only lines while it isn't known. */
export function WorthList({ worth }: { worth: ExamWorth }) {
  const rows: WorthRowView[] =
    worth.length > 0
      ? worth.slice(0, SHOWN).map((subject) => ({ ...subject, width: 0 }))
      : UNREAD.map((share, index) => ({
          name: null,
          questions: null,
          share,
          width: LINE_WIDTHS[index] ?? 0,
        }));

  const most = Math.max(...rows.map(({ share }) => share));

  return (
    <ol className="flex flex-col gap-[0.15em] p-[0.6em]">
      {rows.map((row, index) => (
        <WorthRow key={row.name ?? row.width} most={most} next={index === 0} row={row} />
      ))}
    </ol>
  );
}

/** The exam's own subjects, as its notice lists them and then by what each is worth. */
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
    <PaperDesk card={turned && <WorthList worth={worth} />} size="lg">
      <NoticePaper subjects={worth.length > 0 ? subjects : []} />
    </PaperDesk>
  );
}
