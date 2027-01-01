import { cn } from "@zoonk/ui/lib/utils";
import { MicIcon } from "lucide-react";
import { PaperDesk } from "./paper-desk";
import { TilesPaper } from "./papers";

const THEIR_VOICE = [5, 9, 14, 8, 12, 6, 10, 15, 9, 5, 8, 4] as const;
const LEARNER_VOICE = [4, 10, 16, 11, 7, 13, 17, 9, 12, 6] as const;

function Voice({ bars, className }: { bars: readonly number[]; className?: string }) {
  return (
    <span className={cn("flex h-[1.5em] items-center gap-[0.2em]", className)}>
      {bars.map((height, index) => (
        <span
          className="w-[0.2em] rounded-full bg-current"
          // oxlint-disable-next-line react/no-array-index-key -- A voice's bars are positions.
          key={index}
          style={{ height: `${height / 12}em` }}
        />
      ))}
    </span>
  );
}

/** Tapping the right word, and saying it to someone who answers. */
export function SpeakPicture({
  className,
  turned = true,
}: {
  className?: string;
  turned?: boolean;
}) {
  return (
    <PaperDesk
      card={
        turned && (
          <div className="flex flex-col gap-[0.9em] p-[1.1em]">
            <span className="bg-muted text-muted-foreground w-fit rounded-[1.1em] rounded-es-[0.3em] px-[1.1em] py-[0.85em]">
              <Voice bars={THEIR_VOICE} />
            </span>
            <span className="bg-foreground text-background w-fit self-end rounded-[1.1em] rounded-ee-[0.3em] px-[1.1em] py-[0.85em]">
              <Voice bars={LEARNER_VOICE} />
            </span>
            <span className="bg-foreground text-background mx-auto mt-[0.1em] grid size-[3.2em] place-items-center rounded-full shadow-[0_0_0_0.5em_color-mix(in_oklab,var(--foreground)_10%,transparent)]">
              <MicIcon className="size-[1.4em]" />
            </span>
          </div>
        )
      }
      className={className}
    >
      <TilesPaper />
    </PaperDesk>
  );
}
