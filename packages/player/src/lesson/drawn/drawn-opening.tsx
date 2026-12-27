"use client";

import { type DrawnOpening } from "@zoonk/core/library/drawings/drawn-contract";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { useId } from "react";
import { PlayerReadScene } from "../../components/player-read-scene";
import { LessonBody, useTermHighlighter } from "../_components/lesson-step-text";
import { OpeningMap } from "../_components/opening-map";
import { useLessonPlayerConfig } from "../lesson-player-context";
import { DrawnPicture } from "./drawn-figure";
import { DrawnIcon } from "./drawn-icon";

export function DrawnOpeningView({ drawn, text }: { drawn: DrawnOpening; text: string }) {
  const labelId = useId();
  const highlighter = useTermHighlighter();
  const { lesson } = useLessonPlayerConfig();

  return (
    <PlayerReadScene className="gap-5 sm:gap-6">
      <QuestionPages
        fillsPage
        support={
          <div className={highlighter ?? undefined}>
            <h2 className="text-title mb-3 text-balance" id={labelId}>
              {lesson.title}
            </h2>
            <LessonBody>{text}</LessonBody>
          </div>
        }
      >
        <DrawnPicture className="order-first" labelId={labelId}>
          <ul className="flex items-start justify-evenly gap-3 py-1">
            {drawn.pictures.map(({ icon, label }) => (
              <li
                className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center"
                key={label}
              >
                <DrawnIcon className="size-16" name={icon} size={64} />
                <span className="text-sm leading-tight font-semibold text-balance">{label}</span>
              </li>
            ))}
          </ul>
        </DrawnPicture>
        {lesson.summary && <OpeningMap ideas={lesson.summary.ideas} />}
      </QuestionPages>
    </PlayerReadScene>
  );
}
