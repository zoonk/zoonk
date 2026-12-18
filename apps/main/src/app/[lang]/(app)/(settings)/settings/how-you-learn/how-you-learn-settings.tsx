"use client";

import { type HowYouLearnView } from "@zoonk/core/profile/sayings/saying-contract";
import {
  type HowYouLearnActions,
  HowYouLearnScreen,
} from "@zoonk/learn/how-you-learn/how-you-learn-screen";
import {
  addSayingAction,
  editSayingAction,
  removeSayingAction,
  setLessonOrderAction,
} from "./actions";

const ACTIONS: HowYouLearnActions = {
  addSaying: addSayingAction,
  editSaying: editSayingAction,
  removeSaying: removeSayingAction,
  setOrder: setLessonOrderAction,
};

export function HowYouLearnSettings({ view }: { view: HowYouLearnView }) {
  return <HowYouLearnScreen actions={ACTIONS} view={view} />;
}
