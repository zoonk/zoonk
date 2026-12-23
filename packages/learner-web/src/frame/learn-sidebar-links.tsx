"use client";

import { useContentFeedback } from "@zoonk/learn/feedback/content-feedback-provider";
import { BusyIcon } from "@zoonk/ui/components/button";
import { SIDEBAR_ITEM_CLASS } from "@zoonk/ui/components/sidebar";
import { BarSearch, SidebarSearch, SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { MessageSquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type SitePlace, useLearnerSite } from "../components/learn/learner-site";
import { getMenu } from "../lib/menu";
import { SidebarLink, type SidebarLinkProps, type StudyMenu } from "./sidebar-link";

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
