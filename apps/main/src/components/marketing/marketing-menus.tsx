import { Link } from "@/i18n/navigation";
import { type MarketingSlug } from "@/lib/public/marketing-pages";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import {
  type MarketingSection,
  type MenuGroup,
  getMenuGroups,
  getMenuSolutions,
} from "./marketing-menu-data";

const SOLUTIONS_MENU_ID = "solutions-menu";
const FEATURES_MENU_ID = "features-menu";

/** A column of the Features panel: its group's name, then each feature and its line. */
function PanelGroup({ group }: { group: MenuGroup }) {
  return (
    <section aria-labelledby={`menu-group-${group.id}`}>
      <h2 className="st-mcol-title" id={`menu-group-${group.id}`}>
        {group.title}
      </h2>
      {group.rows.map((row) => (
        <Link
          aria-current={row.current ? "page" : undefined}
          className="st-mrow"
          href={row.href}
          key={row.href}
        >
          <b>{row.name}</b>
          <span>{row.line}</span>
        </Link>
      ))}
    </section>
  );
}

function MenuWord({
  children,
  current,
  menu,
}: {
  children: ReactNode;
  current: boolean;
  menu: "features" | "solutions";
}) {
  return (
    <button
      className="st-nav-word"
      data-current={current || undefined}
      data-menu={menu}
      popoverTarget={menu === "features" ? FEATURES_MENU_ID : SOLUTIONS_MENU_ID}
      type="button"
    >
      {children}
    </button>
  );
}

/** A panel hung under the header from the word that opened it; the page steps back under a veil. */
function MenuPanel({
  all,
  allHref,
  also,
  children,
  id,
  label,
}: {
  all: string;
  allHref: "/features" | "/solutions";
  /** A second way out at the panel's foot, beside the first. */
  also?: { href: "/courses"; label: string };
  children: ReactNode;
  id: string;
  label: string;
}) {
  return (
    <div aria-label={label} className="st-panel" id={id} popover="auto" role="group">
      {children}
      <div className="st-mfoot">
        <Link className="st-more" href={allHref}>
          {all}
          <ChevronRightIcon aria-hidden="true" />
        </Link>
        {also && (
          <Link className="st-more" href={also.href}>
            {also.label}
            <ChevronRightIcon aria-hidden="true" />
          </Link>
        )}
      </div>
    </div>
  );
}

/**
 * The laptop's menus: Solutions and Features open panels (the browser's popover gives Escape, a
 * press outside and focus return), Pricing is a link. Every row is in the HTML, so search engines
 * and a visitor without scripts reach each page. The 404 has `menus={false}`: the root layout
 * sends it with every page for client navigations, so its rows would ride on every page.
 */
export async function MarketingNav({
  current,
  menus = true,
  section,
}: {
  current?: MarketingSlug;
  menus?: boolean;
  section?: MarketingSection;
}) {
  const t = await getExtracted("marketing");
  const pageKey = current ?? section ?? "page";

  if (!menus) {
    return (
      <nav aria-label={t("Menu")} className="st-nav">
        <Link className="st-nav-word" href="/solutions">
          {t("Solutions")}
        </Link>
        <Link className="st-nav-word" href="/features">
          {t("Features")}
        </Link>
        <Link className="st-nav-word" href="/pricing">
          {t("Pricing")}
        </Link>
      </nav>
    );
  }

  const [groups, solutions] = await Promise.all([
    getMenuGroups(current),
    getMenuSolutions(current),
  ]);

  return (
    <nav aria-label={t("Menu")} className="st-nav">
      <span className="contents">
        <MenuWord current={section === "solutions"} menu="solutions">
          {t("Solutions")}
        </MenuWord>
        <MenuPanel
          all={t("All solutions")}
          allHref="/solutions"
          also={{ href: "/courses", label: t("All courses") }}
          id={SOLUTIONS_MENU_ID}
          key={`solutions-${pageKey}`}
          label={t("Solutions")}
        >
          <div className="st-mcols" data-columns="6">
            {solutions.map((item) => (
              <Link
                aria-current={item.current ? "page" : undefined}
                className="st-mrow"
                data-solution
                href={item.href}
                key={item.slug}
              >
                <b>{item.name}</b>
                <span>{item.goal}</span>
              </Link>
            ))}
          </div>
        </MenuPanel>
      </span>

      <span className="contents">
        <MenuWord current={section === "features"} menu="features">
          {t("Features")}
        </MenuWord>
        <MenuPanel
          all={t("All features")}
          allHref="/features"
          id={FEATURES_MENU_ID}
          key={`features-${pageKey}`}
          label={t("Features")}
        >
          <div className="st-mcols" data-columns="4">
            {groups.map((group) => (
              <PanelGroup group={group} key={group.id} />
            ))}
          </div>
        </MenuPanel>
      </span>

      <Link
        aria-current={section === "pricing" ? "page" : undefined}
        className="st-nav-word"
        href="/pricing"
      >
        {t("Pricing")}
      </Link>
    </nav>
  );
}
