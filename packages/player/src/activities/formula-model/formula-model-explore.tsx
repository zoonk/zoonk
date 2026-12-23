"use client";

import { type FormulaModelContent } from "@zoonk/core/library/activities/activity-templates";
import { ActivityNoteContext } from "../_components/activity-canvas";
import { ActivityDataNote } from "../_components/activity-data-note";
import { ExplorePanel } from "../_components/explore-panel";
import { noAnswer, toCanvasContent } from "../_utils/explore-canvas";
import { FormulaModelActivity } from "./formula-model-activity";

/**
 * A formula model on a page that shows it among other things. It comes drawn with the page, at its
 * height, and loads neither the code nor the styles of the other kinds of activity.
 */
export function FormulaModelExplore({
  content,
  labelId,
}: {
  content: FormulaModelContent;
  labelId: string;
}) {
  const canvas = toCanvasContent(content);

  return (
    <ExplorePanel>
      <ActivityNoteContext value={<ActivityDataNote content={canvas} />}>
        <FormulaModelActivity
          answer={null}
          content={canvas}
          expected={null}
          labelId={labelId}
          onAnswerChange={noAnswer}
          phase="explore"
        />
      </ActivityNoteContext>
    </ExplorePanel>
  );
}
