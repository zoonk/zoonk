import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Headline, em } from "@zoonk/ui/components/poster-field";
import { useExtracted } from "next-intl";
import { ShareCard } from "./share-card";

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

export function BrandShareCard() {
  const t = useExtracted("brandDemo");

  return (
    <ShareCard
      site={t({
        description:
          "Beside Zoonk's logo, which stands for the name: together they read “Zoonk for brands”, our service for companies.",
        message: "for brands",
      })}
    >
      <Headline
        as="p"
        className="absolute bottom-14 left-16 w-[500px] text-[calc(84px*var(--fit))]!"
      >
        {t.rich({
          description:
            "The companies' site's headline: what a company gets to do, show its product doing its job. <em> marks the part on its own line.",
          message: "Show your product <em>working.</em>",
          values: { em },
        })}
      </Headline>
      <Phone className="top-20 right-76 -rotate-6" screen="brand-fresh-bag" />
      <Phone className="top-10 -right-3 rotate-4" screen="brand-reminders" />
    </ShareCard>
  );
}
