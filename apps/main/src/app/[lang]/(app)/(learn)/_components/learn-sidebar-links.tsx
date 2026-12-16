"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { getMenu } from "@/lib/menu";
import { useContentFeedback } from "@zoonk/learn/feedback/content-feedback-provider";
import { BusyIcon } from "@zoonk/ui/components/button";
import { SIDEBAR_COUNT_CLASS, SIDEBAR_ITEM_CLASS } from "@zoonk/ui/components/sidebar";
import { BarSearch, SidebarSearch, SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { openCommandPalette } from "@zoonk/ui/lib/command-palette-event";
import { cn } from "@zoonk/ui/lib/utils";
import { MessageSquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Suspense } from "react";

export function LearnSidebarSearch() {
  const t = useExtracted();
  return <SidebarSearch label={t("Search or ask…")} onClick={openCommandPalette} />;
}

/** Under `lg` there is no sidebar, so the bar's icon opens the same palette. */
export function LearnBarSearch({ edge }: { edge?: "start" }) {
  const t = useExtracted();

  return (
    <BarSearch
      className="text-muted-foreground"
      edge={edge}
      label={t("Search")}
      onClick={openCommandPalette}
    />
  );
}

export function LearnSidebarFeedback() {
  const t = useExtracted();
  const feedback = useContentFeedback();
  const label = t("Send feedback");

  return (
    <SidebarTooltip label={label}>
      <button
        aria-haspopup="dialog"
        className={SIDEBAR_ITEM_CLASS}
        data-slot="sidebar-item"
        onClick={(event) =>
          feedback?.openFeedbackForm({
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

type SidebarMenu =
  | "activity"
  | "courses"
  | "energy"
  | "exam"
  | "lessons"
  | "level"
  | "mindMaps"
  | "mistakes"
  | "mock"
  | "patterns"
  | "pricing"
  | "score"
  | "speaking";

function isUnder(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

type SidebarLinkProps = {
  /** A time, such as the call time left, is words, not digits. */
  count?: number | string;
  icon?: React.ReactNode;
  label: string;
  menu: SidebarMenu;
};

function SidebarLinkView({
  count,
  current,
  icon,
  label,
  menu,
}: SidebarLinkProps & { current: boolean }) {
  const { icon: Icon, url: href } = getMenu(menu);

  const countMark = Boolean(count) && (
    <span className={cn(SIDEBAR_COUNT_CLASS, typeof count === "string" && "font-sans")}>
      {count}
    </span>
  );

  return (
    <SidebarTooltip
      label={
        <>
          {label}
          {countMark}
        </>
      }
    >
      <Link
        aria-current={current ? "page" : undefined}
        className={SIDEBAR_ITEM_CLASS}
        data-slot="sidebar-item"
        href={href}
      >
        {icon ?? <Icon aria-hidden="true" />}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {countMark}
      </Link>
    </SidebarTooltip>
  );
}

function CurrentSidebarLink(props: SidebarLinkProps) {
  const pathname = usePathname();
  const { url: href } = getMenu(props.menu);
  const current = isUnder(pathname, href);

  return <SidebarLinkView {...props} current={current} />;
}

/** A page whose path is only known once it's open shows the link unmarked until then. */
export function LearnSidebarLink(props: SidebarLinkProps) {
  return (
    <Suspense fallback={<SidebarLinkView {...props} current={false} />}>
      <CurrentSidebarLink {...props} />
    </Suspense>
  );
}
