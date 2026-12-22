import { Cast } from "@/components/marketing/poster-art";
import { getNotFoundWords } from "@zoonk/learner-web/components/learn/not-found-words";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, type Tone, em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
/* oxlint-disable no-magic-numbers -- Where a poster's pieces lie, in the design's pixels. */
import { PublicPage } from "./public-page";
import "./public-site.css";

/** The first field of a public address that leads nowhere: the Trickster has the page, and a way out. */
export async function NotFoundField({ tone = "violet" }: { tone?: Tone }) {
  const [t, words, locale] = await Promise.all([
    getExtracted("marketing"),
    getNotFoundWords(),
    getAppLocale(),
  ]);

  // A full load also resets whatever broke the route. The signed-in look is set before the first
  // paint, so a learner is offered Today and a visitor the home page.
  return (
    <Field clip first tone={tone}>
      <div className="st-wrap st-beside st-lost">
        <div className="st-words">
          <Headline as="h1">
            {t.rich({
              description:
                "The heading of a page that doesn't exist, beside a picture of the Trickster, the app's masked villain. <em> marks the part on its own line.",
              message: "The Trickster <em>took this page.</em>",
              values: { em },
            })}
          </Headline>
          <p className="st-lead">{words.description}</p>
          <p className="st-lost-ways">
            <a
              className="st-button st-card st-visitor-only"
              href={getPathname({ href: "/", locale })}
            >
              {words.home}
            </a>
            <a
              className="st-button st-card st-learner-only"
              href={getPathname({ href: "/today", locale })}
            >
              {words.today}
            </a>
          </p>
        </div>
        <Scene height={760} phone={440}>
          <Cast at={[20, 60, 620, 4]} name="trickster-smug" phone={[30, 20, 350, 4]} />
        </Scene>
      </div>
    </Field>
  );
}

export function PublicNotFound() {
  return (
    <PublicPage className="flex flex-col" menus={false} tone="violet">
      <NotFoundField />
    </PublicPage>
  );
}
