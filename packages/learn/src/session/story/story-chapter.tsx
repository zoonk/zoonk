import { cn } from "@zoonk/ui/lib/utils";
import { FlagIcon } from "lucide-react";

/** A finished chapter as a story screen's object: a line that leads to a flag. */
export function StageChapter({ arrives = false }: { arrives?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="mb-8 flex w-full max-w-80 items-center"
      data-slot="stage-chapter"
    >
      <span className="bg-success h-0.5 flex-1" />
      <span
        className={cn(
          "text-success-text flex size-10 max-w-[15%] shrink-0 items-center justify-center",
          arrives && "animate-settle",
        )}
        data-slot="stage-chapter-flag"
      >
        <FlagIcon className="size-8 max-w-full" />
      </span>
      <span className="h-0.5 flex-1" />
    </div>
  );
}
