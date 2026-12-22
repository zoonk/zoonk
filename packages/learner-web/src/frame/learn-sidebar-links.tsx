"use client";

import { useContentFeedback } from "@zoonk/learn/feedback/content-feedback-provider";
import { BusyIcon } from "@zoonk/ui/components/button";
import { SIDEBAR_ITEM_CLASS } from "@zoonk/ui/components/sidebar";
import { BarSearch, SidebarSearch, SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { MessageSquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Suspense } from "react";
import { type SitePlace, useLearnerSite } from "../components/learn/learner-site";
import { Link, usePathname } from "../i18n/navigation";
import { getMenu } from "../lib/menu";

export function LearnSidebarSearch() {
  const t = useExtracted();
  const { openSearch } = useLearnerSite();

  return openSearch && <SidebarSearch label={t("Search or ask…")} onClick={openSearch} />;
}

/** Under `lg` there is no sidebar, so the bar's icon opens the same palette. */
export function LearnBarSearch({ edge }: { edge?: "start" }) {
  const t = useExtracted();
  const { openSearch } = useLearnerSite();

  return (
    openSearch && (
      <BarSearch
        className="text-muted-foreground"
        edge={edge}
        label={t("Search")}
        onClick={openSearch}
      />
    )
  );
}

export function LearnSidebarFeedback() {
  const t = useExtracted();
  const feedback = useContentFeedback();
  const label = t("Send feedback");

  if (!feedback) {
    return null;
  }

  return (
    <SidebarTooltip label={label}>
      <button
        aria-haspopup="dialog"
        className={SIDEBAR_ITEM_CLASS}
        data-slot="sidebar-item"
        onClick={(event) =>
          feedback.openFeedbackForm({
            context: { screen: "sidebar" },
            isReport: false,
            opener: event.currentTarget,
          })
        }
        type="button"
      >
        <BusyIcon className="shrink-0">
          <MessageSquareIcon aria-hidden="true" className="size-4" />
        </BusyIcon>
        <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      </button>
    </SidebarTooltip>
  );
}

type StudyMenu = "exam" | "lessons" | "mistakes" | "mock" | "speaking";

function isUnder(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

type SidebarLinkProps = {
  href: string;
  icon?: React.ReactNode;
  label: string;
  menu: SitePlace | StudyMenu;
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
function SidebarLink(props: SidebarLinkProps) {
  return (
    <Suspense fallback={<SidebarLinkView {...props} current={false} />}>
      <CurrentSidebarLink {...props} />
    </Suspense>
  );
}

export function LearnSidebarLink({ menu, ...props }: { label: string; menu: StudyMenu }) {
  return <SidebarLink {...props} href={getMenu(menu).url} menu={menu} />;
}

/** A page this site has nowhere to send someone for gets no row. */
export function LearnSidebarPlace(
  props: Omit<SidebarLinkProps, "href" | "menu"> & { menu: SitePlace },
) {
  const href = useLearnerSite().places[props.menu];
  return href ? <SidebarLink {...props} href={href} /> : null;
}
