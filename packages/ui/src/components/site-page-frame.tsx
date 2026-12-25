import { Field, Headline, type Tone } from "@zoonk/ui/components/poster-field";
import { type ComponentType, type ReactNode } from "react";

/** A public page: its header, what it says and its footer, which stays at the screen's foot. */
export function SitePageFrame({
  children,
  footer,
  header,
}: {
  children: ReactNode;
  footer: ReactNode;
  header: ReactNode;
}) {
  return (
    <div className="st flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
      {header}
      <main className="flex-1">{children}</main>
      {footer}
    </div>
  );
}

/** An address that leads nowhere: one field under the header, with its words and a way out. */
export function SiteNotFound({
  header: Header,
  home,
  link: PageLink,
  title,
}: {
  header: ComponentType<{ tone: Tone }>;
  /** What the button that leads to the site's first page says. */
  home: string;
  link: ComponentType<{ children: ReactNode; className: string; href: "/" }>;
  title: string;
}) {
  return (
    <div className="st flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
      <Header tone="blue" />
      <Field className="flex-1" first tone="blue">
        <main className="st-wrap st-room">
          <Headline as="h1" size="hero">
            {title}
          </Headline>
          <PageLink className="st-button mt-10" href="/">
            {home}
          </PageLink>
        </main>
      </Field>
    </div>
  );
}
