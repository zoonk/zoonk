import { getFirstPlace } from "@/lib/first-price-place";
import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { PRICES } from "@zoonk/core/schools/billing/prices";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { SiteBar, SiteBarField, SiteBarSubmit } from "@zoonk/ui/components/site-bar";
import { getExtracted } from "next-intl/server";
import { formatPlacePrice } from "./place-price";

/** The public pages' one action: a plain form, so it works before any script loads. */
export async function SchoolBox({ id }: { id: string }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const { currency, school } = PRICES[getFirstPlace(locale)];

  return (
    <div className="st-start">
      <SiteBar action={getPathname({ href: NEW_SCHOOL_PATH, locale })} method="get">
        <SiteBarField
          enterKeyHint="go"
          id={id}
          label={t({
            description:
              "Starts the sentence a visitor finishes in the box with their school's name: “Our school is Riverbend”.",
            message: "Our school is",
          })}
          name="name"
          placeholder={t({
            description: "An example in an empty box: the name of a made-up school.",
            message: "Riverbend School",
          })}
          spellCheck={false}
        />
        <SiteBarSubmit>
          {t({
            description: "The button that starts setting up the school whose name was typed.",
            message: "Open it",
          })}
        </SiteBarSubmit>
      </SiteBar>
      <p className="st-note text-balance">
        {t({
          description:
            "Under the box where a visitor types their school's name. {price} is the lowest price, such as $8.",
          message: "See it with your own curriculum. From {price} a student, a year.",
          values: { price: formatPlacePrice({ amount: school, currency, locale }) },
        })}
      </p>
    </div>
  );
}
