/* oxlint-disable no-magic-numbers -- Where a poster's pieces lie, in the design's pixels. */
import { Cast } from "@/components/marketing/poster-art";
import { getNotFoundWords } from "@zoonk/learner-web/components/learn/not-found-words";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";

/** Non-breaking hyphens keep the example code on one line. */
const EXAMPLE_LINK = "zoonk.com/c/K7QF\u20112M9X\u2011HD4P";

/**
 * The same for a mistyped code and for a deleted account: the link no longer proves anything. It
 * stays on the page instead of `notFound()`, which would swap in the site's generic message.
 */
export async function CertificateNotFound() {
  const [t, { home }, locale] = await Promise.all([
    getExtracted(),
    getNotFoundWords(),
    getAppLocale(),
  ]);

  return (
    <Field clip first tone="sky">
      <div className="st-wrap st-beside st-lost">
        <div className="st-words">
          <Headline as="h1">{t("We couldn’t find this certificate")}</Headline>
          <p className="st-lead">
            {t("Check the link. It ends in a code like {example}.", { example: EXAMPLE_LINK })}
          </p>
          <p className="st-lost-ways">
            {/* A full load of the home page also resets whatever broke the route. */}
            <a className="st-button st-card" href={getPathname({ href: "/", locale })}>
              {home}
            </a>
          </p>
        </div>
        <Scene height={700} phone={420}>
          <Cast at={[90, 110, 480, 5]} name="zu-think" phone={[70, 40, 260, 5]} />
        </Scene>
      </div>
    </Field>
  );
}
