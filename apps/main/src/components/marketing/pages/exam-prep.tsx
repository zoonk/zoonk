import { getAppLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { getDemoHref } from "@/lib/public/demo-screens";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExampleExams } from "@/lib/public/examples/exams";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getExtracted } from "next-intl/server";
import { ExampleSwitch } from "../example-chips";
import { GOAL_FORM_ID, type MarketingPageContent } from "../marketing-page";
import {
  CAPTION_ACTION_CLASS,
  HERO_STAGE_CLASS,
  ProductFrame,
  SceneBlock,
} from "../marketing-stage";
import { MarketingStill } from "../marketing-still";
import { getAiLessonsQuestion, getFreeQuestion } from "./shared-questions";

/** A phone's screen on the stage: the frame is drawn here, the picture is the screen's content. */
function PhoneScreen({
  alt,
  priority,
  screen,
}: {
  alt: string;
  priority?: boolean;
  screen: string;
}) {
  return (
    <ProductFrame className="max-w-[24rem]">
      <MarketingStill
        alt={alt}
        priority={priority}
        screen={screen}
        sizes="(min-width: 40rem) 24rem, 90vw"
      />
    </ProductFrame>
  );
}

/** A question to try, the mock result and a mistake coming back: one learner's exam through all three. */
async function getExamPrepBeats(): Promise<MarketingPageContent["beats"]> {
  const t = await getExtracted("marketing");

  const tryLesson = (
    <Link className={CAPTION_ACTION_CLASS} href={getDemoHref("exam-question")} prefetch={false}>
      {t({
        description: "Opens a short example lesson a visitor can try.",
        message: "Try a question",
      })}
    </Link>
  );

  return [
    {
      action: tryLesson,
      art: (
        <PhoneScreen
          alt={t("A practice question on percent change, with three answers to choose from.")}
          screen="exam-question"
        />
      ),
      body: t(
        "Short lessons ask questions the way your exam does, and show why each answer is right.",
      ),
      caption: t({
        description: "What an example shows: a question like the exam's.",
        message: "Exam-style question",
      }),
      feature: "short-lessons",
      headline: t({
        description:
          "A heading on the Exam prep page, as a visitor studying for an exam would ask it.",
        message: "What will the questions look like?",
      }),
    },
    {
      art: (
        <PhoneScreen
          alt={t("A practice exam's result: an estimated score range on the exam's scale.")}
          screen="mock-result"
        />
      ),
      body: t("A mock exam timed like the real one gives you an estimated score range."),
      caption: t({
        description: "What an example shows: a practice exam's result.",
        message: "Mock exam result",
      }),
      feature: "mock-exams",
      headline: t({
        description:
          "A heading on the Exam prep page, as a visitor studying for an exam would ask it.",
        message: "Am I ready yet?",
      }),
    },
    {
      art: (
        <PhoneScreen
          alt={t("A question from an earlier lesson, back again and answered right this time.")}
          screen="mistake"
        />
      ),
      body: t("A question you miss comes back on another day, until you get it right."),
      caption: t({
        description: "What an example shows: a missed question coming back.",
        message: "A mistake, back again",
      }),
      feature: "mistake-review",
      headline: t({
        description:
          "A heading on the Exam prep page, as a visitor studying for an exam would ask it.",
        message: "What about the questions I get wrong?",
      }),
    },
  ];
}

export async function getExamPrepPage(): Promise<MarketingPageContent> {
  const [t, locale, goals, { exams: examList }, aiQuestion, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getExampleGoals(),
    getExampleSet(),
    getAiLessonsQuestion(),
    getFreeQuestion(),
  ]);

  const exams = getExampleExams({ firstGoal: goals["exam-prep"], locale });

  const planAlt = (exam: string) =>
    t({
      description: "Describes a picture of the app for screen readers: an exam's study plan.",
      message:
        "A study plan for {exam}: one lesson done, the next one ready, and a practice after the third.",
      values: { exam },
    });

  const slides = exams.map((exam, index) => (
    <SceneBlock
      key={exam.id}
      scene={{
        art: (
          <PhoneScreen
            alt={planAlt(exam.label)}
            priority={index === 0}
            screen={`plan-exam-${index}`}
          />
        ),
        caption: exam.label,
      }}
      slug="exam-prep"
      stageClassName={HERO_STAGE_CLASS}
    />
  ));

  return {
    art: null,
    beats: await getExamPrepBeats(),
    description: t(
      "Tell Zoonk your exam. It puts everything on it into a study plan, what counts most first, brings your mistakes back and times practice exams like the real one. Start free.",
    ),
    example: goals["exam-prep"],
    hero: (
      <ExampleSwitch
        examples={exams.map((exam) => ({ id: exam.id, label: exam.label, words: exam.goal }))}
        formId={GOAL_FORM_ID}
        label={t({
          description: "Before an example goal on a chip that writes it into the goal box.",
          message: "Try:",
        })}
        slides={slides}
      />
    ),
    questions: [
      {
        answer: t({
          description: "{exams} lists exams people in the reader's country study for.",
          message:
            "Any exam, such as {exams}. We read the exam's official documents to get its subjects, format and dates. If we can't find them, you can upload the syllabus or the guide you study from.",
          values: { exams: examList },
        }),
        id: "which-exams",
        question: t("Which exams can I study for?"),
      },
      {
        answer: t(
          "No. It's our estimate from your answers on a practice exam, shown as a range. It tells you where you stand and what to study next, and it isn't an official score.",
        ),
        id: "estimate",
        question: t("Is the estimated score my real score?"),
      },
      aiQuestion,
      freeQuestion,
    ],
    related: [
      "study-plan",
      "short-lessons",
      "mistake-review",
      "spaced-review",
      "mock-exams",
      "writing-feedback",
      "personal-tutor",
      "your-own-material",
      "mind-maps",
    ],
    title: t("Exam prep: a study plan for everything on your exam | Zoonk"),
  };
}
