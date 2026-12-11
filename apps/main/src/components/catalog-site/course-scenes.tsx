import { getFeatureNames } from "@/components/marketing/marketing-names";
import {
  Chapter,
  FeatureRows,
  Plate,
  Scene,
  SectionNumber,
  Statement,
} from "@/components/marketing/site-pieces";
import { type FeatureSlug } from "@/lib/public/marketing-pages";
import { type PlateName } from "@/lib/public/plate-stills";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { type CourseKind } from "./course-kind";

type SceneContent = {
  alt: string;
  headline: string;
  lead: string;
  name: string;
  plate: PlateName;
  rows: FeatureSlug[];
};

const bold = (chunks: ReactNode) => <b>{chunks}</b>;

/** The pain in one statement, by the case the page makes. */
export async function CourseStatement({ kind }: { kind: CourseKind }) {
  const t = await getExtracted("marketing");

  const statements: Record<CourseKind, ReactNode> = {
    course: t.rich({
      description:
        "A two-tone statement on a course's page: <b> marks the sentences drawn in full ink, the rest is lighter. Keep the first <b> as its own sentence.",
      message:
        "<b>You don't have to start at page one.</b> A few questions find what you already know, and <b>your plan starts after it.</b>",
      values: { b: bold },
    }),
    exam: t.rich({
      description:
        "A two-tone statement on a course's page: <b> marks the sentences drawn in full ink, the rest is lighter. Keep the first <b> as its own sentence.",
      message:
        "<b>An exam asks the same kinds of questions every time.</b> Your plan covers each kind, what counts most first, and <b>a mock exam shows where you stand.</b>",
      values: { b: bold },
    }),
    language: t.rich({
      description:
        "A two-tone statement on a course's page: <b> marks the sentences drawn in full ink, the rest is lighter. Keep the first <b> as its own sentence.",
      message:
        "<b>Knowing the words isn't the same as saying them.</b> Here you practice the situations you'll be in, out loud, <b>before you're standing in them.</b>",
      values: { b: bold },
    }),
    new: t.rich({
      description:
        "A two-tone statement on a course's page: <b> marks the sentences drawn in full ink, the rest is lighter. Keep the first <b> as its own sentence.",
      message:
        "<b>No two people start a subject alike.</b> So this course's lessons are written when you build your plan, <b>for where you are.</b>",
      values: { b: bold },
    }),
  };

  return <Statement>{statements[kind]}</Statement>;
}

async function getScenes({
  kind,
  lessonCount,
}: {
  kind: CourseKind;
  lessonCount: number;
}): Promise<SceneContent[]> {
  const t = await getExtracted("marketing");

  const lessons: SceneContent = {
    alt: t("A lesson's question with three answers to pick from."),
    headline: t("Something to do on every screen."),
    lead: t(
      "A lesson takes a few minutes: a short explanation, then you try it. A question you miss comes back on another day, until you get it right.",
    ),
    name: t("The lessons"),
    plate: "homeQuestion",
    rows: ["short-lessons", "mistake-review", "spaced-review"],
  };

  const scenes: Record<CourseKind, SceneContent[]> = {
    course: [
      {
        alt: t("Today's lessons in a plan about quantum physics, the next one ready to start."),
        headline: t("Skip what you already know."),
        lead: t(
          "{count, plural, one {Your plan starts at your level and shows the next few lessons, never the whole course at once.} other {Your plan starts at your level and shows the next few lessons, never all # at once.}}",
          { count: lessonCount },
        ),
        name: t("Your plan"),
        plate: "homePlan",
        rows: ["study-plan", "skip-what-you-know", "study-reminders"],
      },
      lessons,
      {
        alt: t("The personal tutor answering a question about that same exercise."),
        headline: t("Stuck? Ask about it."),
        lead: t(
          "Your personal tutor sees the question you're on, so the answer is about that exact question.",
        ),
        name: t("Your tutor"),
        plate: "homeTutor",
        rows: ["personal-tutor", "mind-maps"],
      },
    ],
    exam: [
      {
        alt: t("Today's lessons in a plan for an exam."),
        headline: t("Everything on the test, in order."),
        lead: t(
          "We read the exam's official documents and turn every part of it into short lessons, starting from what you already know.",
        ),
        name: t("Your plan"),
        plate: "catalogExamPlan",
        rows: ["study-plan", "skip-what-you-know", "study-reminders"],
      },
      {
        alt: t("An exam-style question with its answers."),
        headline: t("Questions like the ones you'll get."),
        lead: t(
          "Short lessons ask questions the way your exam does, and show why each answer is right.",
        ),
        name: t("The lessons"),
        plate: "catalogExamQuestion",
        rows: ["short-lessons", "mistake-review", "personal-tutor"],
      },
      {
        alt: t("A mock exam's estimated score, overall and by subject."),
        headline: t("See where you stand before it counts."),
        lead: t(
          "A mock exam timed like the real one gives you an estimated range, overall and for each part.",
        ),
        name: t("The mock exam"),
        plate: "catalogMock",
        rows: ["mock-exams", "spaced-review"],
      },
    ],
    language: [
      {
        alt: t("A level result, and the lessons it lets you skip."),
        headline: t("Start at your level."),
        lead: t(
          "A short test finds what you already know. Your plan starts there and skips the rest.",
        ),
        name: t("Your level"),
        plate: "catalogLevel",
        rows: ["skip-what-you-know", "study-plan", "study-reminders"],
      },
      {
        alt: t("A lesson with a short scene to answer."),
        headline: t("Words for where you'll use them."),
        lead: t(
          "Lessons put you in the situations you'll be in and show what people there would say.",
        ),
        name: t("The lessons"),
        plate: "catalogDialogue",
        rows: ["short-lessons", "personal-tutor", "spaced-review"],
      },
      {
        alt: t("A practice call about to start, with what to get across."),
        headline: t("Say it out loud before you need it."),
        lead: t("Talk out loud with a character before you have the conversation for real."),
        name: t("Speaking"),
        plate: "catalogCall",
        rows: ["conversation-practice", "writing-feedback", "mind-maps"],
      },
    ],
    new: [
      {
        alt: t("Today's lessons in a plan about quantum physics, the next one ready to start."),
        headline: t("Written for where you are."),
        lead: t(
          "A few quick questions, then your plan and your first lesson. You always see the next few, never the whole course at once.",
        ),
        name: t("Your plan"),
        plate: "homePlan",
        rows: ["study-plan", "skip-what-you-know", "your-own-material"],
      },
      { ...lessons, rows: ["short-lessons", "personal-tutor", "mistake-review"] },
    ],
  };

  return scenes[kind];
}

/** How learning the course here works, in two or three scenes of the real product. */
export async function CourseScenes({
  kind,
  lessonCount,
}: {
  kind: CourseKind;
  lessonCount: number;
}) {
  const [scenes, names] = await Promise.all([getScenes({ kind, lessonCount }), getFeatureNames()]);

  return scenes.map((scene, index) => (
    <Chapter
      flip={index % 2 === 1}
      key={scene.plate}
      scene={
        <Scene>
          <Plate alt={scene.alt} name={scene.plate} />
        </Scene>
      }
    >
      <SectionNumber name={scene.name} number={String(index + 1).padStart(2, "0")} />
      <h2 className="st-h2 st-trim">{scene.headline}</h2>
      <p className="st-lead st-trim">{scene.lead}</p>
      <FeatureRows
        rows={scene.rows.map((slug) => ({
          line: names[slug].short ?? names[slug].line,
          name: names[slug].name,
          slug,
        }))}
      />
    </Chapter>
  ));
}
