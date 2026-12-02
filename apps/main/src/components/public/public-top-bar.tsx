import { Link } from "@/i18n/navigation";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode } from "react";
import { PUBLIC_CONTAINER_CLASS } from "./landing-styles";
import { PublicTopBarSurface } from "./public-top-bar-surface";

const BRAND_NAME = "Zoonk";

/** Named by the brand it shows, so screen readers and voice control call it what the page calls it. */
export function PublicHomeLink() {
  return (
    <Link
      aria-label={BRAND_NAME}
      className="focus-visible:ring-ring/50 -m-2.5 flex items-center rounded-xl p-2.5 outline-none focus-visible:ring-[3px]"
      href="/"
    >
      <ZoonkLogo className="size-6" />
    </Link>
  );
}

/** Pages that never show the account menu use it directly, so its code never ships to them. */
export function PublicTopBar({
  actions,
  nav,
  start,
}: {
  actions: ReactNode;
  nav?: ReactNode;
  start?: ReactNode;
}) {
  return (
    <PublicTopBarSurface>
      {/* From tablet width the links sit in the middle, so a learner's name or menu swapping in at either end moves nothing. */}
      <div
        className={cn(
          PUBLIC_CONTAINER_CLASS,
          "flex h-14 items-center gap-3 sm:grid sm:h-[72px] sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-4",
        )}
      >
        <div className="flex min-w-0 items-center">{start ?? <PublicHomeLink />}</div>
        {/* On a phone the words sit beside "Log in" at the thumb's side; from `sm` they're the grid's middle. */}
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:contents">
          {nav && <nav className="max-sm:signed-in:hidden flex shrink-0 items-center">{nav}</nav>}
          <div className="flex shrink-0 items-center gap-2 sm:col-start-3 sm:justify-self-end">
            {actions}
          </div>
        </div>
      </div>
    </PublicTopBarSurface>
  );
}
