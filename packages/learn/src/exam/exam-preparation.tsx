"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { type PathProgressView } from "@zoonk/core/view-models/progress/get-progress-view";
import { GaugeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ListRowIcon } from "../_components/list-group";
import { SheetRow } from "../_components/sheet-row";
import { useFormatShare } from "../_utils/percent";
import { ExamPreparationDetails } from "../preparation/preparation-details";
import { type SyllabusSectionView } from "../syllabus/syllabus-section-view";
import { useExamScreen } from "./exam-context";

export type ExamPreparationView = {
  /** What Learn leads with; null when nothing can be studied now. */
  next: GoalStop | null;
  preparation: NonNullable<PathProgressView["preparation"]>;
};

/**
 * How ready the learner is, which the exam's own weights and their answers decide, and the score it
 * points to. The goal's number is another measure: how much of the plan is done.
 */
export function ExamPreparation({
  syllabus,
  view: { next, preparation },
}: {
  syllabus: SyllabusSectionView | null;
  view: ExamPreparationView;
}) {
  const t = useExtracted();
  const formatShare = useFormatShare();
  const { hrefs } = useExamScreen();

  return (
    <SheetRow
      icon={
        <ListRowIcon>
          <GaugeIcon />
        </ListRowIcon>
      }
      title={t("Your preparation")}
      trailing={formatShare(preparation.value)}
    >
      <ExamPreparationDetails
        next={next}
        preparation={preparation}
        subjectHref={hrefs.subject}
        syllabus={syllabus}
      />
    </SheetRow>
  );
}
