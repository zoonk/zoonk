import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ACTIVITY_BOX_CLASS } from "../_components/activity-canvas";
import { keyedByPosition } from "../_utils/position-keys";
import { type ScreenLine, printPace } from "./code-runner-program";

const LINE_REM = 1.5;

type Mark = "right" | "waiting" | "wrong";

const MARK_CLASS = "col-start-1 flex h-6 w-4 shrink-0 items-center justify-center";

function LineMark({ mark }: { mark: Mark }) {
  if (mark === "waiting") {
    return (
      <span aria-hidden="true" className={MARK_CLASS}>
        <span className="border-muted-foreground/60 size-2.5 rounded-full border border-dashed" />
      </span>
    );
  }

  const Icon = mark === "right" ? CheckIcon : XIcon;

  return (
    <span
      aria-hidden="true"
      className={cn(MARK_CLASS, mark === "right" ? "text-success-text" : "text-destructive-text")}
    >
      <Icon className="size-4" />
    </span>
  );
}

const LINE_CLASS = "col-start-2 block min-h-6 min-w-0";
/** Holds an empty line's room. */
const BLANK = "\u200B";

/** One line: what was printed on it, and the one that should be there while it isn't. */
function ScreenRow({
  delayMs,
  line: { expected, printed },
  marks,
}: {
  delayMs: number;
  line: ScreenLine;
  marks: boolean;
}) {
  const t = useExtracted();
  const isRight = printed === expected;
  const isMissing = expected !== undefined && (printed === undefined || (marks && !isRight));

  return (
    <span className="contents">
      {marks && printed !== undefined && <LineMark mark={isRight ? "right" : "wrong"} />}
      {printed !== undefined && (
        <span
          className={cn(
            LINE_CLASS,
            "motion-safe:animate-in motion-safe:fade-in fill-mode-both duration-quick",
          )}
          style={{ animationDelay: `${String(delayMs)}ms` }}
        >
          {printed || BLANK}
        </span>
      )}
      {isMissing && (
        <>
          <LineMark mark="waiting" />
          <span className={cn(LINE_CLASS, "text-muted-foreground")}>
            <span className="sr-only">{t("Expected")} </span>
            {expected || BLANK}
          </span>
        </>
      )}
    </span>
  );
}

/**
 * What a program shows, in one place: the lines it has to print wait there, and a run's own lines
 * land on them, one after another. A line that came out different keeps the one it should be under
 * it. With nothing to match (`isGoal` false), it only shows what was printed.
 */
export function ProgramScreen({
  isGoal,
  isJudged,
  lines,
  room,
  status,
}: {
  isGoal: boolean;
  /** Every line has landed, so each gets its mark. */
  isJudged: boolean;
  lines: readonly ScreenLine[];
  /** The rows it holds before anything is printed, so what's printed moves nothing. */
  room: number;
  /** What the run is doing, while it takes long enough to notice. */
  status: string | null;
}) {
  const t = useExtracted();
  const hasRun = lines.some((line) => line.printed !== undefined);
  const pace = printPace(lines.length);

  return (
    <div
      className={cn(ACTIVITY_BOX_CLASS, "bg-foreground/6 flex flex-col gap-1 px-3 py-2.5")}
      data-slot="program-screen"
    >
      {isGoal && (
        <p className="text-muted-foreground text-xs font-medium">
          {hasRun
            ? t({
                description: "Over the lines a learner's program just printed.",
                message: "It printed",
              })
            : t({
                description: "Over the lines a learner's program has to print, before they run it.",
                message: "It should print",
              })}
        </p>
      )}

      <div aria-live="polite" className="grid grid-cols-1 *:col-start-1 *:row-start-1">
        <pre
          className={cn(
            "font-code grid min-w-0 content-start gap-x-2 text-sm leading-6 tracking-normal wrap-anywhere whitespace-pre-wrap tab-4",
            isGoal ? "grid-cols-[auto_minmax(0,1fr)]" : "grid-cols-[0_minmax(0,1fr)] gap-x-0",
            status && "invisible",
          )}
          dir="ltr"
          style={{ minHeight: `${String(room * LINE_REM)}rem` }}
          translate="no"
        >
          {keyedByPosition(
            lines,
            ({ expected = "", printed = "" }) => `${printed}|${expected}`,
          ).map(({ item, key }, index) => (
            <ScreenRow delayMs={index * pace} key={key} line={item} marks={isGoal && isJudged} />
          ))}
        </pre>

        {status && <p className="text-muted-foreground text-sm leading-6">{status}</p>}
      </div>
    </div>
  );
}
