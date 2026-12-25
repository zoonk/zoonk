"use client";

import { TAB_CLASS, TAB_LIST_CLASS } from "@zoonk/ui/components/tab-class";
import { cn } from "@zoonk/ui/lib/utils";
import { type AppRoute, Link, usePathname } from "../../i18n/navigation";

export type SectionNavItem<Href extends string> = {
  /** Hides the item where the page shows the way itself. */
  className?: string;
  label: string;
  trail?: React.ReactNode;
  url: AppRoute<Href>;
};

export function SectionNav<Href extends string>({
  hubCurrent,
  items,
  label,
}: {
  hubCurrent?: { hub: string; url: string };
  items: SectionNavItem<Href>[];
  label: string;
}) {
  const pathname = usePathname();
  const current = hubCurrent && pathname === hubCurrent.hub ? hubCurrent.url : pathname;

  return (
    <nav aria-label={label} data-slot="section-nav">
      <ul className={cn(TAB_LIST_CLASS, "-mx-2.5 flex-wrap")} data-tabs>
        {items.map((item) => (
          <li className={item.className} key={item.url}>
            <Link
              aria-current={
                current === item.url || current.startsWith(`${item.url}/`) ? "page" : undefined
              }
              className={cn(TAB_CLASS, "h-auto min-h-7.5 wrap-anywhere whitespace-normal")}
              href={item.url}
            >
              {item.label}
              {item.trail}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function SectionNavSkeleton() {
  return <div aria-hidden="true" className="h-7.5" />;
}
