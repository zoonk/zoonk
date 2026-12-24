import { type LawPath } from "@/lib/laws";
import { type SitePath } from "@/lib/site-paths";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type Tone } from "@zoonk/ui/components/poster-field";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type ReactNode } from "react";
import { SiteClosing } from "./site-closing";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

export function SitePage({
  children,
  currency,
  locales,
  path,
  tone,
}: {
  children: ReactNode;
  currency: BillCurrency;
  locales?: readonly SupportedLocale[];
  path: LawPath | SitePath;
  tone: Tone;
}) {
  return (
    <div className="st flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
      <SiteHeader current={path} tone={tone} />
      <main className="flex-1">{children}</main>
      <SiteClosing currency={currency} />
      <SiteFooter locales={locales} path={path} />
    </div>
  );
}
