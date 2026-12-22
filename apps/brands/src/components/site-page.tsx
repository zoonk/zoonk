import { type Tone } from "@zoonk/ui/components/poster-field";
import { type ReactNode } from "react";
import { SiteClosing } from "./site-closing";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** Every page: the header in its first field's color, the page, the question again and the footer. */
export function SitePage({
  children,
  current,
  tone,
}: {
  children: ReactNode;
  current?: "pricing";
  tone: Tone;
}) {
  return (
    <div className="st flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
      <SiteHeader current={current} tone={tone} />
      <main className="flex-1">{children}</main>
      <SiteClosing />
      <SiteFooter />
    </div>
  );
}
