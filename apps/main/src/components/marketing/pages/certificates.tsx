import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type FeaturePageContent } from "../feature-page";
import { HeroGoal } from "../hero-goal";
import { Cast, Piece } from "../poster-art";
import { getFreeQuestion } from "./shared-questions";

export async function getCertificatesPage(): Promise<FeaturePageContent> {
  const [t, goals, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getFreeQuestion(),
  ]);

  return {
    closing: goals["language-learning"],
    description: t(
      "Finish a course or a language level on Zoonk and earn a certificate with your name, to share with a link or add to LinkedIn. Start free.",
    ),
    hero: (
      <CenterHero
        lead={t("A certificate with your name, to share with a link or add to LinkedIn.")}
        scene={
          <Scene height={600} phone={430} width={1440}>
            <Cast eager at={[80, 190, 330, -6]} name="noodle-cheer" phone={[0, 268, 136, -6]} />
            <Piece
              eager
              alt={t("A beginner SQL certificate with the learner’s name and completion date.")}
              at={[370, 50, 700, -3]}
              layer={3}
              name="certificateCourse"
              phone={[20, 34, 350, -3]}
            />
            <Cast
              eager
              at={[960, 170, 370, 7]}
              layer={4}
              name="zu-proud"
              phone={[225, 200, 165, 7]}
            />
          </Scene>
        }
        title={t.rich({
          description:
            "The Certificates page's headline: finish a course, then show its certificate. <em> marks the part on its own line.",
          message: "Finish it. <em>Show it.</em>",
          values: { em },
        })}
        tone="sky"
      >
        <HeroGoal example={goals["career-change"]} />
      </CenterHero>
    ),
    ideas: [
      {
        headline: t.rich({
          description:
            "On the Certificates page: a certificate for each language level too. <em> marks the part on its own line.",
          message: "One for each <em>language level.</em>",
          values: { em },
        }),
        id: "languages",
        lead: t(
          "Finish a level of a language and get its certificate, with what you can do at that level.",
        ),
        scene: (
          <Scene height={760} phone={420}>
            <Piece
              alt={t("A B1 language certificate with examples of what the learner can do.")}
              at={[20, 160, 600, 4]}
              layer={3}
              name="certificateLanguage"
              phone={[20, 40, 350, 3]}
            />
            <Cast at={[-30, 440, 280, -6]} layer={4} name="otto-cheer" phone={[10, 230, 150, -6]} />
          </Scene>
        ),
        tone: "mint",
      },
    ],
    mood: "proud",
    questions: [
      {
        answer: t(
          "No. It shows what you finished on Zoonk. It isn’t an official exam result or a degree.",
        ),
        id: "official",
        question: t("Is it an official certificate?"),
      },
      {
        answer: t("Yes. Each certificate has a button to add it to your LinkedIn profile."),
        id: "linkedin",
        question: t("Can I add it to LinkedIn?"),
      },
      {
        answer: t({
          description:
            "Answers “Does it prove I know it?” on the Certificates page. “It” is the certificate, then the subject.",
          message:
            "It shows what you finished. To show you know it, take the test on your own, with no hints. Pass, and it has a check on your page.",
        }),
        id: "proof",
        question: t({
          description:
            "On the Certificates page: whether a certificate proves somebody's knowledge.",
          message: "Does it prove I know it?",
        }),
      },
      freeQuestion,
    ],
    related: ["personal-page", "study-plan", "trickster", "skip-what-you-know"],
    statement: t.rich({
      description:
        "The Certificates page's problem, then what a certificate does. <back> marks the first sentence, drawn lighter.",
      message:
        "<back>Weeks of work, and nothing to show anyone.</back> Now there’s a page with your name on it.",
      values: { back },
    }),
    title: t("Certificates for each course and level you finish | Zoonk"),
  };
}
