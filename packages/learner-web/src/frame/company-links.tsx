"use client";

import { SIDEBAR_ITEM_CLASS, SidebarSection } from "@zoonk/ui/components/sidebar";
import { SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { useExtracted } from "next-intl";
import { type ComponentProps, Suspense, use } from "react";
import { type SiteCompany, useLearnerSite } from "../components/learn/learner-site";
import { Link } from "../i18n/navigation";
import { OPEN_MENU } from "../lib/open-menu";
import { SidebarLink } from "./sidebar-link";

/** A company's own pages, named alike in the sidebar, its page's menu and search. */
export function useCompanyPages() {
  const t = useExtracted();
  const { company } = useLearnerSite();
  const labels = { jobs: t("Jobs"), products: t("Products") } as const;

  return (company?.pages ?? []).map((page) => ({ ...OPEN_MENU[page], label: labels[page], page }));
}

/** In the sidebar's second place, where zoonk.com has the study pages. */
export function CompanySection({ company }: { company: SiteCompany }) {
  const pages = useCompanyPages();

  if (pages.length === 0) {
    return null;
  }

  return (
    <SidebarSection aria-label={company.name} label={company.name}>
      {pages.map(({ icon: Icon, label, page, url }) => (
        <SidebarLink href={url} icon={<Icon aria-hidden="true" />} key={page} label={label} />
      ))}
    </SidebarSection>
  );
}

export function useDashboardLink() {
  const t = useExtracted();
  const { icon: Icon } = OPEN_MENU.dashboard;
  return { icon: <Icon aria-hidden="true" />, label: t("Dashboard") };
}

/** On its own domain a company has no dashboard, so the link leaves for the zoonk.app one. */
export function DashboardLink({ href, ...props }: ComponentProps<"a"> & { href: string }) {
  return href.startsWith("/") ? (
    <Link {...props} href={href} />
  ) : (
    <a {...props} href={href}>
      {props.children}
    </a>
  );
}

function TeamSidebarLink({ href: promised }: { href: Promise<string | null> }) {
  const href = use(promised);
  const { icon, label } = useDashboardLink();

  return (
    href && (
      <SidebarTooltip label={label}>
        <DashboardLink className={SIDEBAR_ITEM_CLASS} data-slot="sidebar-item" href={href}>
          {icon}
          <span className="min-w-0 flex-1 truncate">{label}</span>
        </DashboardLink>
      </SidebarTooltip>
    )
  );
}

/** The company's own team goes to its dashboard from the sidebar, over the account. */
export function CompanyDashboardLink() {
  const { company } = useLearnerSite();

  return (
    company && (
      <Suspense fallback={null}>
        <TeamSidebarLink href={company.dashboardHref} />
      </Suspense>
    )
  );
}
