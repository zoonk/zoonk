import { Piece } from "@/components/pieces";
import {
  ColleagueIdea,
  CustomerIdea,
  MomentIdea,
  SalesIdea,
  TomorrowIdea,
} from "@/components/practice-ideas";
import { SitePage } from "@/components/site-page";
import { getPageMetadata } from "@/lib/page-metadata";
import { getStartHref } from "@/lib/start-path";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";

export async function getPracticeMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The page about practice calls, in search results.",
      message:
        "Your team practices the difficult calls first: support, sales and hard talks, with an AI that hides things and can hang up. Nobody else hears it.",
    }),
    href: "/practice",
    title: t({
      description:
        "The practice page's title in search results: phone calls people practice with an AI.",
      message: "Practice calls for support and sales",
    }),
  });
}

/** Practice, for whoever has to pick up the phone. */
export function PracticePage({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();
  const locale = useAppLocale();

  const need = t({
    description: "Ends the sentence “Our team needs …”, in the box and as an example to press.",
    message: "to calm angry customers",
  });

  return (
    <SitePage currency={currency} path="/practice" tone="violet">
      <SplitHero
        clip
        scene={
          <Scene height={780} phone={470}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "A practice call with a customer.",
              })}
              at={[150, 50, 380, 4]}
              eager
              name="call"
              phone={[70, 20, 250, 4]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "On the page about practice calls: people practice a difficult phone call with an AI before the real one. <em> marks the part on its own line.",
          message: "The hard call, <em>before the hard call.</em>",
          values: { em },
        })}
        tone="violet"
        lead={t({
          description: "Under “The hard call, before the hard call.”",
          message:
            "Support, sales, or a hard talk with someone on the team. They practice with an AI that hides things and can hang up. Nobody else hears it.",
        })}
      >
        <a className="st-button teams-start" href={getStartHref({ locale, need })}>
          {t({
            description:
              "The button that opens a practice chat with an AI customer who’s angry, before any account.",
            message: "Answer a customer now",
          })}
        </a>
      </SplitHero>
      <MomentIdea />
      <SalesIdea />
      <CustomerIdea />
      <TomorrowIdea />
      <ColleagueIdea />
    </SitePage>
  );
}
