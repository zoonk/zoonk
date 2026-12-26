import { Headline, em } from "@zoonk/ui/components/poster-field";
import { useExtracted } from "next-intl";
import { BikesPage, RobotsPage } from "./brand-pages";
import { ShareCard } from "./share-card";
import { SharePhone } from "./share-phone";

/** What a shared link to the companies' site shows: its headline beside two of its pages. */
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
      <Headline as="p" className="absolute bottom-14 left-16 w-[500px] text-[84px]!">
        {t.rich({
          description:
            "The companies' site's headline: what a company does, then what it gets, a place where its customers learn. <em> marks the part on its own line.",
          message: "Type your website. <em>Get your academy.</em>",
          values: { em },
        })}
      </Headline>
      <SharePhone className="top-20 right-68 -rotate-6">
        <RobotsPage />
      </SharePhone>
      <SharePhone className="top-40 -right-24 rotate-6">
        <BikesPage />
      </SharePhone>
    </ShareCard>
  );
}
