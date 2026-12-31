import { toFirstToday } from "@/components/demo/demo-plan-story";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { getCallStory } from "../../../../demo/demo-call-story";
import { getDuelStory } from "../../../../demo/demo-duel-story";
import { getMockStory } from "../../../../demo/demo-mock";
import { getSolutionPlan, toLearn } from "../../../../demo/demo-plan-story";
import { getMockReviewStory } from "../../../../demo/demo-practice-story";
import { getStoreExamples } from "../../../../store/store-examples";
import { type StoreFrame } from "../../../../store/store-frames";
import { illustratedDuel } from "../../../../store/store-mock";
import { StoreScene } from "./store-scene";

function em(words: ReactNode) {
  return <em>{words}</em>;
}

export default async function Store() {
  const [t, locale, call, review, duel, plan] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getCallStory({ completed: false }),
    getMockReviewStory(),
    getDuelStory({ won: false }),
    getSolutionPlan("learn-anything"),
  ]);

  const captions: Record<Exclude<StoreFrame, "exam" | "work" | "examPlan">, ReactNode> = {
    duel: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "Beat the <em>Trickster</em>",
      values: { em },
    }),
    earth: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "Label the <em>diagram</em>",
      values: { em },
    }),
    feedback: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "Say it <em>more naturally</em>",
      values: { em },
    }),
    intro: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "Practice <em>renting a flat</em>",
      values: { em },
    }),
    languagePlan: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "A plan for <em>Spanish</em>",
      values: { em },
    }),
    lesson: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "Learn <em>by doing</em>",
      values: { em },
    }),
    mock: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "Try a timed <em>mock exam</em>",
      values: { em },
    }),
    motion: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "Move it. <em>See what changes.</em>",
      values: { em },
    }),
    plan: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "Type a goal. <em>Get a study plan.</em>",
      values: { em },
    }),
    progress: t.rich({
      description:
        "[headline] Store picture of a finished part of a study plan and the lesson that comes next. Two short lines: a few plain words first, then the ones in em, which always come last.",
      message: "See how far <em>you’ve come</em>",
      values: { em },
    }),
    reply: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "Build <em>your reply</em>",
      values: { em },
    }),
    result: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "See <em>your results</em>",
      values: { em },
    }),
    retry: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "Try it <em>again</em>",
      values: { em },
    }),
    review: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "Check <em>each answer</em>",
      values: { em },
    }),
    search: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "Turn goals <em>into lessons</em>",
      values: { em },
    }),
    speaking: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "Practice speaking <em>Spanish</em>",
      values: { em },
    }),
    tutor: t.rich({
      description: "[headline] Store picture. Two short lines. Highlight the second with em.",
      message: "Ask your <em>AI tutor</em>",
      values: { em },
    }),
  };

  const examples = getStoreExamples(locale);

  const result = await getMockStory({
    correct: review.review.filter((item) => item.outcome === "right").length,
    name: examples.chart.subject,
    questions: review.review.length,
  });

  const plans = examples.plans.map(({ title, lessons, goal, id }) => ({
    goal,
    id,
    next: toFirstToday({
      block: {
        lessons: lessons.map((name, index) => ({
          id: `00000000-0000-4000-8000-00000000000${index}`,
          title: name,
        })),
        title,
      },
      following: { lessons: 3, title: lessons[2] },
      lessonsTotal: 9,
    }),
    title,
  }));

  return (
    <main>
      <div hidden>
        <p data-caption="plus">{t("Requires Zoonk Plus")}</p>
        {Object.entries(captions).map(([id, title]) => (
          <p data-caption={id} key={id}>
            {title}
          </p>
        ))}
      </div>
      <StoreScene
        duel={illustratedDuel(duel, "/marketing/store/slits.svg")}
        result={result}
        call={call}
        examples={examples}
        learn={toLearn(plan)}
        locale={locale}
        plans={plans}
        review={review}
      />
    </main>
  );
}
