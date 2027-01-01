"use client";

import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { type SiteCompany, useLearnerSite } from "../components/learn/learner-site";
import { Link } from "../i18n/navigation";

export function CompanyName({
  className,
  company,
  label = company.name,
}: {
  className?: string;
  company: Pick<SiteCompany, "color" | "logo" | "name">;
  label?: string;
}) {
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5 text-sm font-semibold", className)}>
      <CompanyMark
        className="size-7"
        color={company.color}
        logo={company.logo}
        name={company.name}
      />
      <span className="line-clamp-2 leading-tight text-balance wrap-anywhere">{label}</span>
    </span>
  );
}

/** A company's mark and name, which lead to its page from anywhere on its site. */
export function CompanyHomeLink({ className, label }: { className?: string; label?: string }) {
  const { company, homeHref } = useLearnerSite();

  return (
    company && (
      <Link
        className="focus-visible:ring-ring/50 hit-area relative flex min-w-0 rounded-lg outline-none focus-visible:ring-[3px]"
        href={homeHref}
      >
        <CompanyName className={className} company={company} label={label} />
      </Link>
    )
  );
}
