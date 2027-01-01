import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const LOOK = buttonVariants({ size: "icon-lg", variant: "outline" });

function Step({
  children,
  href,
  label,
}: React.PropsWithChildren<{ href?: string; label: string }>) {
  return href ? (
    <LearnLink aria-label={label} className={LOOK} href={href}>
      {children}
    </LearnLink>
  ) : (
    <span aria-hidden="true" className={cn(LOOK, "pointer-events-none opacity-50")}>
      {children}
    </span>
  );
}

/** The week before and the one after, at the end of a page's title. Where there's none, its arrow rests. */
export function WeekSteps({ after, before }: { after?: string; before?: string }) {
  const t = useExtracted();

  return (
    <nav aria-label={t("Weeks")} className="flex shrink-0 gap-2">
      <Step href={before} label={t("The week before")}>
        <ChevronLeftIcon aria-hidden="true" className="rtl:rotate-180" />
      </Step>
      <Step href={after} label={t("The week after")}>
        <ChevronRightIcon aria-hidden="true" className="rtl:rotate-180" />
      </Step>
    </nav>
  );
}
