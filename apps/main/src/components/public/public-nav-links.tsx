import { MarketingNav, type MarketingSection } from "@/components/marketing/marketing-menus";
import { Link } from "@/i18n/navigation";
import { type MarketingSlug } from "@/lib/public/marketing-pages";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";

const NAV_LINK_CLASS = cn(
  buttonVariants({ size: "bar", variant: "ghost" }),
  "text-muted-foreground hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground px-3",
);

export async function PricingBarLink({
  className,
  current = false,
}: {
  className?: string;
  current?: boolean;
}) {
  const t = await getExtracted();

  return (
    <Link
      aria-current={current ? "page" : undefined}
      className={cn(NAV_LINK_CLASS, className)}
      href="/pricing"
    >
      {t("Pricing")}
    </Link>
  );
}

export async function CoursesBarLink({
  className,
  current = false,
}: {
  className?: string;
  current?: boolean;
}) {
  const t = await getExtracted();

  return (
    <Link
      aria-current={current ? "page" : undefined}
      className={cn(NAV_LINK_CLASS, className)}
      href="/courses"
    >
      {t("Courses")}
    </Link>
  );
}

/** The menus' words as plain links to their index pages, as a browser without `popover` gets them. */
async function MarketingWordLinks() {
  const t = await getExtracted();

  return (
    <>
      <span className="hidden items-center min-[22.5rem]:flex">
        <Link className={NAV_LINK_CLASS} href="/solutions">
          {t("Solutions")}
        </Link>
        <Link className={NAV_LINK_CLASS} href="/features">
          {t("Features")}
        </Link>
      </span>
      <Link className={cn(NAV_LINK_CLASS, "min-[22.5rem]:hidden")} href="/solutions">
        {t("Menu")}
      </Link>
    </>
  );
}

/**
 * So visitors and crawlers reach every Solutions and Features page from every public page. On a
 * phone a learner's goal takes the logo's place, so the words go in the account menu. The 404 has
 * `menus={false}`: the root layout sends it with every page for client navigations, so its menu
 * rows would ride on every page a learner opens.
 */
export function PublicNavLinks({
  current,
  menus,
  section,
}: {
  current?: MarketingSlug;
  menus?: boolean;
  section?: MarketingSection;
}) {
  return (
    <>
      {menus === false ? (
        <MarketingWordLinks />
      ) : (
        <MarketingNav current={current} section={section} />
      )}
      <PricingBarLink className="hidden sm:inline-flex" current={section === "pricing"} />
    </>
  );
}
