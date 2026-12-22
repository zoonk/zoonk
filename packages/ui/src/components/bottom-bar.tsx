import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { BottomBarBandHost, BottomBarFrame, type BottomBarTone } from "./bottom-bar-band";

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
  "keep-touch-size pt-[max(16px,var(--page-gutter))] pb-[max(16px,var(--page-gutter),var(--page-safe-bottom))]";

export type { BottomBarTone } from "./bottom-bar-band";

/**
 * The one home of a screen's main action, on a phone and a computer: pinned to the bottom of its
 * frame while the screen scrolls under it. Its hairline is drawn only while the screen goes on under
 * it: a screen that ends above the bar leaves it on the page's own white. Its buttons never move: what the last action couldn't do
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
 * what follows it while a task's aside doesn't hold that. As the bar grows, the screen above scrolls
 * by as much, so the answer the learner just gave stays in sight. A screen that checks its answer
 * away from the bar places the band instead (`BottomBarBand`).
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
    <BottomBarFrame
      className="bg-background not-data-tone:scroll-hairline-bar without-aside:has-[[data-enter]~*]:[--bottom-bar-corner:19.5rem] @container/bottom-bar sticky bottom-(--page-dock) z-20 -mx-(--page-gutter) mt-(--page-cover-over) -mb-(--page-bottom) grid grid-cols-1 border-t transition-colors outline-none [--bottom-bar-corner:13rem] has-[>[data-slot=bottom-bar-row]:empty]:hidden"
      tone={tone}
      {...props}
    >
      {/* Mounted while empty: a screen reader reads a line added to a live region it already knows. */}
      {/* Over a verdict it sits above the verdict's 3px line, which it would otherwise cover. */}
      <div
        aria-live="polite"
        className="absolute inset-x-0 bottom-full in-data-tone:bottom-[calc(100%+3px)]"
        data-slot="bottom-bar-note"
      >
        {note && (
          <div className="bg-background scroll-hairline-bar border-t">
            {/* The bar's own room over its buttons, so the note sits as far from its line as the buttons sit from the note; over a verdict's band, the same room under it. */}
            <div
              className={cn(
                ROW_CLASS,
                "pt-[max(1rem,var(--page-gutter))] text-sm in-data-tone:pb-[max(1rem,var(--page-gutter))] lg:text-end lg:**:data-[slot=subscribe-gate]:items-end",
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
          "col-start-1 row-start-2 flex flex-col gap-2 self-end lg:items-end @max-[12rem]/bottom-bar:pt-[16px] @max-[12rem]/bottom-bar:pb-[max(16px,var(--page-safe-bottom))] @[70rem]/bottom-bar:not-has-data-[slot=question-second-action]:row-start-1",
          BOTTOM_BAR_ROOM_CLASS,
          className,
        )}
        data-slot="bottom-bar-row"
      >
        {children}
      </div>

      <BottomBarBandHost arrives={arrives} band={band} />
    </BottomBarFrame>
  );
}

/**
 * On phones with an icon control, `secondary` actions take full-width lines above the main row.
 * Back is rendered in each position so the visible controls follow the same order in the DOM.
 *
 * `ask` is the buddy's button, which every bar seats after the main action, at the row's end, even
 * when it's the only thing in the bar.
 */
function BottomBarActions({
  ask,
  back,
  children,
  className,
  secondary,
  stackSecondary,
  ...props
}: React.ComponentProps<"div"> & {
  ask?: React.ReactNode;
  back?: React.ReactNode;
  secondary?: React.ReactNode;
  /** Stack the secondary actions on a phone even when the main row has no icon. */
  stackSecondary?: boolean;
}) {
  return (
    <div
      className={cn(
        "bar-actions flex w-full flex-wrap items-center gap-2 lg:justify-end @max-[12rem]/bottom-bar:gap-[4px]",
        "has-[>[data-slot=bottom-bar-ask]:only-child]:justify-end [&>[data-slot=bottom-bar-ask]:only-child>*]:grow-0",
        className,
      )}
      data-slot="bottom-bar-actions"
      data-stack-secondary={stackSecondary || undefined}
      {...props}
    >
      {back && (
        <div className="contents max-lg:hidden" data-slot="bottom-bar-back">
          {back}
        </div>
      )}
      {secondary && (
        <div className="contents" data-slot="bottom-bar-secondary">
          {secondary}
        </div>
      )}
      {back && (
        <div className="contents lg:hidden" data-slot="bottom-bar-back">
          {back}
        </div>
      )}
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
