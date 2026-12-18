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
import { type WalkScreen } from "../writing/writing-walk";
import { useMockScreen } from "./mock-context";
import { UnsureFact } from "./mock-labels";

const walkScreens = createOnDemand(() => import("../writing/writing-walk-screens"));

/** Its grade can arrive on a worse connection than the one the mock opened on. */
export function usePreloadWrittenResult(sections: readonly MockSectionView[]) {
  const written = sections.some((section) => section.essays > 0);

  useEffect(() => {
    if (written) {
      void afterPageLoad().then(() => walkScreens.load());
    }
  }, [written]);
}

type WrittenScreen = {
  essay: MockEssayView;
  grade: NonNullable<MockEssayView["grade"]>;
  screen: WalkScreen;
  /** Which answer this is, over the first screen of its walk. */
  title: string | null;
};

function WrittenLead({ essay, title }: Pick<WrittenScreen, "essay" | "title">) {
  return (
    title && (
      <div className="flex flex-col gap-1">
        <PageSectionTitle>{title}</PageSectionTitle>
        {essay.unsure && <UnsureFact className="text-sm" />}
      </div>
    )
  );
}

function LoadedWrittenScreen({ essay, grade, screen, title }: WrittenScreen) {
  const { hrefs } = useMockScreen();
  const { WritingWalkScreen } = walkScreens.useRequiredModule();

  return (
    <WritingWalkScreen
      answersHref={hrefs.answers?.(essay.itemId)}
      grade={grade}
      lead={<WrittenLead essay={essay} title={title} />}
      prompt={essay.writing}
      question={essay}
      screen={screen}
      text={essay.text ?? ""}
    />
  );
}

/** One screen of a written answer's walk inside the mock's result. */
export function MockWrittenScreen(props: WrittenScreen) {
  // Hydration waits here, above the boundary, so a result the server drew never turns back into its
  // placeholder.
  walkScreens.useModule();

  return (
    <Suspense
      fallback={
        <div aria-busy="true" className="flex flex-col gap-6">
          <WrittenLead essay={props.essay} title={props.title} />
          <PendingMeter />
        </div>
      }
    >
      <LoadedWrittenScreen {...props} />
    </Suspense>
  );
}
