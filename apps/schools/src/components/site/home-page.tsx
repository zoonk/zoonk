import { HomeCountries } from "@/components/site/home-countries";
import { AttendanceIdea, CardsIdea, CodeIdea, PaperIdea } from "@/components/site/home-ideas";
import {
  DataIdea,
  FamiliesIdea,
  ListIdea,
  PrincipalIdea,
} from "@/components/site/home-school-ideas";
import { LessonIdea } from "@/components/site/lesson-idea";
import { Cast, Piece } from "@/components/site/pieces";
import { Prices } from "@/components/site/prices";
import { SchoolBox } from "@/components/site/school-box";
import { SitePage } from "@/components/site/site-page";
import { RecordIdea } from "@/components/site/work-ideas";
import { getPageMetadata } from "@/lib/page-metadata";
import { type PriceCurrency } from "@zoonk/core/schools/billing/prices";
import { JsonLd, siteJsonLd } from "@zoonk/ui/components/json-ld";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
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

function HeroPieces() {
  return (
    <Scene height={940} phone={330} width={1440}>
      <Piece at={[-90, 200, 300, -9]} eager name="plan" phone={[-70, 40, 190, -9]} />
      <Piece at={[1230, 180, 300, 9]} eager name="results" phone={[270, 30, 190, 9]} />
      <Cast at={[236, 640, 190, -6]} eager layer={5} name="zu-cheer" phone={[128, 60, 140, 0]} />
    </Scene>
  );
}

export async function HomePage({ currency }: { currency: PriceCurrency }) {
  const t = await getExtracted();

  return (
    <SitePage tone="blue">
      <JsonLd items={[siteJsonLd({ name: "Zoonk for Schools", url: SCHOOLS_URL })]} />
      <CenterHero
        behind={<HeroPieces />}
        foot={260}
        height={960}
        lead={t({
          description: "Under the headline of the schools' site: what the product does.",
          message:
            "Zoonk prepares each class from your curriculum, grades paper tests with a phone, and keeps attendance, grades and families in one place.",
        })}
        title={t.rich({
          description:
            "The schools' site's headline: what teachers spend most time on is done for them: planning a class and grading. <em> marks the part on its own line.",
          message: "Lessons ready. <em>Tests graded.</em>",
          values: { em },
        })}
        tone="blue"
      >
        <SchoolBox id="school" />
      </CenterHero>
      <LessonIdea tone="sky" />
      <CodeIdea />
      <CardsIdea />
      <AttendanceIdea />
      <PaperIdea />
      <RecordIdea tone="paper" />
      <FamiliesIdea />
      <PrincipalIdea />
      <ListIdea flip tone="peach" />
      <HomeCountries />
      <DataIdea />
      <Prices currency={currency} />
    </SitePage>
  );
}
