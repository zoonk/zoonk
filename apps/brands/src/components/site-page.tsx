import { type Tone } from "@zoonk/ui/components/poster-field";
import { SitePageFrame } from "@zoonk/ui/components/site-page-frame";
import { type ReactNode } from "react";
import { SiteClosing } from "./site-closing";
import { SiteFooter } from "./site-footer";
import { SiteHeader, type SitePlace } from "./site-header";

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
    <SitePageFrame
      footer={
        <>
          {closing && <SiteClosing />}
          <SiteFooter />
        </>
      }
      header={<SiteHeader current={current} tone={tone} />}
    >
      {children}
    </SitePageFrame>
  );
}
