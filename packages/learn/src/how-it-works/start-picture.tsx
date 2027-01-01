import { cn } from "@zoonk/ui/lib/utils";
import { PaperDesk, PlaceDot, Scribble, TextLine } from "./paper-desk";

/** Left and top in `em`, then the tilt: open tabs piled as they come. */
const TABS = [
  { left: 0, tilt: -5, top: 0.2 },
  { left: 5.4, tilt: 4, top: 1.1 },
  { left: 1.3, tilt: 2, top: 3.4 },
  { left: 6.6, tilt: -3, top: 5 },
  { left: 0.4, tilt: -2, top: 7.2 },
  { left: 5.2, tilt: 5, top: 8.9 },
] as const;

const AHEAD = [64, 52, 70] as const;

function TabPaper() {
  return (
    <div className="relative">
      {TABS.map(({ left, tilt, top }) => (
        <div
          className="bg-(--school-sheet) absolute w-[10.5em] rounded-[0.5em] border-[0.12em] border-current"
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

/** Many places to begin, and the one to start with. */
export function StartPicture({
  className,
  first,
  turned = true,
}: {
  className?: string;
  /** What the first lesson is called; a plain line while it has no name. */
  first: string | null;
  turned?: boolean;
}) {
  return (
    <PaperDesk
      card={
        turned && (
          <ol className="flex flex-col gap-[0.2em] p-[0.7em]">
            <li className="bg-muted flex items-center gap-[0.8em] rounded-[0.6em] px-[0.8em] py-[0.9em]">
              <PlaceDot next />
              {first ? (
                <span className="line-clamp-2 text-[1.0625em] leading-[1.3em] font-semibold">
                  {first}
                </span>
              ) : (
                <TextLine className="bg-foreground/60" width={72} />
              )}
            </li>
            {AHEAD.map((width) => (
              <li
                className={cn("flex items-center gap-[0.8em] px-[0.8em] py-[0.8em]")}
                key={width}
              >
                <PlaceDot />
                <TextLine width={width} />
              </li>
            ))}
          </ol>
        )
      }
      className={className}
    >
      <TabPaper />
    </PaperDesk>
  );
}
