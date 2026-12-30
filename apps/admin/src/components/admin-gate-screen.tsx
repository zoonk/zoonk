import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { cn } from "@zoonk/ui/lib/utils";

/**
 * The screens before Admin opens (logging in, an account that can't open it): one centered block
 * that starts at one height, so the logo doesn't move from one to the next.
 */
export function AdminGateScreen({
  action,
  children,
  title,
}: {
  /** The ways on, for the bar: the quiet one, then the main one. */
  action?: React.ReactNode;
  children: React.ReactNode;
  title: string;
}) {
  return (
    <main
      className={cn(
        "flex min-h-dvh flex-col items-center gap-6 px-(--page-gutter) pt-[30dvh] text-center",
        FRAME_GUTTER_CLASS,
      )}
    >
      <ZoonkLogo className="size-10" />

      <div className="flex max-w-sm flex-1 flex-col gap-1">
        <h1 className="text-title">{title}</h1>
        <p aria-live="polite" className="text-muted-foreground text-sm text-balance">
          {children}
        </p>
      </div>

      {action && (
        <div className="contents [--page-measure:24rem] *:self-stretch">
          <BottomBar className="mx-auto">
            <BottomBarActions>{action}</BottomBarActions>
          </BottomBar>
        </div>
      )}
    </main>
  );
}
