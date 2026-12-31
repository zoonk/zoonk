import { Piece } from "@/components/pieces";
import { Questions } from "@/components/questions";
import { SitePage } from "@/components/site-page";
import { getPageMetadata } from "@/lib/page-metadata";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import {
  COMPANY_SEES,
  type CompanySees,
  ONLY_PERSON_SEES,
  type OnlyPersonSees,
} from "@zoonk/core/teams/what-company-sees";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { EyeIcon, EyeOffIcon, type LucideIcon } from "lucide-react";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";

export async function getPrivacyMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The page about who sees what, in search results.",
      message:
        "What a company sees when its team learns here: who finished and who passed. Wrong answers and everything said in practice stay with each person.",
    }),
    href: "/privacy",
    title: t({
      description:
        "In the footer: leads to the page that says what a company sees about each person, and what only the person sees.",
      message: "Who sees what",
    }),
  });
}

function Side({
  icon: Icon,
  lines,
  title,
}: {
  icon: LucideIcon;
  lines: readonly string[];
  title: string;
}) {
  return (
    <section>
      <Headline size="goal">
        <Icon aria-hidden="true" />
        {title}
      </Headline>
      <ul>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

function WhoSeesWhat() {
  const t = useExtracted();

  const company: Record<CompanySees, string> = {
    askedByLaw: t({
      description:
        "In the list of what a company sees about each person. Some laws ask for a training more often from whoever is under 18, so the company says who is.",
      message: "Whether somebody is under 18, where a law asks",
    }),
    email: t({
      description: "In the list of what a company sees about each person.",
      message: "The email each person logs in with",
    }),
    excused: t({
      description:
        "In the list of what a company sees about each person: why they don't need to take a course for now.",
      message: "Why somebody was excused from a course, which an inspector can read too",
    }),
    face: t({
      description:
        "In the list of what a company sees about each person: the picture beside their name.",
      message: "The photo of the account they log in with, or the face they pick instead",
    }),
    given: t({
      description: "In the list of what a company sees about each person: the courses it gave.",
      message: "What each person was given, and the days they start and finish",
    }),
    minutes: t({
      description:
        "In the list of what a company sees about each person: the working time a course counts for.",
      message: "Paid time, the same for everyone",
    }),
    proof: t({
      description: "In the list of what a company sees about each person.",
      message: "Signatures and certificates it asked for, and how each person logged in",
    }),
    sent: t({
      description:
        "In the list of what a company sees about each person: only what the person chose to send.",
      message: "A question someone sends to a colleague, or a practice they show",
    }),
    teamLevel: t({
      description: "In the list of what a company sees: a team's results, with no names.",
      message: "Results of five people or more together, with no names",
    }),
    tests: t({
      description: "In the list of what a company sees about each person: a test's only results.",
      message: "“Passed” or “not yet” on a test",
    }),
  };

  const person: Record<OnlyPersonSees, string> = {
    answers: t({
      description: "In the list of what only the person sees, never their company.",
      message: "Their answers, and what they got wrong",
    }),
    ownLearning: t({
      description: "In the list of what only the person sees, never their company.",
      message: "What they learn for themselves",
    }),
    practice: t({
      description:
        "In the list of what only the person sees, never their company: practice calls and chats.",
      message: "Everything they said in practice",
    }),
    questions: t({
      description: "In the list of what only the person sees, never their company.",
      message: "What they ask the app",
    }),
  };

  return (
    <Field tone="paper">
      <div className="st-wrap st-room teams-sees">
        <Side
          icon={EyeIcon}
          lines={COMPANY_SEES.map((id) => company[id])}
          title={t("The company sees")}
        />
        <Side
          icon={EyeOffIcon}
          lines={ONLY_PERSON_SEES.map((id) => person[id])}
          title={t("Only the person sees")}
        />
      </div>
    </Field>
  );
}

function PrivacyQuestions() {
  const t = useExtracted();

  const items = [
    {
      answer: t({
        description: "Answers “Can we use this to decide a promotion?”",
        message: "No. Our terms rule it out, and no page or file here ranks people or scores them.",
      }),
      question: t({
        description: "A company asking whether it can judge its people with this.",
        message: "Can we use this to decide a promotion?",
      }),
    },
    {
      answer: t({
        description: "Answers “Could someone in our IT open a person’s practice?”",
        message:
          "No page of ours shows it. But people log in with their work email, so whoever runs that email could log in as somebody, as with any tool at work.",
      }),
      question: t({
        description:
          "Asks whether the people who run a company's computers could read what someone practiced.",
        message: "Could someone in our IT open a person’s practice?",
      }),
    },
    {
      answer: t({
        description: "Answers “Does anything listen to how people sound?”",
        message:
          "Practice looks at the words. We don’t read emotions, recognize voices or keep any sound.",
      }),
      question: t({
        description: "Asks whether practice calls judge a person's voice.",
        message: "Does anything listen to how people sound?",
      }),
    },
    {
      answer: t({
        description: "Answers “Does our data train an AI?”",
        message:
          "No. Your documents, your courses and what your people write or say never train an AI, ours or anyone else’s.",
      }),
      question: t({
        description: "A company asking whether AI models learn from what it puts here.",
        message: "Does our data train an AI?",
      }),
    },
    {
      answer: t({
        description: "Answers “Where is our data kept?”",
        message:
          "In the United States. It travels encrypted, and our privacy policy names every company that handles it for us.",
      }),
      question: t({
        description: "A company asking in which country its data is stored.",
        message: "Where is our data kept?",
      }),
    },
    {
      answer: t({
        description: "Answers “What happens when someone leaves?”",
        message:
          "Your courses close for them the day you take them out. What they finished and the proof of it stay with you until you delete them, and we tell you which ones a law still asks for. What they answered and practiced goes 30 days later. They can open their certificates for as long as you keep the proof, and keep the ones they save. What they learned for themselves stays in their account, which opens with their work email, so they may lose it when you close that mailbox, unless they add a passkey first.",
      }),
      question: t({
        description: "A company asking about a person who stops working there.",
        message: "What happens when someone leaves?",
      }),
    },
  ];

  return <Questions items={items} />;
}

export function PrivacyPage({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();

  return (
    <SitePage currency={currency} path="/privacy" tone="violet">
      <SplitHero
        clip
        lead={t({
          description: "Under “You see who finished. Never what they got wrong.”",
          message:
            "Zoonk shows this same page to every person before their first course, in their language.",
        })}
        scene={
          <Scene height={760} phone={470}>
            <Piece
              alt={t({
                description: "Describes a picture for people who can't see it.",
                message: "What only the person sees, then what the company sees.",
              })}
              at={[150, 50, 380, 4]}
              eager
              name="whatTheySee"
              phone={[70, 20, 250, 4]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "On the teams' site: a company sees who finished a course, and never a person's wrong answers. <em> marks the part on its own line.",
          message: "You see who finished. <em>Never what they got wrong.</em>",
          values: { em },
        })}
        tone="violet"
      >
        {null}
      </SplitHero>
      <WhoSeesWhat />
      <PrivacyQuestions />
    </SitePage>
  );
}
