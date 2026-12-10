import { DemoHost } from "@/components/demo/demo-host";
import { DemoLesson } from "@/components/demo/demo-lesson";
import { DemoMockResult, DemoPlan } from "@/components/demo/demo-screens";
import { type DemoStory, getDemoStory } from "@/components/demo/demo-stories";
import { getMarketingName } from "@/components/marketing/marketing-names";
import { getAppLocale } from "@/i18n/locale";
import { DEMO_SCREENS, DEMO_SCREEN_IDS, isDemoScreen } from "@/lib/public/demo-screens";
import { getMarketingHref } from "@/lib/public/marketing-pages";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/demo/[screen]">;

/** One static page per screen, so an unknown one is a real 404 and nothing here runs per visit. */
export const ensureStatic = "navigation";

export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return DEMO_SCREEN_IDS.map((screen) => ({ screen }));
}

/** An example of the product, not a page to find: kept out of search and the sitemap. */
export const metadata: Metadata = { robots: { follow: false, index: false } };

function DemoContent({
  back,
  language,
  story,
}: {
  back: string;
  language: string;
  story: DemoStory;
}) {
  if (story.kind === "lesson") {
    return (
      <DemoLesson answered={story.answered} back={back} language={language} lesson={story.lesson} />
    );
  }

  return story.kind === "mock" ? (
    <DemoMockResult mock={story.mock} />
  ) : (
    <DemoPlan today={story.today} />
  );
}

export default async function Demo({ params }: Props) {
  const { screen } = await params;

  if (!isDemoScreen(screen)) {
    notFound();
  }

  const { origin } = DEMO_SCREENS[screen];

  const [t, locale, story, page] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getDemoStory(screen),
    getMarketingName(origin),
  ]);

  const back = getMarketingHref(origin);

  return (
    <DemoHost
      back={back}
      backLabel={t({
        description:
          "Read aloud for the ✕ that leaves an example of the app and goes back to the page {page}.",
        message: "Back to {page}",
        values: { page: page.name },
      })}
      fullScreen={story.kind === "lesson"}
      heading={story.kind === "lesson" ? story.lesson.title : undefined}
    >
      <DemoContent back={back} language={locale} story={story} />
    </DemoHost>
  );
}
