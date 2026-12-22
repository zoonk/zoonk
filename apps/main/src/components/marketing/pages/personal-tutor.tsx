import { type CastName } from "@/lib/public/cast";
import { Scene, back } from "@zoonk/ui/components/poster";
import { Field, Headline, type Tone, em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { type FeaturePageContent } from "../feature-page";
import { HeroGoal } from "../hero-goal";
import { ArtImage, Cast, Piece } from "../poster-art";
import { CenterIdea } from "./center-idea";
import { Bubble } from "./drawings";
import { getFreeQuestion } from "./shared-questions";

const strong = (chunks: ReactNode) => <b>{chunks}</b>;

/** Zu and the start of a real chat, about the question in the pictures of a lesson on percent change. */
async function ChatScene() {
  const t = await getExtracted("marketing");

  return (
    <Scene height={860} phone={520}>
      <Cast at={[120, -50, 560, 6]} name="zu-kind" phone={[120, -40, 280, 6]} />
      <Bubble at={[20, 480, 310]} mine phone={[14, 180, 240]}>
        {t({
          description:
            "A learner's question to the tutor, in a big chat bubble on the Personal tutor page: a percent change is divided by the starting number.",
          message: "Why do we divide by where it started?",
        })}
      </Bubble>
      <Bubble at={[120, 610, 380]} phone={[14, 290, 330]}>
        {t.rich({
          description:
            "The tutor's answer about a percent change, in a big chat bubble. <strong> marks what matters.",
          message: "Because the change is compared with <strong>where it started</strong>.",
          values: { strong },
        })}
      </Bubble>
      <Bubble at={[300, 740, 330]} phone={[140, 396, 240]}>
        {t.rich({
          description:
            "The tutor works out a percent change with the lesson's numbers: a town grew by 10,000 people from 40,000. Write the numbers as the language does.",
          message: "10,000 ÷ 40,000 = <strong>25%</strong>",
          values: { strong },
        })}
      </Bubble>
    </Scene>
  );
}

/** Three chats on three subjects, each asking for the same thing said differently. */
async function AnotherWaySection() {
  const t = await getExtracted("marketing");

  return (
    <CenterIdea
      headline={t.rich({
        description:
          "On the Personal tutor page: when an explanation didn't click, ask for a different one. <em> marks the part on its own line.",
        message: "Didn’t click? <em>Ask it another way.</em>",
        values: { em },
      })}
      lead={t("Ask for another example, a simpler explanation or the next step.")}
      tone="sky"
    >
      <Scene height={640} phone={350} width={1440}>
        <Piece
          alt={t(
            "A learner asks for another example, and the tutor gives one with a class of students.",
          )}
          at={[40, 130, 430, -8]}
          name="tutorAnother"
          phone={[25, 30, 340, -2]}
        />
        <Piece
          alt={t(
            "A learner who bakes cakes at home asks how to find first customers, and the tutor answers about their bakery.",
          )}
          at={[495, 50, 450, 0]}
          layer={4}
          name="tutorCustomers"
          phone={null}
        />
        <Piece
          alt={t(
            "A learner asks for another example about light, and the tutor gives one with electrons.",
          )}
          at={[970, 130, 430, 8]}
          name="tutorLight"
          phone={null}
        />
      </Scene>
    </CenterIdea>
  );
}

/** The four buddies a learner can pick, each a poster of their own. */
async function BuddiesSection() {
  const [t, tNames] = await Promise.all([getExtracted("marketing"), getExtracted("buddyNames")]);

  const buddies: readonly { cast: CastName; name: string; tone: Tone }[] = [
    { cast: "zu-happy", name: tNames("Zu"), tone: "mint" },
    { cast: "noodle-cheer", name: tNames("Noodle"), tone: "peach" },
    { cast: "beep-wow", name: tNames("Beep"), tone: "sky" },
    { cast: "otto-happy", name: tNames("Otto"), tone: "violet" },
  ];

  return (
    <Field tone="paper">
      <div className="st-wrap st-room">
        <Headline>
          {t.rich({
            description:
              "On the Personal tutor page, over the four characters the tutor can be. <em> marks the part on its own line.",
            message: "Pick who you <em>study with.</em>",
            values: { em },
          })}
        </Headline>
        <ul className="st-buddies">
          {buddies.map(({ cast, name, tone }) => (
            <li data-slot="scene" data-tone={tone} key={cast}>
              <Headline as="p" size="poster">
                {name}
              </Headline>
              <ArtImage art={{ cast }} />
            </li>
          ))}
        </ul>
      </div>
    </Field>
  );
}

export async function getPersonalTutorPage(): Promise<FeaturePageContent> {
  const [t, freeQuestion] = await Promise.all([getExtracted("marketing"), getFreeQuestion()]);

  const example = t({
    description: "The goal box's example on the Personal tutor page, after “I want to”.",
    message: "get better at math",
  });

  return {
    closing: example,
    description: t(
      "Zoonk’s personal tutor can explain your exercise with a diagram or a table. Keep that change for your next lessons. Start free.",
    ),
    hero: (
      <SplitHero
        lead={t({
          description:
            "On the Personal tutor page. “The question you're on” is the exercise on the learner's screen.",
          message: "Your personal tutor sees the question you’re on and the answer you picked.",
        })}
        scene={<ChatScene />}
        title={t.rich({
          description:
            "The Personal tutor page's headline: a learner who gets stuck can ask for help. <em> marks the part on its own line.",
          message: "Stuck? <em>Just ask.</em>",
          values: { em },
        })}
        tone="mint"
      >
        <HeroGoal example={example} />
      </SplitHero>
    ),
    ideas: [
      { id: "another-way", section: <AnotherWaySection /> },
      { id: "buddies", section: <BuddiesSection /> },
      {
        headline: t.rich({
          description:
            "On the Personal tutor page: what the tutor remembers about the learner. <em> marks the part on its own line.",
          message: "It remembers <em>what helps you.</em>",
          values: { em },
        }),
        id: "memory",
        lead: t("See what it remembers about you, change any of it, or turn memory off."),
        scene: (
          <Scene height={960} phone={690}>
            <Piece
              alt={t(
                "What the tutor remembers about a learner: their goals, how they learn best and what they like, with memory switched on.",
              )}
              at={[0, 100, 440, 3]}
              name="memory"
              phone={[14, 30, 312, 2]}
            />
            <Cast at={[430, 600, 270, 7]} layer={4} name="zu-proud" phone={[244, 540, 145, 7]} />
          </Scene>
        ),
        tone: "peach",
      },
      {
        headline: t.rich({
          description:
            "On the Personal tutor page: the learner asks for a drawing or a table, and later lessons use them too. <em> marks the part on its own line.",
          message: "It explains <em>your way.</em>",
          values: { em },
        }),
        id: "way",
        lead: t(
          "Ask for a diagram or a table. If it helps, keep it here and in your next lessons. You can undo the change.",
        ),
        scene: (
          <Scene height={1060} phone={790}>
            <Piece
              alt={t(
                "The tutor draws the town’s growth as two bars and offers to use drawings in future lessons.",
              )}
              at={[150, 90, 420, 3]}
              name="tutorWay"
              phone={[40, 30, 320, 2]}
            />
            <Cast at={[-100, 640, 250, -6]} layer={4} name="zu-wow" phone={null} />
          </Scene>
        ),
        tone: "violet",
      },
      {
        headline: t.rich({
          description:
            "On the Personal tutor page: the tutor can change the study plan when asked. <em> marks the part on its own line.",
          message: "Ask, and your <em>plan changes.</em>",
          values: { em },
        }),
        id: "plan",
        lead: t("Ask for more practice on something, and it offers the change for you to accept."),
        scene: (
          <Scene height={780} phone={490}>
            <Piece
              alt={t(
                "The tutor offering more practice on percentages, with buttons to change the plan or not now.",
              )}
              at={[20, 110, 450, -3]}
              name="tutorPractice"
              phone={[14, 30, 312, -2]}
            />
            <Cast at={[435, 490, 220, 8]} layer={4} name="zu-cheer" phone={[244, 350, 140, 8]} />
          </Scene>
        ),
        tone: "blue",
      },
    ],
    mood: "think",
    questions: [
      {
        answer: t(
          "No. Your personal tutor is the AI study buddy you choose in the app. It uses your lesson, your answer and your plan to help you. AI can make mistakes.",
        ),
        id: "person",
        question: t("Is it a real person?"),
      },
      {
        answer: t("Yes. You see what it remembers, undo any of it, or turn memory off."),
        id: "memory",
        question: t("Can I take back what it remembers?"),
      },
      {
        answer: t(
          "Yes. Ask during a lesson, or open “{setting}” in settings and write what helps you, like “Use examples from astronomy.” You can edit or remove it.",
          { setting: t("How you learn") },
        ),
        id: "way",
        question: t("Can I tell it how I like to learn?"),
      },
      freeQuestion,
    ],
    related: ["mistake-review", "short-lessons", "mind-maps", "study-plan"],
    statement: t.rich({
      description:
        "The Personal tutor page's problem, then what we do. <back> marks the first sentence, drawn lighter.",
      message:
        "<back>A textbook can’t tell which line lost you, and at 11 pm there’s nobody to ask.</back> Now there is.",
      values: { back },
    }),
    title: t("Personal tutor: ask about the exercise you’re on | Zoonk"),
  };
}
