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
  canHelp,
  question,
  tutor,
}: {
  /** There's a question on screen to help with. */
  canHelp: boolean;
  question: StudyQuestion | null;
  /** Null while it loads. Without one the host has no help, and no panel for it. */
  tutor?: QuestionTutor | null;
}): TaskFrameAside | null {
  const t = useExtracted();
  const materialTitle = useMaterialTitle();

  const material = question ? getQuestionMaterial(question) : null;
  const active = canHelp ? tutor : null;
  const help = { children: active?.aside, meta: active?.asideMeta(null) };

  if (!material) {
    return active || (tutor !== undefined && question)
      ? { ...help, label: t("Help with this question") }
      : null;
  }

  return {
    ...help,
    label: t("What the question is about"),
    title: materialTitle(material.kind),
    width: material.long || material.kind === "map" ? "half" : "default",
  };
}
