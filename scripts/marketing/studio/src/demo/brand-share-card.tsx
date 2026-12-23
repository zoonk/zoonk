import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { BikesPage, RobotsPage } from "./brand-pages";

function Phone({ children, className }: { children: ReactNode; className: string }) {
  return (
    <div
      className={`absolute h-[780px] w-[360px] overflow-hidden rounded-[32px] shadow-2xl ${className}`}
    >
      {children}
    </div>
  );
}

/** What a shared link to the companies' site shows: its headline beside two of its pages. */
export function BrandShareCard() {
  const t = useExtracted("brandDemo");

  return (
    <div className="st h-[630px] w-[1200px] overflow-hidden" data-slot="demo-content">
      <Field clip first style={{ height: 630, marginTop: 0, paddingTop: 0 }} tone="blue">
        <span className="st-logo absolute top-14 left-16 gap-3 text-2xl font-semibold tracking-tight">
          <SiteLogo />
          {t({
            description:
              "Beside Zoonk's logo, which stands for the name: together they read “Zoonk for brands”, our service for companies.",
            message: "for brands",
          })}
        </span>
        <Headline as="p" className="absolute bottom-14 left-16 w-[500px] text-[84px]!">
          {t.rich({
            description:
              "The companies' site's headline: what a company does, then what it gets, a place where its customers learn. <em> marks the part on its own line.",
            message: "Type your website. <em>Get your academy.</em>",
            values: { em },
          })}
        </Headline>
        <Phone className="top-20 right-68 -rotate-6">
          <RobotsPage />
        </Phone>
        <Phone className="top-40 -right-24 rotate-6">
          <BikesPage />
        </Phone>
      </Field>
    </div>
  );
}
