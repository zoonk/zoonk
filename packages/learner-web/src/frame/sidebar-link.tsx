"use client";

import { SIDEBAR_ITEM_CLASS } from "@zoonk/ui/components/sidebar";
import { SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { type CompanyPage, type SitePlace } from "../components/learn/learner-site";
import { Link, usePathname } from "../i18n/navigation";
import { getMenu } from "../lib/menu";
import { PathPart } from "./path-part";

export type StudyMenu = "exam" | "lessons" | "mistakes" | "mock" | "speaking";

function isUnder(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export type SidebarLinkProps = {
  href: string;
  icon?: React.ReactNode;
  label: string;
  menu: CompanyPage | SitePlace | StudyMenu;
};

function SidebarLinkView({
  current,
  href,
  icon,
  label,
  menu,
}: SidebarLinkProps & { current: boolean }) {
  const { icon: Icon } = getMenu(menu);

  return (
    <SidebarTooltip label={label}>
      <Link
        aria-current={current ? "page" : undefined}
        className={SIDEBAR_ITEM_CLASS}
        data-slot="sidebar-item"
        href={href}
      >
        {icon ?? <Icon aria-hidden="true" />}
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
    <PathPart fallback={<SidebarLinkView {...props} current={false} />}>
      <CurrentSidebarLink {...props} />
    </PathPart>
  );
}
