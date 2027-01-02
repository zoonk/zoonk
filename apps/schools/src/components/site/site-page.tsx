import { type SitePath } from "@/lib/alternates";
import { type Tone } from "@zoonk/ui/components/poster-field";
import { SiteFrame } from "@zoonk/ui/components/site-frame";
import { SiteClosing } from "./site-closing";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** Every public page: the header in its first field's color, the page, the question again and the footer. */
export function SitePage({
  children,
  closing,
  current,
  isInOneLanguage,
  tone,
}: Pick<React.ComponentProps<typeof SiteFooter>, "isInOneLanguage"> & {
  children: React.ReactNode;
  /** What the page ends on, where the school's name isn't its action. Null for a page that is its action. */
  closing?: React.ReactNode;
  current?: SitePath;
  tone: Tone;
}) {
  return (
    <SiteFrame>
      <SiteHeader current={current} tone={tone} />
      <main className="flex-1">{children}</main>
      {closing === undefined ? <SiteClosing /> : closing}
      <SiteFooter isInOneLanguage={isInOneLanguage} />
    </SiteFrame>
  );
}
