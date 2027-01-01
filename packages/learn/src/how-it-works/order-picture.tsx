import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { PaperDesk, PlaceDot, Scribble, TextLine } from "./paper-desk";

export type OrderedSubject = { name: string; questions: number | null };

const SHOWN = 5;
const PERCENT = 100;

/** What an unread notice still shows: a long list, and some of it worth more than the rest. */
const UNREAD = [34, 22, 15, 11, 8];
const LINE_WIDTHS = [72, 54, 80, 46, 66, 58, 74, 40, 62];

function byWorth(subjects: readonly OrderedSubject[]): OrderedSubject[] {
  return subjects.toSorted((first, second) => (second.questions ?? 0) - (first.questions ?? 0));
}

function NoticePaper({ subjects }: { subjects: readonly OrderedSubject[] }) {
  const t = useExtracted();

  return (
    <div className="leading-[1.75em]">
      <p className="text-[1.05em] font-bold">
        {t({
          description:
            "The heading of a drawn exam document: what candidates call the official document that announces an exam and says what's on it (in Brazil, the “edital”).",
          message: "Official guide",
        })}
      </p>
      {subjects.length > 0
        ? subjects.map(({ name }, index) => (
            <p className="truncate" key={name}>
              {index + 1}. {name}
            </p>
          ))
        : LINE_WIDTHS.map((width) => (
            <span className="flex h-[1.75em] items-center" key={width}>
              <Scribble width={width} />
            </span>
          ))}
    </div>
  );
}

function WorthRow({ most, next, subject }: { most: number; next: boolean; subject: WorthSubject }) {
  return (
    <li
      className={cn(
        "grid grid-cols-[0.9em_minmax(0,1fr)_auto] items-center gap-x-[0.75em] rounded-[0.6em] px-[0.7em] py-[0.42em]",
        next && "bg-muted",
      )}
    >
      <PlaceDot next={next} />
      {subject.name ? (
        <span className={cn("truncate leading-[1.4em]", next ? "font-semibold" : "font-medium")}>
          {subject.name}
        </span>
      ) : (
        <TextLine className="my-[0.45em]" width={subject.width} />
      )}
      {subject.name && (
        <span className="text-muted-foreground font-mono text-[0.85em] tabular-nums">
          {subject.questions}
        </span>
      )}
      <span className="bg-foreground/8 col-span-2 col-start-2 mt-[0.28em] h-[0.3em] overflow-hidden rounded-full">
        <span
          className={cn(
            "animate-fill block h-full origin-left rounded-full",
            next ? "bg-foreground" : "bg-foreground/35",
          )}
          style={{ width: `${(subject.questions / most) * PERCENT}%` }}
        />
      </span>
    </li>
  );
}

type WorthSubject = { name: string | null; questions: number; width: number };

/** The exam's own subjects, as its notice lists them and then by what each is worth. */
export function OrderPicture({
  className,
  subjects,
  turned = true,
}: {
  className?: string;
  /** In the notice's order; empty before it's read, or when it doesn't count its questions. */
  subjects: readonly OrderedSubject[];
  turned?: boolean;
}) {
  const counted = subjects.length > 1 && subjects.every(({ questions }) => questions !== null);

  const rows: WorthSubject[] = counted
    ? byWorth(subjects)
        .slice(0, SHOWN)
        .map(({ name, questions }) => ({ name, questions: questions ?? 0, width: 0 }))
    : UNREAD.map((questions, index) => ({
        name: null,
        questions,
        width: LINE_WIDTHS[index] ?? 0,
      }));

  const most = Math.max(...rows.map(({ questions }) => questions));

  return (
    <PaperDesk
      card={
        turned && (
          <ol className="flex flex-col gap-[0.15em] p-[0.6em]">
            {rows.map((row, index) => (
              <WorthRow key={row.name ?? row.width} most={most} next={index === 0} subject={row} />
            ))}
          </ol>
        )
      }
      className={className}
      size="lg"
    >
      <NoticePaper subjects={counted ? subjects : []} />
    </PaperDesk>
  );
}
