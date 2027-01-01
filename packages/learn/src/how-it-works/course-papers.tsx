import { useFormatter } from "next-intl";
import { Scribble } from "./paper-desk";

/*
 * The usual ways of learning on your own, in ink: pages left open, videos watched, courses begun. The
 * ways of studying for an exam or a language are in `papers.tsx`.
 */

/** Left and top in `em`, then the tilt: open tabs piled as they come. */
const TABS = [
  { left: 0, tilt: -5, top: 0.2 },
  { left: 5.4, tilt: 4, top: 1.1 },
  { left: 1.3, tilt: 2, top: 3.4 },
  { left: 6.6, tilt: -3, top: 5 },
  { left: 0.4, tilt: -2, top: 7.2 },
  { left: 5.2, tilt: 5, top: 8.9 },
] as const;

export function TabPaper() {
  return (
    <div className="relative">
      {TABS.map(({ left, tilt, top }) => (
        <div
          className="absolute w-[10.5em] rounded-[0.5em] border-[0.12em] border-current bg-(--school-sheet)"
          key={`${left}-${top}`}
          style={{ left: `${left}em`, rotate: `${tilt}deg`, top: `${top}em` }}
        >
          <div className="flex items-center gap-[0.35em] border-b-[0.12em] border-current px-[0.6em] py-[0.4em]">
            <span className="size-[0.55em] rounded-full border-[0.12em] border-current" />
            <Scribble width={56} />
          </div>
          <div className="flex flex-col gap-[0.5em] p-[0.65em]">
            <Scribble width={88} />
            <Scribble width={62} />
          </div>
        </div>
      ))}
    </div>
  );
}

const VIDEO_LENGTH = "52:10";

export function VideoPaper() {
  return (
    <div className="w-[14.5em] max-w-full rounded-[0.7em] border-[0.14em] border-current bg-(--school-sheet)">
      <div className="grid h-[7.6em] place-items-center">
        <svg className="size-[3em]" viewBox="0 0 24 24">
          <circle cx="12" cy="12" fill="none" r="10.6" stroke="currentColor" strokeWidth="1.1" />
          <path d="M9.8 7.9v8.2l6.5-4.1z" fill="currentColor" />
        </svg>
      </div>
      <div className="flex items-center gap-[0.6em] px-[0.8em] pb-[0.7em]">
        <span className="relative h-[0.14em] flex-1 bg-current">
          <span className="absolute inset-s-0 top-1/2 size-[0.6em] -translate-y-1/2 rounded-full bg-(--school-pen)" />
        </span>
        <span className="font-mono text-[0.8em] leading-none">{VIDEO_LENGTH}</span>
      </div>
    </div>
  );
}

/** How far somebody got in each course they started. */
const STARTED = [
  { share: 0.34, width: 74 },
  { share: 0.12, width: 58 },
  { share: 0.07, width: 82 },
  { share: 0.03, width: 50 },
  { share: 0, width: 66 },
] as const;

/** A shelf of courses begun and left. */
export function CoursesPaper() {
  const format = useFormatter();

  return (
    <div className="flex flex-col gap-[0.85em]">
      {STARTED.map(({ share, width }) => {
        const percent = format.number(share, { style: "percent" });

        return (
          <div
            className="flex items-center gap-[0.9em] rounded-[0.6em] border-[0.12em] border-current bg-(--school-sheet) p-[0.7em]"
            key={share}
          >
            <span className="grid h-[2.6em] w-[3.9em] shrink-0 place-items-center rounded-[0.35em] border-[0.12em] border-current">
              <svg className="size-[1.2em]" viewBox="0 0 24 24">
                <path d="M7 4.5v15l12-7.5z" fill="currentColor" />
              </svg>
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-[0.6em]">
              <Scribble width={width} />
              <span className="h-[0.4em] overflow-hidden rounded-full border-[0.08em] border-current">
                <span
                  className="block h-full bg-(--school-pen)"
                  style={{ width: `${share * 100}%` }}
                />
              </span>
            </span>
            <span className="w-[2.4em] text-end text-[0.9em] font-semibold tabular-nums">
              {percent}
            </span>
          </div>
        );
      })}
    </div>
  );
}
