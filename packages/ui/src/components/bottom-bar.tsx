import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";

/** Under `lg` the buttons fill the content's measure; from `lg` the main action ends at the bar's end, with only the buddy after it. */
const ROW_CLASS =
  "w-full max-w-[calc(var(--page-measure,100%)+2*var(--page-gutter))] px-(--page-gutter) lg:max-w-none";

/**
 * The frame's gutter, 16px on a phone and 20px from `sm` (`--spacing-frame`): its side padding, and the bottom bar's
 * room over and under its buttons (`BOTTOM_BAR_ROOM_CLASS`). The two are one number on purpose: a
 * button alone in the bar's corner reads right only with the same inset from both edges. Every
 * frame that draws app pages takes it from here: the app's shell, a full page drawn without it,
 * the internal tools' pages.
 */
export const FRAME_GUTTER_CLASS =
  "[--page-gutter:--spacing(4)] sm:[--page-gutter:var(--spacing-frame)]";

/**
 * The bar's room over and under its buttons: the frame's gutter, 16px where the frame names none,
 * and the home indicator's inset where nothing is docked under it. A foot drawn level with the bar
 * (a task's side panel) takes the same room under the same gutter. Its controls stay 44px with a
 * mouse too (`keep-touch-size`): the screen's main action, and what sits level with it.
 */
export const BOTTOM_BAR_ROOM_CLASS =
  "keep-touch-size pt-[max(1rem,var(--page-gutter))] pb-[max(1rem,var(--page-gutter),var(--page-safe-bottom))]";

export type BottomBarTone = "almost" | "neutral" | "right" | "wrong";

/** A verdict's tint over the page, so what scrolls under the bar never shows through it. */
const TONE_CLASS: Readonly<Record<BottomBarTone, string>> = {
  almost: "border-warning border-t-3 bg-[color-mix(in_srgb,var(--warning)_18%,var(--background))]",
  neutral: "border-muted-foreground/60 bg-muted border-t-3",
  right: "border-success border-t-3 bg-[color-mix(in_srgb,var(--success)_15%,var(--background))]",
  wrong:
    "border-destructive border-t-3 bg-[color-mix(in_srgb,var(--destructive)_12%,var(--background))]",
};

/**
 * The band's column: a task's own (`max-w-column` with its 16px sides), so what the band says starts
 * on the question's edge at every width. Beside the buttons its end gives way where the bar's corner
 * (`--bottom-bar-corner`) would reach into it.
 */
const BAND_CLASS =
  "pointer-events-auto mx-auto w-full max-w-column px-4 pt-4 @[70rem]/bottom-bar:py-frame @[70rem]/bottom-bar:pe-[max(1rem,calc(var(--bottom-bar-corner)-(100cqw-var(--container-column))/2))]";

/**
 * The bar's rise: the band's room opens from nothing in the time of a press's answer, so the screen
 * above gets shorter instead of jumping. With reduced motion it's there at once.
 */
const BAND_RISE_CLASS =
  "transition-[grid-template-rows] duration-base ease-out motion-reduce:transition-none starting:grid-rows-[0fr]";

/**
 * The one home of a screen's main action, on a phone and a computer: pinned to the bottom of its
 * frame while the screen scrolls under it. Its buttons never move: what the last action couldn't do
 * goes in `note`, which is drawn over the screen above the bar instead of pushing the bar taller,
 * and read to screen readers as it appears: pass its words (an error that must interrupt keeps
 * `role="alert"`).
 *
 * It reaches the frame's edges by the frame's own padding (`--page-gutter`, `--page-bottom`) and
 * rests on what the frame docks under it (`--page-dock`), so it's the same piece in the app's
 * shell and in a full-screen task. The frame's gutter is the room at its sides and over and under
 * its buttons alike (`BOTTOM_BAR_ROOM_CLASS`), so the main action's corner is even. On a phone and a tablet its
 * buttons fill the content's measure; on a computer the main action sits at the bar's end (only the
 * buddy's button follows it), one gutter in from its edge, wherever the content's column ends, and the note ends on that edge too.
 * `className` is for the frame's wrapper, to give the row the frame's gutter; a screen passes none.
 *
 * After a check the bar is the verdict: `band` grows it upward, in the layout, in `tone`'s tint, so
 * the screen above gets shorter and the buttons stay where they were. `arrives` plays that rise,
 * for the verdict a press just earned; a verdict shown again is still. The band is drawn over the
 * buttons and comes after them in the page, so Tab goes from the main action to what the band
 * offers. Where the bar is wide enough to hold the task's column between its corners, the band
 * sits in that column and the buttons stay in the corners beside it: the main action alone, or with
 * what follows it while a task's aside doesn't hold that.
 */
function BottomBar({
  arrives = false,
  band,
  children,
  className,
  note,
  tone,
  ...props
}: React.ComponentProps<"div"> & {
  arrives?: boolean;
  band?: React.ReactNode;
  note?: React.ReactNode;
  tone?: BottomBarTone;
}) {
  return (
    <div
      className={cn(
        "bg-background border-border without-aside:has-[[data-enter]~*]:[--bottom-bar-corner:19.5rem] @container/bottom-bar sticky bottom-(--page-dock) z-20 -mx-(--page-gutter) -mb-(--page-bottom) grid grid-cols-1 border-t transition-colors outline-none [--bottom-bar-corner:13rem] has-[>[data-slot=bottom-bar-row]:empty]:hidden",
        tone && TONE_CLASS[tone],
      )}
      data-slot="bottom-bar"
      data-tone={tone}
      {...props}
    >
      {/* Mounted while empty: a screen reader reads a line added to a live region it already knows. */}
      <div
        aria-live="polite"
        className="absolute inset-x-0 bottom-full"
        data-slot="bottom-bar-note"
      >
        {note && (
          <div className="bg-background border-border border-t">
            {/* The bar's own room over its buttons, so the note sits as far from its line as the buttons sit from the note. */}
            <div
              className={cn(
                ROW_CLASS,
                "pt-[max(1rem,var(--page-gutter))] text-sm lg:text-end",
                className,
              )}
            >
              {note}
            </div>
          </div>
        )}
      </div>

      <div
        className={cn(
          ROW_CLASS,
          "col-start-1 row-start-2 flex flex-col gap-2 self-end lg:items-end @[70rem]/bottom-bar:row-start-1",
          BOTTOM_BAR_ROOM_CLASS,
          className,
        )}
        data-slot="bottom-bar-row"
      >
        {children}
      </div>

      {/* Mounted while empty, as the note is, so a verdict is read once, whole, as it arrives. */}
      <div
        className={cn(
          "pointer-events-none z-10 col-start-1 row-start-1 grid grid-rows-[1fr] empty:hidden",
          arrives && BAND_RISE_CLASS,
        )}
        data-slot="bottom-bar-band"
        role="status"
      >
        {band && (
          <div className="min-h-0 overflow-y-clip">
            <div className={BAND_CLASS}>{band}</div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * A row of the bar's buttons, 8px apart, the main action last: on a phone each fills the line it has
 * alone and the main action (the one Enter presses) takes what a line it shares has left
 * (`bar-actions`); on a computer they keep their own width at the row's end.
 *
 * `ask` is the buddy's button, which every bar seats after the main action, at the row's end, even
 * when it's the only thing in the bar.
 */
function BottomBarActions({
  ask,
  children,
  className,
  ...props
}: React.ComponentProps<"div"> & { ask?: React.ReactNode }) {
  return (
    <div
      className={cn(
        "bar-actions flex w-full flex-wrap items-center gap-2 lg:justify-end",
        "has-[>[data-slot=bottom-bar-ask]:only-child]:justify-end [&>[data-slot=bottom-bar-ask]:only-child>*]:grow-0",
        className,
      )}
      data-slot="bottom-bar-actions"
      {...props}
    >
      {children}
      {ask && (
        <div className="contents" data-slot="bottom-bar-ask">
          {ask}
        </div>
      )}
    </div>
  );
}

/** A loading page's bar, holding the room of the one main action its page pins there. */
function BottomBarSkeleton() {
  return (
    <BottomBar>
      <BottomBarActions>
        <Skeleton className="h-11 w-full rounded-lg lg:w-40" />
      </BottomBarActions>
    </BottomBar>
  );
}

export { BottomBar, BottomBarActions, BottomBarSkeleton };
