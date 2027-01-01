"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { type PathProgressView } from "@zoonk/core/view-models/progress/get-progress-view";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { GaugeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ListRowIcon } from "../_components/list-group";
import { PendingMeter } from "../_components/pending-readout";
import { SheetRow } from "../_components/sheet-row";
import { useFormatShare } from "../_utils/percent";
import { useLeadScore, useScoreText } from "../preparation/lead-score";
import { type ExamPreparationDetails } from "../preparation/preparation-details";
import { type SyllabusSectionView } from "../syllabus/syllabus-section-view";
import { useExamScreen } from "./exam-context";

const sheet = createOnDemand(() => import("../preparation/preparation-details"));

function PreparationSheet(props: React.ComponentProps<typeof ExamPreparationDetails>) {
  const details = sheet.useModule();
  return details ? <details.ExamPreparationDetails {...props} /> : <PendingMeter />;
}

export type ExamPreparationView = {
  next: GoalStop | null;
  preparation: NonNullable<PathProgressView["preparation"]>;
};

/**
 * How ready the learner is, by the number its sheet leads with: their likely score, or until there is
 * one, how prepared they are. The goal's number is another measure: how much of the plan is done.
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
  const scoreText = useScoreText();
  const { hrefs } = useExamScreen();
  // Asked for once the page is up, so a tap finds it here.
  sheet.useLoadAfterPage();
  const lead = useLeadScore({ preparation, subjects: syllabus?.subjects ?? [] });

  return (
    <SheetRow
      icon={
        <ListRowIcon>
          <GaugeIcon />
        </ListRowIcon>
      }
      title={t("Your preparation")}
      trailing={lead ? scoreText(lead) : formatShare(preparation.value)}
    >
      <PreparationSheet
        next={next}
        preparation={preparation}
        subjectHref={hrefs.subject}
        syllabus={syllabus}
      />
    </SheetRow>
  );
}
