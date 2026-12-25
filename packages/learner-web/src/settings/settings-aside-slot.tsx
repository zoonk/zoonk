"use client";

import { Skeleton } from "@zoonk/ui/components/skeleton";
import { usePathname } from "../i18n/navigation";
import { getMenu } from "../lib/menu";

/**
 * What the section's aside holds, page by page: what one page adds, which is the same for
 * everyone, and under it the account where it matters, so an account that arrives late or turns
 * out to be nobody's moves nothing.
 */
export function SettingsAsideSlot({
  children,
  helpAside,
}: {
  /** The account. */
  children: React.ReactNode;
  helpAside?: React.ReactNode;
}) {
  const pathname = usePathname();
  const onHelp = pathname === getMenu("support").url;

  const showsAccount =
    onHelp || pathname === getMenu("settings").url || pathname === getMenu("profile").url;

  return (
    <div className="contents">
      {onHelp && helpAside}
      {showsAccount && children}
    </div>
  );
}

/**
 * Holds the account's place while it loads, as tall as the account is, only on the page that
 * only an account holder is led to. Anywhere else a guest has none, so nothing is drawn until
 * the account says whose page it is.
 */
export function SettingsAsideSkeleton({ on }: { on: string }) {
  const pathname = usePathname();

  if (pathname !== on) {
    return null;
  }

  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      <Skeleton className="my-0.5 h-5 w-24" />
      <Skeleton className="my-0.5 h-4 w-48" />
    </div>
  );
}
