import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { DemoPlan } from "@/components/demo/demo-plan";
import { toFirstToday } from "@/components/demo/demo-plan-story";
import { getFeatureNames } from "@/components/marketing/marketing-names";
import {
  Chapter,
  FeatureRows,
  Scene,
  SectionNumber,
  Statement,
} from "@/components/marketing/site-pieces";
import { type LibraryCourseRoute } from "@/data/catalog/resolve-catalog-route";
import { type FeatureSlug } from "@/lib/public/marketing-pages";
import { getLessonHref, getLessonPlayerPath } from "@/lib/public/public-hrefs";
import { getPublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { type CourseKind } from "./course-kind";
import { LessonOpeningPlate } from "./lesson-opening";

type Params = { brandSlug: string; courseSlug: string };

/**
 * What a scene pictures, from the course itself: its plan's first lessons as Today lists them, or
 * one of its first lessons as it opens. A scene the course has nothing real for has no picture.
 */
type ScenePicture = "lesson" | "plan" | null;

type SceneContent = {
  headline: string;
  lead: string;
  name: string;
  picture: ScenePicture;
  rows: FeatureSlug[];
};

/** A plan's first set holds three lessons, as the product cuts it. */
const FIRST_LESSONS = 3;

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
    headline: t("Something to do on every screen."),
    lead: t(
      "A lesson takes a few minutes: a short explanation, then you try it. A question you miss comes back on another day, until you get it right.",
    ),
    name: t("The lessons"),
    picture: "lesson",
    rows: ["short-lessons", "mistake-review", "spaced-review"],
  };

  const scenes: Record<CourseKind, SceneContent[]> = {
    course: [
      {
        headline: t("Skip what you already know."),
        lead: t(
          "{count, plural, one {Your plan starts at your level and shows the next few lessons, never the whole course at once.} other {Your plan starts at your level and shows the next few lessons, never all # at once.}}",
          { count: lessonCount },
        ),
        name: t("Your plan"),
        picture: "plan",
        rows: ["study-plan", "skip-what-you-know", "study-reminders"],
      },
      lessons,
      {
        headline: t("Stuck? Ask about it."),
        lead: t(
          "Your personal tutor sees the question you're on, so the answer is about that exact question.",
        ),
        name: t("Your tutor"),
        picture: null,
        rows: ["personal-tutor", "mind-maps"],
      },
    ],
    exam: [
      {
        headline: t("Everything on the test, in order."),
        lead: t(
          "We read the exam's official documents and turn every part of it into short lessons, starting from what you already know.",
        ),
        name: t("Your plan"),
        picture: "plan",
        rows: ["study-plan", "skip-what-you-know", "study-reminders"],
      },
      {
        headline: t("Questions like the ones you'll get."),
        lead: t(
          "Short lessons ask questions the way your exam does, and show why each answer is right.",
        ),
        name: t("The lessons"),
        picture: "lesson",
        rows: ["short-lessons", "mistake-review", "personal-tutor"],
      },
      {
        headline: t("See where you stand before it counts."),
        lead: t(
          "A mock exam timed like the real one gives you an estimated range, overall and for each part.",
        ),
        name: t("The mock exam"),
        picture: null,
        rows: ["mock-exams", "spaced-review"],
      },
    ],
    language: [
      {
        headline: t("Start at your level."),
        lead: t(
          "A short test finds what you already know. Your plan starts there and skips the rest.",
        ),
        name: t("Your level"),
        picture: "plan",
        rows: ["skip-what-you-know", "study-plan", "study-reminders"],
      },
      {
        headline: t("Words for where you'll use them."),
        lead: t(
          "Lessons put you in the situations you'll be in and show what people there would say.",
        ),
        name: t("The lessons"),
        picture: "lesson",
        rows: ["short-lessons", "personal-tutor", "spaced-review"],
      },
      {
        headline: t("Say it out loud before you need it."),
        lead: t("Talk out loud with a character before you have the conversation for real."),
        name: t("Speaking"),
        picture: null,
        rows: ["conversation-practice", "mind-maps"],
      },
    ],
    new: [
      {
        headline: t("Written for where you are."),
        lead: t(
          "A few quick questions, then your plan and your first lesson. You always see the next few, never the whole course at once.",
        ),
        name: t("Your plan"),
        picture: "plan",
        rows: ["study-plan", "skip-what-you-know", "study-reminders"],
      },
      { ...lessons, rows: ["short-lessons", "personal-tutor", "mistake-review"] },
    ],
  };

  return scenes[kind];
}

type Outline = LibraryCourseRoute["outline"];

/**
 * The course's own pictures: its first lessons as a new plan's Today lists them, and the first of
 * them that opens with a question (else with words, else one not written yet, by its description)
 * as it opens. Nothing when the course has no lessons.
 */
async function getCoursePictures({
  courseId,
  locale,
  outline,
  params,
}: {
  courseId: string;
  locale: SupportedLocale;
  outline: Outline;
  params: Params;
}): Promise<Record<Exclude<ScenePicture, null>, ReactNode>> {
  const t = await getExtracted("marketing");
  const chapters = outline.levels.flatMap((band) => band.chapters);
  const firstChapter = chapters.find((chapter) => chapter.lessons.length > 0);

  const first = chapters
    .flatMap((chapter) => chapter.lessons.map((lesson) => ({ chapter, lesson })))
    .slice(0, FIRST_LESSONS);

  const opened = await Promise.all(
    first.map(async (item) => ({
      ...item,
      read: await getPublicLibraryLesson({ lessonId: item.lesson.id }),
    })),
  );

  const sample =
    opened.find((item) => item.read?.firstScreen?.kind === "choice") ??
    opened.find((item) => item.read?.firstScreen?.kind === "text") ??
    opened.find((item) => !item.read?.firstScreen && item.read?.description);

  return {
    lesson: sample?.read ? (
      <LessonOpeningPlate
        courseId={courseId}
        headingId="course-sample-lesson"
        lesson={sample.read}
        minutes={sample.lesson.estimatedMinutes}
        origin={getLessonHref({
          ...params,
          chapterSlug: sample.chapter.slug,
          lessonSlug: sample.lesson.slug,
        })}
        playerPath={getLessonPlayerPath({ lessonId: sample.read.id, locale })}
      />
    ) : null,
    plan: firstChapter ? (
      <div
        aria-label={t("This course's first lessons in a new plan, the first one ready to start.")}
        className="st-plate st-today"
        role="img"
      >
        <div inert>
          <DemoLearnProvider>
            <DemoPlan
              today={toFirstToday({
                lessons: firstChapter.lessons.slice(0, FIRST_LESSONS),
                title: firstChapter.title,
              })}
            />
          </DemoLearnProvider>
        </div>
      </div>
    ) : null,
  };
}

/**
 * How learning the course here works, in two or three scenes. A scene pictures this course only;
 * where the course has nothing real to show for it, its feature rows take the picture's side.
 */
export async function CourseScenes({
  courseId,
  kind,
  lessonCount,
  locale,
  outline,
  params,
}: {
  courseId: string;
  kind: CourseKind;
  lessonCount: number;
  locale: SupportedLocale;
  outline: Outline;
  params: Params;
}) {
  const [scenes, names, pictures] = await Promise.all([
    getScenes({ kind, lessonCount }),
    getFeatureNames(),
    getCoursePictures({ courseId, locale, outline, params }),
  ]);

  const shown = scenes.map((scene) => (scene.picture ? pictures[scene.picture] : null));

  return scenes.map((scene, index) => {
    const picture = shown[index];
    const flip = Boolean(picture) && shown.slice(0, index).filter(Boolean).length % 2 === 1;

    const rows = (
      <FeatureRows
        rows={scene.rows.map((slug) => ({
          line: names[slug].short ?? names[slug].line,
          name: names[slug].name,
          slug,
        }))}
      />
    );

    return (
      <Chapter
        flip={flip}
        key={scene.rows.join(" ")}
        scene={picture ? <Scene>{picture}</Scene> : <Scene className="st-scene-rows">{rows}</Scene>}
      >
        <SectionNumber name={scene.name} number={String(index + 1).padStart(2, "0")} />
        <h2 className="st-h2 st-trim">{scene.headline}</h2>
        <p className="st-lead st-trim">{scene.lead}</p>
        {picture && rows}
      </Chapter>
    );
  });
}
