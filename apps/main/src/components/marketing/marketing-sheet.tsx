import { Link } from "@/i18n/navigation";
import { type MarketingSlug } from "@/lib/public/marketing-pages";
import { ChevronRightIcon, MinusIcon, PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import {
  type MarketingSection,
  type MenuGroup,
  getMenuGroups,
  getMenuSolutions,
} from "./marketing-menu-data";
import { SiteSheet } from "./site-sheet";

function SheetHead({ children }: { children: ReactNode }) {
  return (
    <summary className="st-acc-h">
      {children}
      <PlusIcon aria-hidden="true" className="st-acc-plus" />
      <MinusIcon aria-hidden="true" className="st-acc-minus" />
    </summary>
  );
}

function SheetAll({
  children,
  href,
}: {
  children: ReactNode;
  href: "/courses" | "/features" | "/solutions";
}) {
  return (
    <Link className="st-more" href={href}>
      {children}
      <ChevronRightIcon aria-hidden="true" />
    </Link>
  );
}

function SheetGroup({ group }: { group: MenuGroup }) {
  return (
    <div>
      <p className="st-mcol-title">{group.title}</p>
      {group.rows.map((row) => (
        <Link aria-current={row.current ? "page" : undefined} href={row.href} key={row.href}>
          {row.name}
        </Link>
      ))}
    </div>
  );
}

/** The six solutions on the rail, each with the sentence its page starts from. */
async function SheetSolutions({ current }: { current?: MarketingSlug }) {
  const [t, tGoal, solutions] = await Promise.all([
    getExtracted("marketing"),
    getExtracted("publicGoal"),
    getMenuSolutions(current),
  ]);

  return (
    <div className="st-acc-b" data-rail>
      {solutions.map((item) => (
        <Link
          aria-current={item.current ? "page" : undefined}
          className="st-rail-item"
          href={item.href}
          key={item.slug}
        >
          <b>{item.name}</b>
          <span>
            <i>{tGoal("I want to")}</i> {item.goal}
          </span>
        </Link>
      ))}
      <div className="st-sheet-alls">
        <SheetAll href="/solutions">{t("All solutions")}</SheetAll>
        <SheetAll href="/courses">{t("All courses")}</SheetAll>
      </div>
    </div>
  );
}

/** The four groups in two columns, every feature by name. */
async function SheetFeatures({ current }: { current?: MarketingSlug }) {
  const [t, groups] = await Promise.all([getExtracted("marketing"), getMenuGroups(current)]);

  return (
    <div className="st-acc-b" data-groups>
      {groups.map((group) => (
        <SheetGroup group={group} key={group.id} />
      ))}
      <SheetAll href="/features">{t("All features")}</SheetAll>
    </div>
  );
}

/**
 * The phone's sheet: Solutions, Features and Pricing as big rows, one list open at a time, and
 * the two ways in pinned at the foot for a visitor.
 */
export async function MarketingSheet({
  current,
  foot,
  logo,
  section,
}: {
  current?: MarketingSlug;
  foot?: ReactNode;
  logo: ReactNode;
  section?: MarketingSection;
}) {
  const t = await getExtracted("marketing");
  const pageKey = current ?? section ?? "page";

  return (
    <SiteSheet closeLabel={t("Close")} key={pageKey} label={t("Menu")} logo={logo}>
      <nav aria-label={t("Menu")} className="st-sheet-nav st-wrap">
        <details className="st-acc" name="site-sheet" open={section !== "features"}>
          <SheetHead>{t("Solutions")}</SheetHead>
          <SheetSolutions current={current} />
        </details>

        <details className="st-acc" name="site-sheet" open={section === "features"}>
          <SheetHead>{t("Features")}</SheetHead>
          <SheetFeatures current={current} />
        </details>

        <div className="st-acc">
          <Link className="st-acc-link" href="/pricing">
            {t("Pricing")}
          </Link>
        </div>
      </nav>

      {foot}
    </SiteSheet>
  );
}
