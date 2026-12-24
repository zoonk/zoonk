import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/bottom-bar";
import { cn } from "@zoonk/ui/lib/utils";

/** A page made to be printed: the same on a screen and on paper. */
export function Paper({ bar, children }: { bar: React.ReactNode; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "bg-background text-foreground flex min-h-dvh flex-col px-(--page-gutter) print:min-h-0 print:px-0",
        FRAME_GUTTER_CLASS,
      )}
    >
      <main className="mx-auto w-full max-w-5xl flex-1 py-10 print:max-w-none print:py-0">
        {children}
      </main>
      {bar}
    </div>
  );
}
