"use client";

import { type PathProgressView } from "@zoonk/core/view-models/progress/get-progress-view";
import { GaugeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ListRowIcon } from "../_components/list-group";
import { SheetRow } from "../_components/sheet-row";
import { useFormatShare } from "../_utils/percent";
import { PreparationDetails } from "../preparation/preparation-details";
import { type PlanTopics } from "../preparation/use-preparation-parts";

export type ExamPreparationView = {
  preparation: NonNullable<PathProgressView["preparation"]>;
  stillNeeded: PathProgressView["stillNeeded"];
  topics: PlanTopics | null;
};

/**
 * How ready the learner is, which the exam's own weights and their answers decide, and the score it
 * points to. The goal's number is another measure: how much of the plan is done.
 */
export function ExamPreparation({ preparation, stillNeeded, topics }: ExamPreparationView) {
  const t = useExtracted();
  const formatShare = useFormatShare();
  const share = formatShare(preparation.value);

  return (
    <SheetRow
      icon={
        <ListRowIcon>
          <GaugeIcon />
        </ListRowIcon>
      }
      title={t("Your preparation")}
      trailing={share}
    >
      <PreparationDetails
        examHref={null}
        forExam
        lessons={null}
        preparation={preparation}
        share={preparation.value}
        stillNeeded={stillNeeded}
        topics={topics}
        value={share}
      />
    </SheetRow>
  );
}
