import { HomeCountries } from "@/components/site/home-countries";
import { AttendanceIdea, CardsIdea, CodeIdea, PaperIdea } from "@/components/site/home-ideas";
import {
  DataIdea,
  FamiliesIdea,
  ListIdea,
  PrincipalIdea,
} from "@/components/site/home-school-ideas";
import { Cast, Piece } from "@/components/site/pieces";
import { Prices } from "@/components/site/prices";
import { SchoolBox } from "@/components/site/school-box";
import { SitePage } from "@/components/site/site-page";
import { RecordIdea } from "@/components/site/work-ideas";
import { getPageMetadata } from "@/lib/page-metadata";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { SCHOOLS_URL, SITE_URL } from "@zoonk/utils/url";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export const ensureStatic = "navigation";

const SITE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Zoonk for Schools",
  publisher: { "@type": "Organization", name: "Zoonk", url: `${SITE_URL}/` },
  url: `${SCHOOLS_URL}/`,
};

export async function generateMetadata(): Promise<Metadata> {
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
      <Piece at={[-90, 200, 300, -9]} eager name="student" phone={[-70, 40, 190, -9]} />
      <Piece at={[1230, 180, 300, 9]} eager name="plan" phone={[270, 30, 190, 9]} />
      <Cast at={[236, 640, 190, -6]} eager layer={5} name="zu-cheer" phone={[128, 60, 140, 0]} />
    </Scene>
  );
}

export default async function HomePage() {
  const t = await getExtracted();

  return (
    <SitePage tone="blue">
      <JsonLd items={[SITE_JSON_LD]} />
      <CenterHero
        behind={<HeroPieces />}
        foot={260}
        height={900}
        title={t.rich({
          description:
            "The schools' site's headline: what a school does with it. <em> marks the part on its own line.",
          message: "Teach every class. <em>Know every student.</em>",
          values: { em },
        })}
        tone="blue"
      >
        <SchoolBox id="school" />
      </CenterHero>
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
      <Prices />
    </SitePage>
  );
}
