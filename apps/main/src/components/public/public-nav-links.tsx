import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";

const NAV_LINK_CLASS = cn(
  buttonVariants({ size: "bar", variant: "ghost" }),
  "text-muted-foreground hover:text-foreground aria-[current=page]:text-foreground picked:forced-fill px-3",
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
