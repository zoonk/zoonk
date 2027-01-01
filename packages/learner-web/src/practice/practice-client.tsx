"use client";

import { type PracticeView } from "@zoonk/core/view-models/practice/practice-contract";
import { PracticeScreen } from "@zoonk/learn/practice/practice-screen";
import { useLearnerSite } from "../components/learn/learner-site";
import { MENU_URLS } from "../lib/menu-urls";

export function PracticeClient({ practice }: { practice: PracticeView }) {
  const { places } = useLearnerSite();

  return (
    <PracticeScreen
      hrefs={{
        calls: MENU_URLS.speaking,
        exam: MENU_URLS.exam,
        lessons: MENU_URLS.lessons,
        mindMaps: places.mindMaps ?? null,
        mistakes: MENU_URLS.mistakes,
        mock: MENU_URLS.mock,
      }}
      practice={practice}
    />
  );
}
