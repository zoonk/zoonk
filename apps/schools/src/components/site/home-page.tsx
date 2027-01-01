import { HomeCountries } from "@/components/site/home-countries";
import { AttendanceIdea, CardsIdea, CodeIdea, PaperIdea } from "@/components/site/home-ideas";
import { DataIdea, PrincipalIdea } from "@/components/site/home-school-ideas";
import { LanguageIdea } from "@/components/site/language-idea";
import { LessonIdea } from "@/components/site/lesson-idea";
import { Cast, Piece } from "@/components/site/pieces";
import { Prices } from "@/components/site/prices";
import { SchoolBox } from "@/components/site/school-box";
import { SitePage } from "@/components/site/site-page";
import { getPageMetadata } from "@/lib/page-metadata";
import { JsonLd, siteJsonLd } from "@zoonk/ui/components/json-ld";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { SCHOOLS_URL } from "@zoonk/utils/url";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function getHomeMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The schools' site in search results: what it is and what a school gets.",
      message:
        "Lesson plans and worksheets for your official curriculum, attendance, tests, grades, report cards and messages to families, in one place.",
    }),
    href: "/",
    title: {
      absolute: t({
        description: "The schools' site's title in search results and the browser tab.",
        message: "Zoonk for Schools: lesson plans, attendance and grades",
      }),
    },
  });
}

/** What a teacher opens in the morning: one class, and one button. */
async function HeroScene() {
  const t = await getExtracted();

  return (
    <Scene height={760} phone={500}>
      <Piece
        alt={t({
          description: "Describes a picture for people who can't see it.",
          message: "A teacher’s morning: the class that’s on now, and a button to start it.",
        })}
        at={[80, 50, 440, 3]}
        cut={550}
        eager
        name="teacher"
        phone={[40, 20, 310, 3]}
      />
      <Cast at={[430, 540, 170, 6]} eager layer={4} name="zu-cheer" phone={[286, 410, 88, 6]} />
    </Scene>
  );
}

export async function HomePage({ currency }: { currency: string }) {
  const t = await getExtracted();

  return (
    <SitePage tone="blue">
      <JsonLd items={[siteJsonLd({ name: "Zoonk for Schools", url: SCHOOLS_URL })]} />
      <SplitHero
        lead={t({
          description: "Under the headline of the schools' site: what the product does.",
          message:
            "Zoonk prepares each lesson from your curriculum, grades paper tests with a phone, and keeps attendance, grades and families in one place.",
        })}
        scene={<HeroScene />}
        title={t.rich({
          description:
            "The schools' site's headline: what teachers spend most time on is done for them: planning a class and grading. <em> marks the part on its own line.",
          message: "Lessons ready. <em>Tests graded.</em>",
          values: { em },
        })}
        tone="blue"
      >
        <SchoolBox id="school" />
      </SplitHero>
      <LessonIdea tone="sky" />
      <CodeIdea />
      <CardsIdea />
      <AttendanceIdea />
      <PaperIdea />
      <LanguageIdea tone="mint" />
      <PrincipalIdea />
      <HomeCountries />
      <DataIdea />
      <Prices currency={currency} />
    </SitePage>
  );
}
