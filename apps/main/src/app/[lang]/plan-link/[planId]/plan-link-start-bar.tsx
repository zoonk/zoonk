import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";

/**
 * Two actions under a shared plan, with `data-stacked`: a bar on a phone, the quiet one over the
 * main one; in the page from `sm`, side by side, the main one last.
 */
export const PLAN_LINK_ACTIONS_CLASS =
  "flex w-full flex-col gap-2 sm:mt-4 sm:max-w-sm sm:flex-row sm:*:mt-0! sm:*:flex-1";

export function PlanLinkStartBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="contents max-sm:[--page-gutter:--spacing(4)] max-sm:[--page-safe-bottom:env(safe-area-inset-bottom)] max-sm:**:data-[slot=bottom-bar]:fixed max-sm:**:data-[slot=bottom-bar]:inset-x-0 max-sm:**:data-[slot=bottom-bar]:bottom-0 max-sm:**:data-[slot=bottom-bar]:m-0 sm:**:data-[slot=bottom-bar]:contents">
      <BottomBar className="sm:contents">
        <BottomBarActions className="sm:contents">{children}</BottomBarActions>
      </BottomBar>
    </div>
  );
}
