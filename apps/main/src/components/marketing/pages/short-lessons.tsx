import { AskHero } from "@/components/tools/tool-heroes";
import { Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { getFeatureNames } from "../marketing-names";
import { Cast, Piece } from "../poster-art";
import { CenterIdea } from "./center-idea";
import { Bubble } from "./drawings";
import { getAiLessonsQuestion, getShowMeName } from "./shared-questions";

/** Lessons on five subjects, side by side across the page. */
async function LessonStrip() {
  const t = await getExtracted("marketing");

  return (
    <Scene height={800} phone={640} width={1440}>
      <Piece
        alt={t("A lesson’s screen on SQL: a query and the table it answers with.")}
        at={[-78, 130, 300]}
        name="lessonSql"
        phone={null}
      />
      <Piece
        alt={t("A music lesson: change one note on the piano to turn C major into C minor.")}
        at={[246, 90, 300]}
        name="piano"
        phone={[-196, 90, 250]}
      />
      <Piece
        alt={t("A lesson asks which layer of Earth number 3 is, with three names to pick from.")}
        at={[570, 60, 300]}
        eager
        name="earth"
        phone={[70, 30, 250]}
      />
      <Piece
        alt={t("A lesson screen with a bar chart of sales by month.")}
        at={[894, 140, 300]}
        name="lessonChart"
        phone={[336, 90, 250]}
      />
      <Piece
        alt={t("A lesson’s screen on where a business’s first customers come from.")}
        at={[1218, 70, 300]}
        name="lessonCustomers"
        phone={null}
      />
    </Scene>
  );
}

/** What a lesson gives a learner to do: a question among the tools lessons are played with. */
async function ToolsSection() {
  const [t, names, showMe] = await Promise.all([
    getExtracted("marketing"),
    getFeatureNames(),
    getShowMeName(),
  ]);

  return (
    <CenterIdea
      headline={t.rich({
        description:
          "On the Ask a question page, over lesson tools that respond to the learner: after the example, the learner tries it. <em> marks the part on its own line.",
        message: "Then it’s <em>your turn.</em>",
        values: { em },
      })}
      lead={t({
        description: "{button} is the name of a button in a lesson, such as “Show me”.",
        message:
          "After the example, it’s your turn. Change the discount and watch the price of the bike change. If you get stuck, press “{button}” and the lesson does that step for you.",
        values: { button: showMe },
      })}
      link={{ name: names["hands-on-practice"].name, slug: "hands-on-practice" }}
      tone="violet"
    >
      <Scene height={720} phone={640} width={1440}>
        <Piece at={[90, 60, 430, -7]} name="balance" phone={[-40, 30, 260, -7]} />
        <Piece at={[180, 330, 380, 5]} name="curve" phone={null} />
        <Piece
          alt={t("A slider changes the discount and shows the bike’s new price.")}
          at={[530, 70, 390, 0]}
          layer={4}
          name="lessonTry"
          phone={[50, 170, 290, 0]}
        />
        <Piece at={[960, 50, 330, 7]} name="triangle" phone={[215, 30, 200, 8]} />
        <Piece at={[880, 380, 430, -5]} name="notation" phone={[-30, 460, 250, -6]} />
        <Cast at={[1190, 410, 250, 8]} layer={5} name="zu-wow" phone={[225, 420, 165, 8]} />
      </Scene>
    </CenterIdea>
  );
}

export async function getShortLessonsPage(): Promise<FeaturePageContent> {
  const [t, aiQuestion, names] = await Promise.all([
    getExtracted("marketing"),
    getAiLessonsQuestion(),
    getFeatureNames(),
  ]);

  return {
    closing: t({
      description: "The closing goal box's example on the Ask a question page, after “I want to”.",
      message: "understand how the stock market works",
    }),
    description: t(
      "Ask a question or send a photo of a page. Get a short lesson that explains it step by step, then try it yourself. No account needed.",
    ),
    hero: (
      <CenterHero
        scene={<LessonStrip />}
        title={t.rich({
          description:
            "The Ask a question page's headline: a question becomes a short lesson. <em> marks the part on its own line.",
          message: "A lesson you’ll <em>actually finish.</em>",
          values: { em },
        })}
        tone="sky"
      >
        <AskHero />
      </CenterHero>
    ),
    ideas: [
      {
        headline: t.rich({
          description:
            "On the Ask a question page: each question gets a short lesson of its own. <em> marks the part on its own line.",
          message: "Ask one thing. <em>Get one lesson.</em>",
          values: { em },
        }),
        id: "answer",
        lead: t("Worked out one step at a time, ending on the answer. Done in a few minutes."),
        scene: (
          <Scene height={980} phone={690}>
            <Bubble at={[200, 90, 400]} mine phone={[110, 24, 264]}>
              <b>
                {t({
                  description:
                    "The Ask a question box's first word, before what the visitor asked, as in “Explain how percent change works”.",
                  message: "Explain",
                })}
              </b>{" "}
              {t({
                description:
                  "An example question someone asked the Ask a question box, after “Explain”.",
                message: "how percent change works",
              })}
            </Bubble>
            <Piece
              alt={t("A worked example: a percent change solved one step at a time.")}
              at={[60, 200, 420, -2]}
              layer={3}
              name="lessonWorked"
              phone={[16, 116, 310, -2]}
            />
            <Cast at={[400, 640, 260, 8]} layer={4} name="zu-kind" phone={[232, 500, 150, 8]} />
          </Scene>
        ),
        tone: "peach",
      },
      { id: "do", section: <ToolsSection /> },
      {
        headline: t.rich({
          description:
            "On the Ask a question page: a goal becomes a whole plan of short lessons. <em> marks the part on its own line.",
          message: "A plan of them, <em>for your goal.</em>",
          values: { em },
        }),
        id: "plan",
        lead: t("Tell us your goal and get a study plan of short lessons, a few at a time."),
        link: { name: names["study-plan"].name, slug: "study-plan" },
        scene: (
          <Scene height={820} phone={540}>
            <Piece
              alt={t("Today’s lessons in a study plan, the next one ready to open.")}
              at={[20, 110, 440, -3]}
              name="planCareer"
              phone={[14, 30, 312, -2]}
            />
            <Cast at={[420, 540, 220, 7]} layer={4} name="zu-happy" phone={[246, 410, 140, 7]} />
          </Scene>
        ),
        tone: "blue",
      },
    ],
    mood: "happy",
    questions: [
      {
        answer: t(
          "Yes. Take a photo of the page and ask about it, or just send it, and the lesson explains what’s on it. It’s yours alone.",
        ),
        id: "photo",
        question: t("Can I ask about a page from my book?"),
      },
      {
        answer: t(
          "No. Type your question, or send a photo of a page, and we explain it in a short lesson.",
        ),
        id: "account",
        question: t("Do I need an account?"),
      },
      aiQuestion,
    ],
    related: ["study-plan", "personal-tutor", "mistake-review", "mind-maps"],
    statement: t.rich({
      description:
        "The Ask a question page's problem, then what a short lesson does. <back> marks the first sentence, drawn lighter.",
      message:
        "<back>A search gives you ten tabs and a long video.</back> You wanted one thing explained.",
      values: { back },
    }),
    title: t("Ask a question, get a short lesson that explains it | Zoonk"),
  };
}
