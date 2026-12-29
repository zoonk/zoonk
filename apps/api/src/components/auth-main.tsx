import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { cn } from "@zoonk/ui/lib/utils";

/** The page every screen this app shows a person sits in. */
export function AuthMain({ children }: { children: React.ReactNode }) {
  return (
    <main
      className={cn(
        "relative flex min-h-dvh w-full flex-col items-center px-(--page-gutter) pt-28 pb-0 [--page-dock:0px]",
        FRAME_GUTTER_CLASS,
      )}
    >
      {children}
    </main>
  );
}
