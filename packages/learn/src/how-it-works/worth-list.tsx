import { type ExamWorth } from "@zoonk/core/exams/exam-worth-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { PlaceDot, TextLine } from "./drawing-parts";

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
    <li className={cn("flex items-center gap-3 rounded-lg px-3 py-1.5", next && "bg-muted")}>
      <PlaceDot next={next} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline gap-3">
          {name ? (
            <span
              className={cn(
                "min-w-0 flex-1 truncate leading-snug",
                next ? "font-semibold" : "font-medium",
              )}
            >
              {name}
            </span>
          ) : (
            <TextLine className="my-2" width={width} />
          )}
          {questions && (
            <span className="text-muted-foreground text-[0.85em] tabular-nums">
              {t({
                description:
                  "[assessment-count] How many questions a part or subject has on the exam.",
                message: "{count, plural, one {# question} other {# questions}}",
                values: { count: questions },
              })}
            </span>
          )}
        </span>
        <span className="bg-foreground/15 h-1 overflow-hidden rounded-full">
          <span
            className={cn(
              "animate-fill block h-full origin-left rounded-full",
              next ? "bg-foreground" : "bg-foreground/60",
            )}
            style={{ width: `${(share / most) * PERCENT}%` }}
          />
        </span>
      </span>
    </li>
  );
}

type WorthRowView = { name: string | null; questions: number | null; share: number; width: number };

/** The subjects with a row of their own. */
export function listShownWorth(worth: ExamWorth): ExamWorth {
  return worth.slice(0, worth.length > SHOWN ? SHOWN - 1 : SHOWN);
}

function toRows(worth: ExamWorth): WorthRowView[] {
  return worth.length > 0
    ? listShownWorth(worth).map((subject) => ({ ...subject, width: 0 }))
    : UNREAD.map((subject) => ({ ...subject, name: null, questions: null }));
}

/** An exam's subjects by what they count, the first one where a plan starts; only lines while it isn't known. */
export function WorthList({ worth }: { worth: ExamWorth }) {
  const t = useExtracted();
  const rows = toRows(worth);
  const most = Math.max(...rows.map(({ share }) => share));
  const more = Math.max(0, worth.length - rows.length);

  return (
    <ol className="flex flex-col gap-0.5 p-2.5">
      {rows.map((row, index) => (
        <WorthRow key={row.name ?? row.width} most={most} next={index === 0} row={row} />
      ))}
      {more > 0 && (
        <li
          className="text-muted-foreground py-1 text-[0.85em]"
          style={{ paddingInlineStart: "2.35em" }}
        >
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
