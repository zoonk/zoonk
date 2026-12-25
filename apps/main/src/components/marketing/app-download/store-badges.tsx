import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { APP_STORE_URL, GOOGLE_PLAY_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";

type Size = { height: number; width: number };

/** Apple's artwork is as wide as its words in each language. */
const APP_STORE_WIDTHS: Readonly<Record<SupportedLocale, number>> = {
  de: 120,
  en: 120,
  es: 120,
  fr: 127,
  it: 120,
  ja: 109,
  ko: 130,
  pl: 120,
  pt: 120,
  tr: 151,
};

const APP_STORE_HEIGHT = 40;
const GOOGLE_PLAY_SIZE: Size = { height: 192, width: 646 };

function Badge({
  className,
  href,
  label,
  src,
  ...size
}: Size & { className: string; href: string; label: string; src: string }) {
  return (
    <a className={className} href={href}>
      {/* oxlint-disable-next-line next/no-img-element -- The stores' artwork, used as they give it. */}
      <img alt="" src={src} {...size} />
      <span className="sr-only">{label}</span>
    </a>
  );
}

/**
 * The stores' own badges, in the visitor's language: Apple's comes first and neither is redrawn, as
 * both stores ask. A phone gets only the one it can use.
 */
export async function StoreBadges() {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);

  return (
    <div className="st-stores">
      <Badge
        className="on-android:hidden"
        height={APP_STORE_HEIGHT}
        href={APP_STORE_URL}
        label={t("Download on the App Store")}
        src={`/marketing/badges/app-store-${locale}.svg`}
        width={APP_STORE_WIDTHS[locale]}
      />
      <Badge
        className="on-ios:hidden"
        href={GOOGLE_PLAY_URL}
        label={t("Get it on Google Play")}
        src={`/marketing/badges/google-play-${locale}.webp`}
        {...GOOGLE_PLAY_SIZE}
      />
    </div>
  );
}
