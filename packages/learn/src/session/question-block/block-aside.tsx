"use client";

import { useExtracted } from "next-intl";
import { type QuestionTutor } from "../../questions/question-tutor";
import { type TaskFrameAside } from "../../shell/task-frame";
import { type StudyQuestion } from "../session-types";
import { type QuestionMaterialKind, getQuestionMaterial } from "./question-material";

function useMaterialTitle() {
  const t = useExtracted();

  return (kind: QuestionMaterialKind): string => {
    const titles: Record<QuestionMaterialKind, string> = {
      audio: t("Recording"),
      case: t("Case"),
      chart: t("Chart"),
      map: t({
        description: "[question-material] Label for the map that accompanies a question.",
        message: "Map",
      }),
      text: t({
        description: "[reading-passage] Label for the passage that accompanies a question.",
        message: "Text",
      }),
    };

    return titles[kind];
  };
}

export function useBlockAside({
  hasNoHelp,
  question,
  tutor,
}: {
  /** The host never has any, so nothing holds an empty panel open for it. */
  hasNoHelp?: boolean;
  question: StudyQuestion | null;
  tutor?: QuestionTutor | null;
}): TaskFrameAside | null {
  const t = useExtracted();
  const materialTitle = useMaterialTitle();

  const material = question ? getQuestionMaterial(question) : null;
  const help = { children: tutor?.aside, meta: tutor?.asideMeta(null) };

  if (!material) {
    return !hasNoHelp && (tutor || question)
      ? { ...help, label: t("Help with this question") }
      : null;
  }

  return {
    ...help,
    label: t("What the question is about"),
    title:
      material.kind === "audio" ? (
        materialTitle(material.kind)
      ) : (
        <span className="question-spread:hidden">{materialTitle(material.kind)}</span>
      ),
    width: material.long || material.kind === "map" ? "half" : "default",
  };
}
