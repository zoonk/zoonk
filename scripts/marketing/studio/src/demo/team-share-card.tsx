import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { useExtracted } from "next-intl";
import { SharePhoneScreen } from "./share-phone";

/** What a shared link to the teams' site shows: its headline beside two of its screens. */
export function TeamShareCard() {
  const t = useExtracted("teamDemo");
  const locale = useAppLocale();

  return (
    <div className="st h-[630px] w-[1200px] overflow-hidden" data-slot="demo-content">
      <Field clip first style={{ height: 630, marginTop: 0, paddingTop: 0 }} tone="blue">
        <span className="st-logo absolute top-14 left-16 gap-3 text-2xl font-semibold tracking-tight">
          <SiteLogo />
          {t({
            description:
              "Beside Zoonk's logo, which stands for the name: together they read “Zoonk for teams”, our service for training a company's people.",
            message: "for teams",
          })}
        </span>
        <Headline as="p" className="absolute bottom-14 left-16 w-[540px] text-[84px]!">
          {t.rich({
            description:
              "The teams' site's headline: a company trains its people on any subject. <em> marks the part on its own line.",
            message: "Train your team <em>on anything.</em>",
            values: { em },
          })}
        </Headline>
        <SharePhoneScreen
          className="top-20 right-68 -rotate-6"
          locale={locale}
          screen="team-zoonk-courses"
        />
        <SharePhoneScreen
          className="top-40 -right-24 rotate-6"
          locale={locale}
          screen="team-first-day"
        />
      </Field>
    </div>
  );
}
