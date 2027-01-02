"use client";

import { type MemoryView } from "@zoonk/core/memory/memory-contract";
import { type ProfileQuestionsView } from "@zoonk/core/profile/questions/profile-question-contract";
import { type SayingView } from "@zoonk/core/profile/sayings/saying-contract";
import { useSideColumn } from "@zoonk/learn/_utils/use-side-column";
import { AboutYouScreen } from "@zoonk/learn/profile-questions/about-you-screen";
import { useSelectedLayoutSegment } from "next/navigation";
import {
  deleteMemoryFactAction,
  setMemoryEnabledAction,
  undoMemoryChangesAction,
  updateMemoryFactAction,
} from "./memory-actions";
import { addSayingAction, editSayingAction, removeSayingAction } from "./saying-actions";

const ACTIONS: React.ComponentProps<typeof AboutYouScreen>["actions"] = {
  addSaying: addSayingAction,
  deleteFact: deleteMemoryFactAction,
  editSaying: editSayingAction,
  removeSaying: removeSayingAction,
  setEnabled: setMemoryEnabledAction,
  undo: undoMemoryChangesAction,
  updateFact: updateMemoryFactAction,
};

export function AboutYouCurrentScreen({
  fallback,
  memory,
  sayings,
  view,
}: {
  fallback: string | null;
  memory: MemoryView;
  sayings: SayingView[];
  view: ProfileQuestionsView;
}) {
  const picked = useSelectedLayoutSegment();
  const beside = useSideColumn();

  return (
    <AboutYouScreen
      actions={ACTIONS}
      current={picked ?? (beside ? fallback : null)}
      memory={memory}
      sayings={sayings}
      view={view}
    />
  );
}
