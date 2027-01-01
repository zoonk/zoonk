import { cn } from "@zoonk/ui/lib/utils";
import { Scribble } from "./paper-desk";

/*
 * What lies on the desk of somebody who studies on their own, in ink: a timetable made by hand, a page
 * where everything got highlighted, a long answer from a chat.
 */

const HOURS = [
  [70, 0, 54, 0, 62],
  [0, 58, 0, 72, 0],
  [64, 0, 76, 0, 50],
  [0, 66, 0, 56, 0],
  [52, 0, 60, 0, 70],
] as const;

export function TimetablePaper() {
  return (
    <div className="grid w-full grid-cols-5 border-s-[0.12em] border-t-[0.12em] border-current">
      {HOURS.flatMap((row, hour) =>
        row.map((width, day) => (
          <span
            className="flex h-[2.3em] items-center border-e-[0.12em] border-b-[0.12em] border-current px-[0.35em]"
            key={`${String(hour)}-${String(day)}`}
          >
            {width > 0 && <Scribble width={width} />}
          </span>
        )),
      )}
    </div>
  );
}

const PAGE = [
  { marked: true, width: 92 },
  { marked: true, width: 86 },
  { marked: false, width: 96 },
  { marked: true, width: 78 },
  { marked: true, width: 90 },
  { marked: false, width: 84 },
  { marked: true, width: 94 },
  { marked: true, width: 60 },
] as const;

export function HighlightsPaper() {
  return (
    <div className="flex flex-col gap-[0.5em]">
      {PAGE.map(({ marked, width }) => (
        <span
          className={cn(
            "flex h-[1.25em] items-center px-[0.2em]",
            marked && "bg-(--school-marker)",
          )}
          key={width}
          style={{ width: `${width}%` }}
        >
          <Scribble width={100} />
        </span>
      ))}
    </div>
  );
}

const ANSWER = [94, 88, 97, 72, 91, 84, 46] as const;

export function ChatPaper() {
  return (
    <div className="flex flex-col gap-[0.9em]">
      <span className="flex h-[2.3em] w-[56%] items-center self-end rounded-[1em] rounded-ee-[0.25em] border-[0.13em] border-current bg-(--school-sheet) px-[0.9em]">
        <Scribble width={100} />
      </span>
      <span className="flex flex-col gap-[0.7em]">
        {ANSWER.map((width) => (
          <Scribble key={width} width={width} />
        ))}
      </span>
    </div>
  );
}
