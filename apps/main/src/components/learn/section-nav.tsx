"use client";

import { type AppRoute, Link, usePathname } from "@/i18n/navigation";
import { PageTabs } from "@zoonk/learn/_components/page-tabs";
import { TAB_CLASS } from "@zoonk/ui/components/tab-class";

export type SectionNavItem<Href extends string> = {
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
    <PageTabs
      className="sm:*:data-[slot=horizontal-scroll]:[--scroll-inset:--spacing(2.5)]"
      label={label}
      data-slot="section-nav"
    >
      {items.map((item) => (
        <li key={item.url}>
          <Link
            aria-current={
              current === item.url || current.startsWith(`${item.url}/`) ? "page" : undefined
            }
            className={TAB_CLASS}
            href={item.url}
          >
            {item.label}
            {item.trail}
          </Link>
        </li>
      ))}
    </PageTabs>
  );
}

export function SectionNavSkeleton() {
  return <div aria-hidden="true" className="h-7.5" />;
}
