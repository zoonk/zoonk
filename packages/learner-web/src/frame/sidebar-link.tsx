"use client";

import { isUnder } from "@zoonk/learn/shell/places";
import { SIDEBAR_ITEM_CLASS } from "@zoonk/ui/components/sidebar";
import { SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { Suspense } from "react";
import { Link, usePathname } from "../i18n/navigation";

type SidebarLinkProps = { href: string; icon: React.ReactNode; label: string };

function SidebarLinkView({ current, href, icon, label }: SidebarLinkProps & { current: boolean }) {
  return (
    <SidebarTooltip label={label}>
      <Link
        aria-current={current ? "page" : undefined}
        className={SIDEBAR_ITEM_CLASS}
        data-slot="sidebar-item"
        href={href}
      >
        {icon}
        <span className="min-w-0 flex-1 truncate">{label}</span>
      </Link>
    </SidebarTooltip>
  );
}

function CurrentSidebarLink(props: SidebarLinkProps) {
  const pathname = usePathname();
  const current = isUnder(pathname, props.href);

  return <SidebarLinkView {...props} current={current} />;
}

/** A page whose path is only known once it's open shows the link unmarked until then. */
export function SidebarLink(props: SidebarLinkProps) {
  return (
    <Suspense fallback={<SidebarLinkView {...props} current={false} />}>
      <CurrentSidebarLink {...props} />
    </Suspense>
  );
}
