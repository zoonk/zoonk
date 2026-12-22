import { type MarketingSlug } from "@/lib/public/marketing-pages";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import {
  type MarketingSection,
  type MenuGroup,
  type MenuItem,
  getMenuGroups,
  getMenuSolutions,
  getMenuTools,
} from "./marketing-menu-data";
import { ArtImage } from "./poster-art";

const SOLUTIONS_MENU_ID = "solutions-menu";
const FEATURES_MENU_ID = "features-menu";

/** The columns each group's tiles take, so the three fill the panel's width in two rows. */
const GROUP_COLUMNS: Readonly<Record<string, number>> = { learn: 3, plan: 2, practice: 3 };

const SOLUTION_TILES: CSSPropertiesWithVariables = { "--tiles": "6" };

/** A page as a small poster: its name, what it's for, and its picture standing at the foot. */
function MenuTile({
  item,
  tall = false,
  wide = false,
}: {
  item: MenuItem;
  tall?: boolean;
  wide?: boolean;
}) {
  return (
    <Link
      aria-current={item.current ? "page" : undefined}
      className="st-tile"
      data-tall={tall || undefined}
      data-tone={item.look.tone}
      data-wide={wide || undefined}
      href={item.href}
    >
      <b>{item.name}</b>
      <span>{item.line}</span>
      <ArtImage art={item.look.art} />
    </Link>
  );
}

/** A group of the Features panel. One that would leave a gap in its last row opens with a wide tile. */
function PanelGroup({ group }: { group: MenuGroup }) {
  const columns = GROUP_COLUMNS[group.id] ?? 3;
  const style: CSSPropertiesWithVariables = { "--tiles": String(columns) };

  return (
    <section aria-labelledby={`menu-group-${group.id}`}>
      <h2 className="st-menu-title" id={`menu-group-${group.id}`}>
        {group.title}
      </h2>
      <div className="st-tiles" style={style}>
        {group.rows.map((row, index) => (
          <MenuTile
            item={row}
            key={row.href}
            wide={index === 0 && group.rows.length % columns !== 0}
          />
        ))}
      </div>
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
  children,
  foot,
  id,
  label,
}: {
  all: string;
  allHref: "/features" | "/solutions";
  children: ReactNode;
  foot?: ReactNode;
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
        {foot}
      </div>
    </div>
  );
}

/**
 * The laptop's menus: Solutions and Features open panels of small posters (the browser's popover
 * gives Escape, a press outside and focus return), Courses, Brands and Pricing are links. Every row is in the HTML, so search engines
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
        <Link className="st-nav-word" href="/courses">
          {t("Courses")}
        </Link>
        <Link className="st-nav-word" href="/brands">
          {t("Brands")}
        </Link>
        <Link className="st-nav-word" href="/pricing">
          {t("Pricing")}
        </Link>
      </nav>
    );
  }

  const [groups, solutions, tools] = await Promise.all([
    getMenuGroups(current),
    getMenuSolutions(current),
    getMenuTools(current),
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
          id={SOLUTIONS_MENU_ID}
          key={`solutions-${pageKey}`}
          label={t("Solutions")}
        >
          <div className="st-tiles" style={SOLUTION_TILES}>
            {solutions.map((item) => (
              <MenuTile item={item} key={item.href} tall />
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
          foot={
            <div aria-label={tools.title} className="st-mfoot-tools" role="group">
              {tools.rows.map((row) => (
                <Link
                  aria-current={row.current ? "page" : undefined}
                  className="st-chip"
                  href={row.href}
                  key={row.href}
                >
                  {row.name}
                </Link>
              ))}
            </div>
          }
          id={FEATURES_MENU_ID}
          key={`features-${pageKey}`}
          label={t("Features")}
        >
          <div className="st-menu-groups">
            {groups.map((group) => (
              <PanelGroup group={group} key={group.id} />
            ))}
          </div>
        </MenuPanel>
      </span>

      <Link
        aria-current={section === "courses" ? "page" : undefined}
        className="st-nav-word"
        href="/courses"
      >
        {t("Courses")}
      </Link>

      <Link
        aria-current={section === "brands" ? "page" : undefined}
        className="st-nav-word"
        href="/brands"
      >
        {t("Brands")}
      </Link>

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
