"use client";

import {
  type MockEssayView,
  type MockSectionView,
} from "@zoonk/core/exams/mocks/mock-view-contract";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { afterPageLoad } from "@zoonk/utils/after-page-load";
import { Suspense, useEffect } from "react";
import { PageSectionTitle } from "../_components/page";
import { PendingMeter } from "../_components/pending-readout";
import { useMockScreen } from "./mock-context";
import { UnsureFact } from "./mock-labels";

const writingResult = createOnDemand(() => import("../writing/writing-result"));

/** Its grade can arrive on a worse connection than the one the mock opened on. */
export function usePreloadWrittenResult(sections: readonly MockSectionView[]) {
  const written = sections.some((section) => section.essays > 0);

  useEffect(() => {
    if (written) {
      void afterPageLoad().then(() => writingResult.load());
    }
  }, [written]);
}

type WrittenResult = {
  essay: MockEssayView;
  grade: NonNullable<MockEssayView["grade"]>;
  title: string;
};

function LoadedWrittenResult({ essay, grade, title }: WrittenResult) {
  const { hrefs } = useMockScreen();
  const { WritingResultView } = writingResult.useRequiredModule();

  return (
    <WritingResultView
      answersHref={hrefs.answers?.(essay.itemId)}
      eyebrow={title}
      grade={grade}
      note={essay.unsure && <UnsureFact className="text-sm" />}
      prompt={essay.writing}
      question={essay}
      text={essay.text ?? ""}
    />
  );
}

export function MockWrittenResult(props: WrittenResult) {
  // Hydration waits here, above the boundary, so a result the server drew never turns back into its
  // placeholder.
  writingResult.useModule();

  return (
    <Suspense
      fallback={
        <div aria-busy="true" className="flex flex-col gap-10">
          <PageSectionTitle>{props.title}</PageSectionTitle>
          <PendingMeter />
        </div>
      }
    >
      <LoadedWrittenResult {...props} />
    </Suspense>
  );
}
