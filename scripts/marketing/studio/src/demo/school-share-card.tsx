import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { em } from "@zoonk/ui/components/poster-field";
import { useExtracted } from "next-intl";
import { ShareCard } from "./share-card";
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
    <ShareCard
      headline={t.rich({
        description:
          "The schools' site's headline: what a school does with it. <em> marks the part on its own line.",
        message: "Lessons ready. <em>Tests graded.</em>",
        values: { em },
      })}
      headlineClassName="w-[520px]"
      service={t({
        description:
          "Beside Zoonk's logo, which stands for the name: together they read “Zoonk for schools”.",
        message: "for schools",
      })}
    >
      <SharePhone className="top-20 right-60 -rotate-6">
        <AppScreen name="school-teacher" />
      </SharePhone>
      <SharePhone className="top-40 -right-32 rotate-6">
        <AppScreen name="school-code-us" />
      </SharePhone>
    </ShareCard>
  );
}
