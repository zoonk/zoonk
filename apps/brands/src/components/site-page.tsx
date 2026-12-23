import { type Tone } from "@zoonk/ui/components/poster-field";
import { type ReactNode } from "react";
import { SiteClosing } from "./site-closing";
import { SiteFooter } from "./site-footer";
import { SiteHeader, type SitePlace } from "./site-header";

/** Every page: the header in its first field's color, the page and the footer. */
export function SitePage({
  children,
  closing = true,
  current,
  tone,
}: {
  children: ReactNode;
  /** The question again at the end, for a page that sells. */
  closing?: boolean;
  current?: SitePlace;
  tone: Tone;
}) {
  return (
    <div className="st flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
      <SiteHeader current={current} tone={tone} />
      <main className="flex-1">{children}</main>
      {closing && <SiteClosing />}
      <SiteFooter />
    </div>
  );
}
