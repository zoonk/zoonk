import { Link } from "@/i18n/navigation";
import {
  FEATURE_GROUPS,
  type FeatureSlug,
  type MarketingSlug,
  SOLUTION_SLUGS,
  type SolutionSlug,
  getFeatureHref,
  getSolutionHref,
} from "@/lib/public/marketing-pages";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronDownIcon, ChevronRightIcon, XIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { FeatureMark, SolutionMark } from "./marketing-marks";
import { getFeatureGroupNames, getFeatureNames, getSolutionNames } from "./marketing-names";

/** Where a public page sits, so its word in the header is marked and its row in a menu too. */
export type MarketingSection = "features" | "pricing" | "solutions";

const SOLUTIONS_MENU_ID = "solutions-menu";
const FEATURES_MENU_ID = "features-menu";
const SITE_MENU_ID = "site-menu";

/**
 * Browsers without `popover` (Safari before 17) get the word as a link to its index page; the
 * others get the button that opens the menu, with Escape, a press outside and focus return from
 * the browser.
 */
const WITH_POPOVER = "hidden supports-[selector(:popover-open)]:inline-flex";
const WITHOUT_POPOVER = "supports-[selector(:popover-open)]:hidden";

const TRIGGER_CLASS = cn(
  buttonVariants({ size: "bar", variant: "ghost" }),
  "text-muted-foreground hover:text-foreground data-current:bg-muted data-current:text-foreground gap-1 px-3",
  "[&:has(+[popover]:popover-open)]:bg-muted [&:has(+[popover]:popover-open)]:text-foreground [&:has(+[popover]:popover-open)_[data-slot=menu-chevron]]:rotate-180",
);

/**
 * A sheet from the bottom on a phone, under the thumb; a panel under the header from `sm`. It
 * holds every row in the HTML, so search engines and a visitor without scripts reach each page.
 */
const MENU_CLASS = cn(
  "bg-popover text-popover-foreground m-0 overflow-y-auto overscroll-contain border p-0 shadow-lg not-supports-[selector(:popover-open)]:hidden",
  "inset-x-0 top-auto bottom-0 max-h-[85dvh] w-full max-w-none rounded-t-2xl border-x-0 border-b-0 pb-[env(safe-area-inset-bottom)] backdrop:bg-black/40",
  "sm:inset-auto sm:top-19 sm:left-1/2 sm:max-h-[calc(100dvh-6rem)] sm:-translate-x-1/2 sm:rounded-xl sm:border sm:pb-0 sm:backdrop:bg-transparent",
);

const ROW_CLASS =
  "hover:bg-muted aria-[current=page]:bg-muted focus-visible:ring-ring/50 flex items-start gap-3 rounded-lg px-3 py-2.5 outline-none focus-visible:ring-[3px]";

function MenuTrigger({
  children,
  current,
  href,
  menuId,
}: {
  children: ReactNode;
  current: boolean;
  href: "/features" | "/solutions";
  menuId: string;
}) {
  return (
    <>
      <Link
        aria-current={current ? "page" : undefined}
        className={cn(TRIGGER_CLASS, WITHOUT_POPOVER)}
        data-current={current || undefined}
        href={href}
      >
        {children}
      </Link>
      <button
        className={cn(TRIGGER_CLASS, WITH_POPOVER)}
        data-current={current || undefined}
        popoverTarget={menuId}
        type="button"
      >
        {children}
        <ChevronDownIcon
          aria-hidden="true"
          className="size-3.5 opacity-70 transition-transform motion-reduce:transition-none"
          data-slot="menu-chevron"
        />
      </button>
    </>
  );
}

async function MenuHead({ menuId, title }: { menuId: string; title: string }) {
  const t = await getExtracted();

  return (
    <div className="flex items-center justify-between gap-4 px-4 pt-5 pb-2 sm:hidden">
      <p className="text-section">{title}</p>
      <button
        aria-label={t("Close")}
        className={buttonVariants({ edge: "end", size: "icon-bar", variant: "ghost" })}
        popoverTarget={menuId}
        popoverTargetAction="hide"
        type="button"
      >
        <XIcon aria-hidden="true" />
      </button>
    </div>
  );
}

function MenuRow({
  current,
  href,
  line,
  mark,
  name,
}: {
  current: boolean;
  href: ReturnType<typeof getFeatureHref> | ReturnType<typeof getSolutionHref>;
  line: string;
  mark: ReactNode;
  name: string;
}) {
  return (
    <Link aria-current={current ? "page" : undefined} className={ROW_CLASS} href={href}>
      <span className="flex h-6 items-center sm:h-5">{mark}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-base leading-6 font-medium sm:text-sm sm:leading-5">{name}</span>
        <span className="text-muted-foreground text-reading sm:text-compact">{line}</span>
      </span>
      <ChevronRightIcon
        aria-hidden="true"
        className="text-muted-foreground mt-3 size-4 shrink-0 sm:hidden"
      />
    </Link>
  );
}

function MenuFoot({ children }: { children: ReactNode }) {
  return (
    <div className="bg-popover sticky bottom-0 grid grid-cols-2 gap-3 border-t px-4 py-4 sm:hidden">
      {children}
    </div>
  );
}

const FOOT_BUTTON_CLASS = cn(buttonVariants({ size: "lg", variant: "outline" }), "w-full");

/** From `sm`, the menu ends with a row to its index page; a phone has the sheet's foot instead. */
function MenuAllRow({ children, href }: { children: ReactNode; href: "/features" | "/solutions" }) {
  return (
    <div className="mx-2 hidden border-t pt-2 pb-2 sm:block">
      <Link
        className={cn(
          ROW_CLASS,
          "text-muted-foreground hover:text-foreground items-center text-sm",
        )}
        href={href}
      >
        <span className="flex-1">{children}</span>
        <ChevronRightIcon aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );
}

async function SolutionRows({ current }: { current?: MarketingSlug }) {
  const names = await getSolutionNames();

  return (
    <div className="flex flex-col px-1 sm:p-2">
      {SOLUTION_SLUGS.map((slug: SolutionSlug) => (
        <MenuRow
          current={current === slug}
          href={getSolutionHref(slug)}
          key={slug}
          line={names[slug].line}
          mark={<SolutionMark slug={slug} />}
          name={names[slug].name}
        />
      ))}
    </div>
  );
}

async function FeatureColumns({ current }: { current?: MarketingSlug }) {
  const [names, groups] = await Promise.all([getFeatureNames(), getFeatureGroupNames()]);

  return (
    <div className="grid gap-4 px-1 pb-2 sm:grid-cols-3 sm:gap-2 sm:p-2">
      {FEATURE_GROUPS.map((group) => (
        <section aria-label={groups[group.id]} key={group.id}>
          <p className="text-muted-foreground text-compact px-3 pt-2 pb-1">{groups[group.id]}</p>
          <div className="flex flex-col">
            {group.slugs.map((slug: FeatureSlug) => (
              <MenuRow
                current={current === slug}
                href={getFeatureHref(slug)}
                key={slug}
                line={names[slug].line}
                mark={<FeatureMark slug={slug} />}
                name={names[slug].name}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

async function SolutionsMenu({ current, pageKey }: { current?: MarketingSlug; pageKey: string }) {
  const t = await getExtracted();
  const title = t("Solutions");

  return (
    <nav
      aria-label={title}
      className={cn(
        MENU_CLASS,
        "sm:w-88 supports-[anchor-name:--a]:sm:top-[calc(anchor(bottom)+0.5rem)] supports-[anchor-name:--a]:sm:left-[calc(anchor(left)-0.5rem)] supports-[anchor-name:--a]:sm:translate-x-0 supports-[anchor-name:--a]:sm:[position-anchor:--solutions-word]",
      )}
      id={SOLUTIONS_MENU_ID}
      // A new page closes a menu left open by the link that led to it.
      key={pageKey}
      popover="auto"
    >
      <MenuHead menuId={SOLUTIONS_MENU_ID} title={title} />
      <SolutionRows current={current} />
      <MenuAllRow href="/solutions">{t("All solutions")}</MenuAllRow>
      <MenuFoot>
        <Link className={FOOT_BUTTON_CLASS} href="/solutions">
          {t("All solutions")}
        </Link>
        <Link className={FOOT_BUTTON_CLASS} href="/pricing">
          {t("Pricing")}
        </Link>
      </MenuFoot>
    </nav>
  );
}

async function FeaturesMenu({ current, pageKey }: { current?: MarketingSlug; pageKey: string }) {
  const t = await getExtracted();
  const title = t("Features");

  return (
    <nav
      aria-label={title}
      className={cn(MENU_CLASS, "sm:w-[min(56rem,calc(100vw-3rem))]")}
      id={FEATURES_MENU_ID}
      key={pageKey}
      popover="auto"
    >
      <MenuHead menuId={FEATURES_MENU_ID} title={title} />
      <FeatureColumns current={current} />
      <MenuAllRow href="/features">{t("All features")}</MenuAllRow>
      <MenuFoot>
        <Link className={FOOT_BUTTON_CLASS} href="/features">
          {t("All features")}
        </Link>
        <Link className={FOOT_BUTTON_CLASS} href="/pricing">
          {t("Pricing")}
        </Link>
      </MenuFoot>
    </nav>
  );
}

/** Under 360 px the two words don't fit beside "Log in", so one word opens both lists. */
async function SiteMenu({ current, pageKey }: { current?: MarketingSlug; pageKey: string }) {
  const t = await getExtracted();

  return (
    <nav
      aria-label={t("Menu")}
      className={MENU_CLASS}
      id={SITE_MENU_ID}
      key={pageKey}
      popover="auto"
    >
      <MenuHead menuId={SITE_MENU_ID} title={t("Solutions")} />
      <SolutionRows current={current} />
      <p className="text-section px-4 pt-6 pb-2">{t("Features")}</p>
      <FeatureColumns current={current} />
      <MenuFoot>
        <Link className={FOOT_BUTTON_CLASS} href="/courses">
          {t("Courses")}
        </Link>
        <Link className={FOOT_BUTTON_CLASS} href="/pricing">
          {t("Pricing")}
        </Link>
      </MenuFoot>
    </nav>
  );
}

/**
 * The public header's words: Solutions and Features open their menus, then Pricing from `sm`.
 * Courses lives in the footer and the narrow menu.
 */
export async function MarketingNav({
  current,
  section,
}: {
  current?: MarketingSlug;
  section?: MarketingSection;
}) {
  const t = await getExtracted();
  const pageKey = current ?? section ?? "page";

  return (
    <>
      <span className="hidden items-center min-[22.5rem]:flex [&>button:first-of-type]:[anchor-name:--solutions-word]">
        <MenuTrigger current={section === "solutions"} href="/solutions" menuId={SOLUTIONS_MENU_ID}>
          {t("Solutions")}
        </MenuTrigger>
        <SolutionsMenu current={current} pageKey={pageKey} />

        <MenuTrigger current={section === "features"} href="/features" menuId={FEATURES_MENU_ID}>
          {t("Features")}
        </MenuTrigger>
        <FeaturesMenu current={current} pageKey={pageKey} />
      </span>

      <span className="flex items-center min-[22.5rem]:hidden">
        <MenuTrigger current={false} href="/solutions" menuId={SITE_MENU_ID}>
          {t("Menu")}
        </MenuTrigger>
        <SiteMenu current={current} pageKey={pageKey} />
      </span>
    </>
  );
}
