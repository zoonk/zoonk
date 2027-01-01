import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { BrowserTabs } from "./browser-tabs";
import { PlaceDot, TextLine } from "./drawing-parts";
import { Stage } from "./stage";

const LINES = [72, 64, 52, 70] as const;

function LessonMark({ done, next }: { done: boolean; next: boolean }) {
  return done ? (
    <CheckIcon className="text-success mx-[-0.1em] size-[0.9em] shrink-0" strokeWidth={3.5} />
  ) : (
    <PlaceDot next={next} />
  );
}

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
    <ol className="flex flex-col gap-[0.2em] p-[0.7em]">
      {LINES.map((width, index) => {
        const name = lessons[index];
        const next = index === here;

        return (
          <li
            className={cn(
              "flex items-center gap-[0.8em] rounded-[0.6em] px-[0.8em]",
              next ? "bg-muted py-[0.9em]" : "py-[0.7em]",
            )}
            key={width}
          >
            <LessonMark done={index < here} next={next} />
            {name ? (
              <span
                className={cn(
                  "line-clamp-2 leading-[1.3em]",
                  next ? "text-[1.0625em] font-semibold" : "font-medium",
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

/** Many places to begin, and the one to start with. */
export function StartPicture({
  first,
  turned,
}: {
  /** What the first lesson is called; null while it has no name. */
  first: string | null;
  turned: boolean;
}) {
  return (
    <Stage card={turned && <LessonsCard lessons={first ? [first] : []} />}>
      <BrowserTabs />
    </Stage>
  );
}
