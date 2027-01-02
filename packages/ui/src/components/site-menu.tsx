import { type Tone } from "@zoonk/ui/components/poster-field";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { SiteSheet } from "@zoonk/ui/components/site-sheet";
import { SiteTop } from "@zoonk/ui/components/site-top";
import { BRAND_NAME } from "@zoonk/utils/brand";
import { type ComponentType, type ReactNode } from "react";

/** The site's own `Link`, which keeps the visitor's language. */
export type HomeLink = ComponentType<{ children: ReactNode; className: string; href: "/" }>;

/** The logo stands for the name, so “for teams” beside it reads “Zoonk for teams”. */
export function SiteHome({ children, link: Link }: { children: ReactNode; link: HomeLink }) {
  return (
    <Link className="st-home" href="/">
      <span className="st-logo">
        <SiteLogo />
      </span>
      <span>
        <span className="sr-only">{`${BRAND_NAME} `}</span>
        {children}
      </span>
    </Link>
  );
}

/** The header of a site with a few pages: `words` in a row on a laptop, `rows` in the phone's sheet. */
export function SiteMenu({
  acts,
  closeLabel,
  home,
  label,
  rows,
  tone,
  words,
}: {
  acts: ReactNode;
  closeLabel: string;
  home: ReactNode;
  label: string;
  rows: ReactNode;
  tone: Tone;
  words: ReactNode;
}) {
  return (
    <SiteTop tone={tone}>
      <div className="st-wrap st-top-row">
        {home}
        <nav aria-label={label} className="st-nav">
          {words}
        </nav>
        <div className="st-acts">
          {acts}
          <SiteSheet closeLabel={closeLabel} label={label} logo={home}>
            <nav aria-label={label} className="st-sheet-nav st-wrap">
              {rows}
            </nav>
          </SiteSheet>
        </div>
      </div>
    </SiteTop>
  );
}
