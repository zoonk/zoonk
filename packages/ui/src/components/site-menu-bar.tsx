import { type Tone } from "@zoonk/ui/components/poster-field";
import { SiteSheet } from "@zoonk/ui/components/site-sheet";
import { SiteTop } from "@zoonk/ui/components/site-top";
import { type ComponentProps, type ComponentType, type ReactNode } from "react";

/** A small site's header: its name, its few pages in the bar or in a phone's sheet, and the way in. */
export function SiteMenuBar({
  closeLabel,
  current,
  home,
  label,
  link: PageLink,
  login,
  pages,
  tone,
}: {
  closeLabel: string;
  /** The page that's open, when it's one of `pages`. */
  current?: string;
  home: ReactNode;
  label: string;
  link: ComponentType<
    Pick<ComponentProps<"a">, "aria-current" | "children" | "className"> & { href: string }
  >;
  login: ReactNode;
  pages: readonly { href: string; label: string }[];
  tone: Tone;
}) {
  const drawLinks = (className: string) =>
    pages.map((page) => (
      <PageLink
        aria-current={page.href === current ? "page" : undefined}
        className={className}
        href={page.href}
        key={page.href}
      >
        {page.label}
      </PageLink>
    ));

  return (
    <SiteTop tone={tone}>
      <div className="st-wrap st-top-row">
        {home}
        <nav aria-label={label} className="st-nav">
          {drawLinks("st-nav-word")}
        </nav>
        <div className="st-acts">
          {login}
          <SiteSheet closeLabel={closeLabel} label={label} logo={home}>
            <nav aria-label={label} className="st-sheet-nav st-wrap">
              {drawLinks("st-acc st-acc-link")}
            </nav>
          </SiteSheet>
        </div>
      </div>
    </SiteTop>
  );
}
