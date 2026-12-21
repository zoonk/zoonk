"use client";

import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { SketchCanvas } from "@zoonk/player/activities/sketch/sketch-activity";
import { activityStep } from "@zoonk/player/preview/preview-steps";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { useExtracted } from "next-intl";
import { useId } from "react";
import strokes from "./mug-strokes.json";

export function DemoSketch() {
  const t = useExtracted("marketing");
  const id = useId();

  const step = activityStep({
    content: activityContentFixtures.sketch,
    id,
    optionPictures: {
      construction: {
        alt: t("An oval on top of a rectangle with a curved handle on the right."),
        height: 480,
        id: "mug",
        url: "/marketing/mug-shapes.svg",
        width: 480,
      },
    },
  });

  if (step.content.template !== "sketch") {
    return null;
  }

  return (
    <div className="flex flex-col gap-4 pt-4" data-slot="demo-sketch">
      <QuestionTitle id={id} text={t("Compare the two mugs.")} />
      <SketchCanvas
        answer={null}
        content={step.content}
        expected={null}
        labelId={id}
        onAnswerChange={() => null}
        phase="checked"
        step={step}
        readings={{
          assessment: {
            points: [t("Both ends of the handle touch the mug.")],
            right: true,
            subject: "drawing",
          },
          kind: "sketch",
          strokes,
        }}
      />
    </div>
  );
}
