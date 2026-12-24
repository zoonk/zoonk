import { type DocumentSummary } from "@zoonk/core/brands/documents/list-brand-documents";
import { type BrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { GlobeIcon } from "lucide-react";

export type Company = Pick<BrandDashboard["company"], "color" | "logo" | "name">;

/** The company's own mark on a website it showed is its own, and a globe on any other. */
export function WebsiteMark({
  className,
  company: { color, logo, name },
  document,
}: {
  className?: string;
  company: Company;
  document: Pick<DocumentSummary, "website">;
}) {
  return document.website?.isOwn ? (
    <CompanyMark className={className} color={color} logo={logo} name={name} />
  ) : (
    <span className={cn("flex shrink-0 items-center justify-center", className)}>
      <GlobeIcon aria-hidden="true" className="size-[70%]" />
    </span>
  );
}
