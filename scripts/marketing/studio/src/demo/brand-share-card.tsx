import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { useExtracted } from "next-intl";

/** A lesson as a phone draws it, which a page this wide wouldn't. */
function Phone({ className, screen }: { className: string; screen: string }) {
  return (
    // oxlint-disable-next-line react/iframe-missing-sandbox -- One of the studio's own pages.
    <iframe
      className={`absolute h-[780px] w-[360px] rounded-[32px] shadow-2xl ${className}`}
      src={`/${useAppLocale()}/demo/${screen}`}
      title={screen}
    />
  );
}

/** What a shared link to the companies' site shows: its headline beside two lessons. */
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
              "The companies' site's headline: what a company gets to do, show its product doing its job. <em> marks the part on its own line.",
            message: "Show your product <em>working.</em>",
            values: { em },
          })}
        </Headline>
        <Phone className="top-20 right-76 -rotate-6" screen="brand-fresh-bag" />
        <Phone className="top-10 -right-3 rotate-4" screen="brand-reminders" />
      </Field>
    </div>
  );
}
