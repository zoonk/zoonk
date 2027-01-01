"use client";

import { QuestionOptionProvider } from "@zoonk/learn/_components/question-option";
import { QuestionPagesContext } from "@zoonk/learn/_components/question-pages";
import { LessonMain, useLessonControls } from "../lesson-main";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import { LessonProgress } from "../lesson-player-header";
import { getEmbedLayout } from "./embed-layout";
import "./lesson-embed.css";

type Pages = { reading: React.ReactNode; turn: React.ReactNode };

/** A question's picture is what it's asked about; any other screen's is what its line is under. */
function EmbedPages({ reading, turn }: Pages) {
  const layout = getEmbedLayout(useLessonPlayer().screen.step);

  return (
    <>
      <div className={layout === "asked" ? "embed-picture" : "embed-words"}>{reading}</div>
      <div className={layout === "beside" || layout === "over" ? "embed-picture" : "embed-words"}>
        {turn}
      </div>
    </>
  );
}

const placePages = (pages: Pages) => <EmbedPages {...pages} />;

/**
 * A lesson as part of someone else's page: how far it is, its screen and its buttons, and nothing
 * around them.
 */
export function LessonEmbedShell() {
  const { companyScreens, lesson } = useLessonPlayerConfig();
  const { step } = useLessonPlayer().screen;
  const mainRef = useLessonControls();

  return (
    <QuestionOptionProvider>
      <QuestionPagesContext value={placePages}>
        <div className="lesson-embed" data-layout={getEmbedLayout(step)} data-slot="lesson-player">
          <h1 className="sr-only">{lesson.title}</h1>
          {companyScreens && <companyScreens.Said />}
          <LessonProgress />
          <LessonMain ref={mainRef} />
        </div>
      </QuestionPagesContext>
    </QuestionOptionProvider>
  );
}
