import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { PlaceDot, TextLine } from "./drawing-parts";

const LINES = [72, 64, 52, 70] as const;

/** A few lessons of a plan, the learner on one of them; a plain line for each that has no name yet. */
export function LessonsCard({
  here = 0,
  lessons,
}: {
  /** Which one the learner is on: the ones before it are done. */
  here?: number;
  lessons: readonly string[];
}) {
  return (
    <ol className="flex flex-col gap-1 p-3">
      {LINES.map((width, index) => {
        const name = lessons[index];
        const next = index === here;

        return (
          <li
            className={cn(
              "flex items-center gap-3 rounded-lg px-3",
              next ? "bg-muted py-3" : "py-2.5",
            )}
            key={width}
          >
            <span className="grid w-3 shrink-0 place-items-center">
              {index < here ? (
                <CheckIcon className="text-success size-4" strokeWidth={3.5} />
              ) : (
                <PlaceDot next={next} />
              )}
            </span>
            {name ? (
              <span
                className={cn(
                  "line-clamp-2 leading-snug",
                  next ? "font-semibold" : "font-medium",
                  index < here && "text-muted-foreground",
                )}
              >
                {name}
              </span>
            ) : (
              <TextLine className={next ? "bg-foreground/60" : undefined} width={width} />
            )}
          </li>
        );
      })}
    </ol>
  );
}
