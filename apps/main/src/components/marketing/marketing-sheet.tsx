import { type MarketingPlace } from "@/lib/public/marketing-place";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { SiteSheet } from "@zoonk/ui/components/site-sheet";
import { ChevronRightIcon, MinusIcon, PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import {
  type MenuItem,
  getMenuGroups,
  getMenuSolutions,
  getMenuTools,
  getSolutionsMenuPages,
} from "./marketing-menu-data";
import { MenuChips } from "./menu-chips";
import { ArtImage } from "./poster-art";

function SheetHead({ children }: { children: ReactNode }) {
  return (
    <summary className="st-acc-h">
      {children}
      <PlusIcon aria-hidden="true" className="st-acc-plus" />
      <MinusIcon aria-hidden="true" className="st-acc-minus" />
    </summary>
  );
}

function SheetAll({ children, href }: { children: ReactNode; href: "/features" | "/solutions" }) {
  return (
    <Link className="st-more" href={href}>
      {children}
      <ChevronRightIcon aria-hidden="true" />
    </Link>
  );
}

function SheetRow({ item, lead }: { item: MenuItem; lead?: string }) {
  return (
    <Link
      aria-current={item.current ? "page" : undefined}
      className="st-sheet-row"
      href={item.href}
    >
      <i data-tone={item.look.tone}>
        <ArtImage art={item.look.art} />
      </i>
      <span>
        <b>{item.name}</b>
        <span>{lead ? `${lead} ${item.line}` : item.line}</span>
      </span>
    </Link>
  );
}

/** The six solutions, each with the sentence its page starts from. */
async function SheetSolutions({ current }: Pick<MarketingPlace, "current">) {
  const [t, tGoal, solutions, pages] = await Promise.all([
    getExtracted("marketing"),
    getExtracted("publicGoal"),
    getMenuSolutions(current),
    getSolutionsMenuPages(current),
  ]);

  const lead = tGoal("I want to");

  return (
    <div className="st-acc-b">
      {solutions.map((item) => (
        <SheetRow item={item} key={item.href} lead={lead} />
      ))}
      <SheetAll href="/solutions">{t("All solutions")}</SheetAll>
      <MenuChips className="mt-4" links={pages} />
    </div>
  );
}

async function SheetFeatures({ current }: Pick<MarketingPlace, "current">) {
  const [t, groups, tools] = await Promise.all([
    getExtracted("marketing"),
    getMenuGroups(current),
    getMenuTools(current),
  ]);

  return (
    <div className="st-acc-b">
      {[...groups, tools].map((group) => (
        <div key={group.id}>
          <p className="st-sheet-group">{group.title}</p>
          {group.rows.map((row) => (
            <SheetRow item={row} key={row.name} />
          ))}
        </div>
      ))}
      <SheetAll href="/features">{t("All features")}</SheetAll>
    </div>
  );
}

/**
 * The phone's sheet: Solutions, Features, Pricing and Download as big rows, and the two ways in
 * pinned at the foot for a visitor. Both lists start closed, since an open one pushes Download off
 * the screen, and one opens at a time.
 */
export async function MarketingSheet({
  current,
  foot,
  logo,
  section,
}: MarketingPlace & { foot?: ReactNode; logo: ReactNode }) {
  const t = await getExtracted("marketing");
  const pageKey = current ?? section ?? "page";

  return (
    <SiteSheet closeLabel={t("Close")} key={pageKey} label={t("Menu")} logo={logo}>
      <nav aria-label={t("Menu")} className="st-sheet-nav st-wrap">
        <details className="st-acc" name="site-sheet">
          <SheetHead>{t("Solutions")}</SheetHead>
          <SheetSolutions current={current} />
        </details>

        <details className="st-acc" name="site-sheet">
          <SheetHead>{t("Features")}</SheetHead>
          <SheetFeatures current={current} />
        </details>

        <div className="st-acc">
          <Link className="st-acc-link" href="/pricing">
            {t("Pricing")}
          </Link>
        </div>

        <div className="st-acc">
          <Link className="st-acc-link" href="/download">
            {t({
              description:
                "In the site's menu: opens the page to download the iPhone and Android apps.",
              message: "Download",
            })}
          </Link>
        </div>
      </nav>

      {foot}
    </SiteSheet>
  );
}
