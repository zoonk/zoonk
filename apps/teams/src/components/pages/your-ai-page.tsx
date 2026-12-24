import { Piece } from "@/components/pieces";
import { SitePage } from "@/components/site-page";
import { getPageMetadata } from "@/lib/page-metadata";
import { DOCS_PATH } from "@/lib/site-paths";
import { getStartHref } from "@/lib/start-path";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { ChevronRightIcon } from "lucide-react";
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
      message:
        "“Read last month’s tickets and make three conversations to practice out of what went wrong.”",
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
              message: "A course an AI wrote, read whole and waiting for a yes.",
            })}
            at={[120, 50, 350, 4]}
            name="approve"
            phone={[72, 16, 250, 4]}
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
  const locale = useAppLocale();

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
            "Connect Claude, ChatGPT, Grok, Muse or Antigravity to Zoonk once. It writes the course from your documents, and you approve it.",
        })}
      >
        <div className="teams-starts">
          <a className="st-button teams-start" href={getStartHref({ locale })}>
            {t({
              description: "The button on the prices card. It starts before any account or card.",
              message: "Start free",
            })}
          </a>
          <Link className="st-more" href={DOCS_PATH}>
            {t({
              description:
                "A quiet link beside “Start free”: leads to the guides for connecting an AI assistant the company already has.",
              message: "How to connect it",
            })}
            <ChevronRightIcon aria-hidden="true" />
          </Link>
        </div>
      </SplitHero>
      <AskField />
      <ApproveIdea />
    </SitePage>
  );
}
