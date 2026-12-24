import {
  CallIdea,
  FileIdea,
  FirstDayIdea,
  RequiredIdea,
  SeenIdea,
  SubjectIdea,
} from "@/components/home-ideas";
import { HomeQuestions } from "@/components/home-questions";
import { Piece } from "@/components/pieces";
import { Prices } from "@/components/prices";
import { SitePage } from "@/components/site-page";
import { TeamBox } from "@/components/team-box";
import { getPageMetadata } from "@/lib/page-metadata";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { SITE_URL, TEAMS_URL } from "@zoonk/utils/url";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";

const SITE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Zoonk for Teams",
  publisher: { "@type": "Organization", name: "Zoonk", url: `${SITE_URL}/` },
  url: `${TEAMS_URL}/`,
};

export async function getHomeMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The teams' site in search results: what it is and what a company gets.",
      message:
        "Training for your team on any subject, the courses the law asks for already written, and practice calls with an AI. See who finished. Start free.",
    }),
    href: "/",
    title: {
      absolute: t({
        description: "The teams' site's title in search results and the browser tab.",
        message: "Zoonk for Teams: employee training on any subject",
      }),
    },
  });
}

function HeroPieces() {
  return (
    <Scene height={960} phone={330} width={1440}>
      <Piece
        at={[-84, 118, 300, -9]}
        cut={630}
        eager
        name="zoonkCourses"
        phone={[-70, 40, 190, -9]}
      />
      <Piece at={[-46, 520, 300, 6]} cut={690} eager layer={3} name="library" phone={null} />
      <Piece at={[1222, 112, 300, 9]} eager name="call" phone={[270, 30, 190, 9]} />
      <Piece at={[1190, 530, 300, -6]} cut={490} eager layer={3} name="firstDay" phone={null} />
    </Scene>
  );
}

/** What teams ask for, each an end to “Our team needs …”. */
function useNeeds(): string[] {
  const t = useExtracted();

  return [
    t({
      description: "Ends the sentence “Our team needs …”, in the box and as an example to press.",
      message: "harassment training",
    }),
    t({
      description: "Ends the sentence “Our team needs …”, in the box and as an example to press.",
      message: "better Excel",
    }),
    t({
      description: "Ends the sentence “Our team needs …”, in the box and as an example to press.",
      message: "to calm angry customers",
    }),
    t({
      description:
        "Ends the sentence “Our team needs …”, in the box and as an example to press: the English language.",
      message: "English",
    }),
    t({
      description:
        "Ends the sentence “Our team needs …”, in the box and as an example to press: people have to learn the policy.",
      message: "our refund policy",
    }),
    t({
      description:
        "Ends the sentence “Our team needs …”, in the box and as an example to press: what someone new does in their first week.",
      message: "a first-week plan",
    }),
  ];
}

export function HomePage({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();

  return (
    <SitePage currency={currency} path="/" tone="blue">
      <JsonLd items={[SITE_JSON_LD]} />
      <CenterHero
        behind={<HeroPieces />}
        foot={210}
        height={850}
        title={t.rich({
          description:
            "The teams' site's headline: a company trains its people on any subject. <em> marks the part on its own line.",
          message: "Train your team <em>on anything.</em>",
          values: { em },
        })}
        tone="blue"
      >
        <TeamBox currency={currency} examples={useNeeds()} id="need" placeholder="…" />
      </CenterHero>
      <SubjectIdea />
      <RequiredIdea />
      <CallIdea />
      <FileIdea />
      <FirstDayIdea />
      <SeenIdea />
      <Prices currency={currency} />
      <HomeQuestions currency={currency} />
    </SitePage>
  );
}
