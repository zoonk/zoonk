import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { SiteFrame } from "@zoonk/ui/components/site-frame";
import { type HomeLink } from "@zoonk/ui/components/site-menu";
import { type ReactNode } from "react";

/** `header` wears this page's blue. */
export function SiteNotFound({
  header,
  home,
  link: Link,
  title,
}: {
  header: ReactNode;
  home: string;
  link: HomeLink;
  title: string;
}) {
  return (
    <SiteFrame>
      {header}
      <Field className="flex-1" first tone="blue">
        <main className="st-wrap st-room">
          <Headline as="h1" size="hero">
            {title}
          </Headline>
          <Link className="st-button mt-10" href="/">
            {home}
          </Link>
        </main>
      </Field>
    </SiteFrame>
  );
}
