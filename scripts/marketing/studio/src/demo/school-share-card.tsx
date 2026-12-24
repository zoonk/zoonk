import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { useExtracted } from "next-intl";
import { SharePhone } from "./share-phone";

/** A screen of the app in a window as wide as a phone, since the app lays itself out by its window. */
function AppScreen({ name }: { name: string }) {
  const locale = useAppLocale();
  // oxlint-disable-next-line react/iframe-missing-sandbox -- The studio's own page, whose fonts a sandbox would keep out.
  return <iframe className="size-full" src={`/${locale}/demo/${name}`} title={name} />;
}

/** What a shared link to the schools' site shows: its headline beside two of its screens. */
export function SchoolShareCard() {
  const t = useExtracted("schoolDemo");

  return (
    <div className="st h-[630px] w-[1200px] overflow-hidden" data-slot="demo-content">
      <Field clip first style={{ height: 630, marginTop: 0, paddingTop: 0 }} tone="blue">
        <span className="st-logo absolute top-14 left-16 gap-3 text-2xl font-semibold tracking-tight">
          <SiteLogo />
          {t({
            description:
              "Beside Zoonk's logo, which stands for the name: together they read “Zoonk for schools”.",
            message: "for schools",
          })}
        </span>
        <Headline as="p" className="absolute bottom-14 left-16 w-[520px] text-[84px]!">
          {t.rich({
            description:
              "The schools' site's headline: what a school does with it. <em> marks the part on its own line.",
            message: "Teach every class. <em>Know every student.</em>",
            values: { em },
          })}
        </Headline>
        <SharePhone className="top-20 right-60 -rotate-6">
          <AppScreen name="school-attendance" />
        </SharePhone>
        <SharePhone className="top-40 -right-32 rotate-6">
          <AppScreen name="school-code-us" />
        </SharePhone>
      </Field>
    </div>
  );
}
