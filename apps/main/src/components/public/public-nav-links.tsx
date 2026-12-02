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

/**
 * So visitors and crawlers reach every Solutions and Features page from every public page. On a
 * phone a learner's goal takes the logo's place, so the words go in the account menu.
 */
export function PublicNavLinks({
  current,
  section,
}: {
  current?: MarketingSlug;
  section?: MarketingSection;
}) {
  return (
    <>
      <MarketingNav current={current} section={section} />
      <PricingBarLink className="hidden sm:inline-flex" current={section === "pricing"} />
    </>
  );
}
