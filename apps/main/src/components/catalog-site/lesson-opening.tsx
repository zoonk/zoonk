import { FirstQuestion } from "@/components/catalog/first-question";
import { PageStartMark } from "@/components/public/page-start";
import { StartLessonButton } from "@/components/public/start-lesson-button";
import { type PublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { withOrigin } from "@zoonk/learner-web/lib/lessons/lesson-origin";
import { getExtracted } from "next-intl/server";

type OpeningProps = { lessonId: string; origin: string; playerPath: string };

type FirstScreen = PublicLibraryLesson["firstScreen"];

/** A lesson that opens with a question: it works here, and an answer starts the lesson. */
export function LessonQuestion({
  screen,
  ...opening
}: OpeningProps & { screen: Extract<FirstScreen, { kind: "choice" }> }) {
  return (
    <div className="st-card st-ask">
      <PageStartMark />
      <FirstQuestion {...opening} screen={screen} />
    </div>
  );
}

/**
 * A lesson that opens with words: they are the page's own, then "Start the lesson". One not written
 * yet has only its line, and is written on the press, so a crawler following the page writes nothing.
 */
export async function LessonWords({
  description,
  lessonId,
  origin,
  playerPath,
  screen,
}: OpeningProps & { description: string | null; screen: FirstScreen }) {
  const t = await getExtracted();

  return (
    <>
      {screen?.kind === "text" ? (
        <RichTextBlocks className="st-lead st-opening" text={screen.text} />
      ) : (
        description && <p className="st-lead">{description}</p>
      )}

      <div className="st-cstart">
        <PageStartMark />
        {screen ? (
          <a className="st-cstart-go" href={withOrigin(playerPath, origin)}>
            {t("Start the lesson")}
          </a>
        ) : (
          <StartLessonButton className="st-cstart-go" lessonId={lessonId} origin={origin}>
            {t("Start the lesson")}
          </StartLessonButton>
        )}
      </div>
    </>
  );
}
