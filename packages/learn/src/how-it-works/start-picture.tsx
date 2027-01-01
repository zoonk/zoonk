import { cn } from "@zoonk/ui/lib/utils";
import { PaperDesk, PlaceDot, TextLine } from "./paper-desk";
import { TabPaper } from "./papers";

const AHEAD = [64, 52, 70] as const;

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
