import { Piece } from "@/components/pieces";
import { SitePage } from "@/components/site-page";
import { getPageMetadata } from "@/lib/page-metadata";
import { getStartHref } from "@/lib/start-path";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";

export async function getYourAiMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The page about using the AI a company already has, in search results.",
      message:
        "Connect Claude, ChatGPT, Grok, Muse or Antigravity to Zoonk. It writes courses for your team from your documents, and nobody gets one until you approve it.",
    }),
    href: "/your-ai",
    title: t({
      description:
        "The title in search results of the page about asking Claude, ChatGPT and others for a course.",
      message: "Courses from your own AI",
    }),
  });
}

function AskField() {
  const t = useExtracted();

  const asks = [
    t({
      description: "An example of what someone writes to their company's AI assistant, in quotes.",
      message:
        "“Turn our return policy into a short course for Support, with a practice call at the end.”",
    }),
    t({
      description: "An example of what someone writes to their company's AI assistant, in quotes.",
      message: "“Read last month’s tickets and make three situations out of what went wrong.”",
    }),
    t({
      description: "An example of what someone writes to their company's AI assistant, in quotes.",
      message: "“Which teams still need the card payments course? Write the reminder.”",
    }),
  ];

  return (
    <Field tone="paper">
      <div className="st-wrap st-room">
        <Headline size="small">{t("Ask it something like")}</Headline>
        <ul className="teams-asks">
          {asks.map((ask) => (
            <li key={ask}>{ask}</li>
          ))}
        </ul>
      </div>
    </Field>
  );
}

function ApproveIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the page about using your own AI: it writes a course, and a person approves it. <em> marks the part on its own line.",
        message: "It writes. <em>You say yes.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “It writes. You say yes.”",
        message:
          "Your AI can write and suggest. It can’t publish, give a course to anyone or see a name until one of you says so.",
      })}
      scene={
        <Scene height={820} phone={560}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A course waiting for approval.",
            })}
            at={[110, 60, 380, 4]}
            cut={620}
            name="approve"
            phone={[50, 20, 290, 4]}
          />
        </Scene>
      }
      tone="peach"
    />
  );
}

/** For whoever already works inside an AI tool. */
export function YourAiPage({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();

  return (
    <SitePage currency={currency} path="/your-ai" tone="blue">
      <SplitHero
        clip
        scene={
          <Scene height={780} phone={470}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "Asking an AI assistant for a course.",
              })}
              at={[150, 50, 380, 4]}
              cut={620}
              eager
              name="ownAi"
              phone={[70, 20, 250, 4]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "On the page about using your own AI: a company asks for a course from Claude, ChatGPT or another assistant it already has. <em> marks the part on its own line.",
          message: "Ask the AI you <em>already use.</em>",
          values: { em },
        })}
        tone="blue"
        lead={t({
          description: "Under “Ask the AI you already use.” Keep the names of the AI tools.",
          message:
            "Connect Claude, ChatGPT, Grok, Muse or Antigravity once. It writes the course from your documents, and you approve it.",
        })}
      >
        <a className="st-button teams-start" href={getStartHref({ locale: useAppLocale() })}>
          {t({
            description:
              "The button that starts connecting an AI assistant the company already has.",
            message: "Connect your AI",
          })}
        </a>
      </SplitHero>
      <AskField />
      <ApproveIdea />
    </SitePage>
  );
}
