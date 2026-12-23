"use client";

import { MoreSection } from "@zoonk/learn/journey/plan-sections";
import { useLearnerSite } from "../components/learn/learner-site";

/** On a phone, the way to the pages every learner has, with or without a plan. */
export function NoPlanMore() {
  const { places } = useLearnerSite();

  return (
    <MoreSection
      hasChildren={false}
      links={{
        brands: places.brands ?? null,
        exam: null,
        lessons: null,
        mindMaps: places.mindMaps ?? null,
        mocks: null,
      }}
    />
  );
}
