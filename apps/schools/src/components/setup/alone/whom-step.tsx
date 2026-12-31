"use client";

import { Door, Doors } from "@/components/look/doors";
import { getKindPicture } from "@/components/look/kind-stickers";
import { QuestionPage } from "@/components/look/question-page";
import { useExtracted } from "next-intl";
import { StepBack } from "../step-back";

/** A university has no grades, and nobody's age is asked there, so its space starts another way. */
export function WhomStep({
  onBack,
  onPick,
  opening,
}: {
  onBack: () => void;
  onPick: (isUniversity: boolean) => void;
  opening: boolean;
}) {
  const t = useExtracted();

  const openAs = (isUniversity: boolean) => () => {
    if (!opening) {
      onPick(isUniversity);
    }
  };

  return (
    <QuestionPage title={t("Who do you teach?")} top={<StepBack onBack={onBack} />}>
      <Doors aria-busy={opening} className="flex-none">
        <Door
          open={{ onClick: openAs(false) }}
          picture={getKindPicture("giveWork")}
          title={t({
            description: "Children and teenagers, whom one teacher teaches at a school.",
            message: "School students",
          })}
        />
        <Door
          open={{ onClick: openAs(true) }}
          picture={getKindPicture("training")}
          title={t({
            description: "Grown-ups, whom one teacher teaches at a university or a college.",
            message: "University students",
          })}
        />
      </Doors>
    </QuestionPage>
  );
}
