import { cn } from "@zoonk/ui/lib/utils";

/**
 * A tapped tab whose page is still on its way (its link marked `data-link-pending`, or `data-held`
 * when tapped before the page hydrates) takes the mark at once.
 */
const TAB_ITEM_CLASS =
  "focus-visible:ring-ring/50 text-muted-foreground hover:bg-foreground/5 hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground has-data-link-pending:bg-muted has-data-link-pending:text-foreground data-held:bg-muted data-held:text-foreground picked:forced-fill press font-medium outline-none focus-visible:ring-[3px]";

/**
 * A link or a button of the bar. Every item shares the bar's rows (room above, icon, title, room
 * below), so the icons stay on one row when a title wraps and each item's fill keeps its content in
 * the middle.
 */
export const TAB_BAR_ITEM_CLASS = cn(
  TAB_ITEM_CLASS,
  "text-2xs row-span-4 grid min-w-0 grid-cols-1 grid-rows-subgrid content-center justify-items-center rounded-xl px-1 @max-md/tabs:px-0",
);

/** The current tab gives its mark to a tapped one while that one's page is on its way. */
export const PENDING_NAVIGATION_CLASS =
  "[&:has([data-link-pending])_[aria-current=page]]:bg-transparent! [&:has([data-link-pending])_[aria-current=page]]:text-muted-foreground! [&:has(a[data-held])_[aria-current=page]:not([data-held])]:bg-transparent! [&:has(a[data-held])_[aria-current=page]:not([data-held])]:text-muted-foreground!";

export function TabBarIcon({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("row-start-2 flex h-6 items-center justify-center", className)}
      data-slot="tab-icon"
      {...props}
    />
  );
}

export function TabBarTitle({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "row-start-3 mt-0.5 max-w-full text-center text-balance wrap-anywhere hyphens-auto [hyphenate-limit-chars:5_2_2] @max-xs/tabs:leading-none",
        className,
      )}
      data-slot="tab-title"
      {...props}
    />
  );
}

export function TabBarSlot({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      className={cn("row-span-4 grid min-w-0 grid-cols-1 grid-rows-subgrid", className)}
      {...props}
    />
  );
}

/**
 * The bar of tabs under a phone's and a tablet's page. Place it after `LearnShellMain` so toasts
 * rise above it. Its children are `TabBarSlot`s, all one width.
 */
export function TabBar({ children, className, ...props }: React.ComponentProps<"nav">) {
  return (
    <nav
      className={cn(
        "bg-background keyboard-fills:relative @container/tabs sticky bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] lg:hidden",
        PENDING_NAVIGATION_CLASS,
        className,
      )}
      data-bottom-bar=""
      data-slot="learn-bottom-navigation"
      {...props}
    >
      <ul className="mx-auto grid h-16 auto-cols-fr grid-flow-col grid-rows-[1fr_auto_auto_1fr] px-1 sm:max-w-3xl">
        {children}
      </ul>
    </nav>
  );
}
