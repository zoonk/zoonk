import { cn } from "@zoonk/ui/lib/utils";

/** A light for each click before the first note, under its name and away from the notes that come. */
export function CountIn({ beats, counted }: { beats: number; counted: number }) {
  return (
    <div
      aria-hidden="true"
      className="absolute top-full left-1/2 mt-1 flex -translate-x-1/2 gap-2.5"
      data-slot="count-in"
    >
      {Array.from({ length: beats }, (_, beat) => (
        <span
          className={cn(
            "size-4 rounded-full",
            beat < counted ? "bg-foreground" : "bg-foreground/15",
          )}
          key={beat}
        />
      ))}
    </div>
  );
}
