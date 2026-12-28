import { PageStartDestination, PageStartMark } from "@/components/public/page-start";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { MENU_URLS } from "@zoonk/learner-web/lib/menu-urls";
import { Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { Cast, Piece, Prop } from "../poster-art";
import { getPersonalPageIdeas } from "./personal-page-ideas";
import { getPersonalPageQuestions } from "./personal-page-questions";

/** Rewritten to its owner's own address, so no route has this path (`person-path.ts`). */
const OWN_PAGE: string = MENU_URLS.page;

async function PersonalPageHero() {
  const t = await getExtracted("marketing");

  const start = t({
    description:
      "[personal-page] The Personal page page's button: the visitor starts a page about themselves, for other people to open.",
    message: "Make your page",
  });

  return (
    <SplitHero
      lead={t({
        description:
          "Under “Show what you can do.”: what somebody's own page has, the page other people open at their address.",
        message: "One page with your work, what you’ve made, what you know and what you like.",
      })}
      scene={
        <Scene height={880} phone={640}>
          <Piece
            eager
            alt={t({
              description: "Describes a picture of an example person's page, with their jobs.",
              message: "A data analyst’s page: where they worked and pictures of what they made.",
            })}
            at={[150, 50, 440, 3]}
            layer={3}
            name="personPage"
            phone={[40, 20, 320, 2]}
          />
          <Prop eager at={[-40, 150, 230, -9]} layer={2} name="laptop-chart" phone={null} />
          <Cast
            eager
            at={[-80, 560, 270, -6]}
            layer={4}
            name="zu-proud"
            phone={[-20, 468, 150, -6]}
          />
        </Scene>
      }
      title={t.rich({
        description:
          "The Personal page page's headline: a page that shows other people what the visitor can do. <em> marks the part on its own line.",
        message: "Show what <em>you can do.</em>",
        values: { em },
      })}
      tone="violet"
    >
      <div className="st-start">
        <Link className="st-button st-card" href={OWN_PAGE}>
          {start}
          <PageStartMark />
        </Link>
      </div>
      <PageStartDestination href={OWN_PAGE} label={start} />
    </SplitHero>
  );
}

export async function getPersonalPagePage(): Promise<FeaturePageContent> {
  const [t, goals, ideas, questions] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getPersonalPageIdeas(),
    getPersonalPageQuestions(),
  ]);

  return {
    closing: goals["career-change"],
    closingTitle: t.rich({
      description:
        "The Personal page page's last question, over the box where a visitor types their goal: something new to learn, to show on their page. <em> marks the part on its own line.",
      message: "What will you <em>add next?</em>",
      values: { em },
    }),
    description: t({
      description:
        "The Personal page page in search results. Use the words people search for in your country for a resume and a portfolio.",
      message:
        "An online resume and portfolio in one: your work, what you’ve made and what you can do. Pass a test and a skill gets a check. Fill it in from your CV. Start free.",
    }),
    hero: <PersonalPageHero />,
    ideas,
    mood: "proud",
    questions,
    related: ["certificates", "study-plan", "conversation-practice", "hands-on-practice"],
    statement: t.rich({
      description:
        "The Personal page page's problem, then its answer. <back> marks the first sentence, drawn lighter. “It” is the skill: a test shows they have it.",
      message: "<back>Anyone can type a skill into a list.</back> Here, you can prove it.",
      values: { back },
    }),
    title: t({
      description:
        "The Personal page page's title in search results. “Tested” skills are ones the person passed a test for. Use the words people search for in your country for an online resume.",
      message: "Personal page: an online resume with tested skills | Zoonk",
    }),
  };
}
