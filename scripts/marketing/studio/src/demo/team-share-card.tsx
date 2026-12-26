import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { em } from "@zoonk/ui/components/poster-field";
import { useExtracted } from "next-intl";
import { ShareCard } from "./share-card";
import { SharePhoneScreen } from "./share-phone";

export function TeamShareCard() {
  const t = useExtracted("teamDemo");
  const locale = useAppLocale();

  return (
    <ShareCard
      headline={t.rich({
        description:
          "The teams' site's headline: a company trains its people on any subject. <em> marks the part on its own line.",
        message: "Train your team <em>on anything.</em>",
        values: { em },
      })}
      headlineClassName="w-[540px]"
      service={t({
        description:
          "Beside Zoonk's logo, which stands for the name: together they read “Zoonk for teams”, our service for training a company's people.",
        message: "for teams",
      })}
    >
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
    </ShareCard>
  );
}
