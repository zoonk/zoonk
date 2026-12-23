import { type Tone } from "@zoonk/ui/components/poster-field";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** Every public page: the header in its first field's color, the page and the footer. */
export function SitePage({ children, tone }: { children: React.ReactNode; tone: Tone }) {
  return (
    <div className="st flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
      <SiteHeader tone={tone} />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
