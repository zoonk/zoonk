"use client";

import { getLessonShare } from "@zoonk/core/view-models/syllabus/lesson-share";
import { cn } from "@zoonk/ui/lib/utils";
import { PauseIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { ShareReadout } from "../_components/share-readout";
import { useFormatProgressShare, useFormatShare } from "../_utils/percent";
import { LevelValue } from "../language/progress/level-value";
import { PlanAudienceRow } from "../plan/plan-audience";
import { usePlanScreen } from "../plan/plan-context";
import { type PlanEditorSection } from "../plan/plan-editor-sections";
import { PlanMeter, PlanTopEnd, READOUT_BUTTON_CLASS } from "./plan-top";
import {
  type JourneyStanding,
  NumberSheet,
  StandingBody,
  useStandingTitle,
} from "./standing-sheet";

/** How far: "3%", "14%", or a language plan’s lesson level and goal. Opens what it counts. */
function StandingReadout({ onOpen, standing }: { onOpen: () => void; standing: JourneyStanding }) {
  const t = useExtracted();
  const formatShare = useFormatShare();
  const formatProgressShare = useFormatProgressShare();

  const readout = (() => {
    if (standing.kind === "preparation" && standing.forExam) {
      return (
        <ShareReadout
          said={t({
            description: 'The exam preparation readout. {percent} is like "14%".',
            message: "{percent} study progress",
            values: { percent: formatShare(standing.preparation.value) },
          })}
          share={formatShare(standing.preparation.value)}
        />
      );
    }

    if (standing.kind === "preparation") {
      const lessons = standing.lessons ?? { done: 0, known: 0, total: 0 };

      return (
        <>
          <ShareReadout
            said={t({
              description: 'How much of the plan is done. {percent} is like "3%".',
              message: "{percent} done",
              values: { percent: formatProgressShare(getLessonShare(lessons)) },
            })}
            share={formatProgressShare(getLessonShare(lessons))}
          />
          {lessons.total > 0 && (
            <span className="text-muted-foreground mt-2 block text-sm font-normal tracking-normal tabular-nums">
              {t(
                "{total, plural, one {{done, number} of # lesson done} other {{done, number} of # lessons done}}",
                { done: lessons.done, total: lessons.total },
              )}
            </span>
          )}
        </>
      );
    }

    return <LevelValue progress={standing.language} />;
  })();

  return (
    <button
      aria-haspopup="dialog"
      className={READOUT_BUTTON_CLASS}
      data-slot="plan-standing-readout"
      onClick={onOpen}
      type="button"
    >
      <span className="text-readout">{readout}</span>
    </button>
  );
}

function PausedRow() {
  const t = useExtracted();

  return (
    <ListRow>
      <ListRowLeading>
        <ListRowIcon>
          <PauseIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>
          {t({
            description: "[status] Under the plan's top while the learner's goal is paused.",
            message: "Paused",
          })}
        </ListRowTitle>
      </ListRowContent>
    </ListRow>
  );
}

/** The Plan's top: the goal's measure as its readout over the plan's meter, with the exam's day beside it. */
export function PlanSummary({
  className,
  examHref,
  levelTest,
  onAdjust,
  standing,
  suggestion,
}: {
  className?: string;
  examHref: string | null;
  levelTest: React.ReactNode;
  onAdjust: (section: PlanEditorSection) => void;
  standing: JourneyStanding | null;
  /** What the plan suggests now, as the first thing to answer. */
  suggestion?: React.ReactNode;
}) {
  const t = useExtracted();
  const { paused = false } = usePlanScreen();
  const [open, setOpen] = useState(false);
  const title = useStandingTitle(standing);

  return (
    <section
      aria-label={t("Your plan at a glance")}
      className={cn("flex flex-col", className)}
      data-slot="plan-summary"
    >
      <div className="flex flex-wrap items-stretch justify-between gap-x-3 gap-y-2">
        {standing && <StandingReadout onOpen={() => setOpen(true)} standing={standing} />}
        <PlanTopEnd />
      </div>

      <PlanMeter standing={standing} />

      {suggestion && <div className="mt-4 empty:hidden">{suggestion}</div>}

      <ListGroup className="mt-4 empty:hidden">
        {paused && <PausedRow />}
        <PlanAudienceRow onOpen={() => onAdjust("audience")} />
      </ListGroup>

      {standing && title && (
        <NumberSheet onOpenChange={setOpen} open={open} title={title}>
          {standing.kind === "language" && !standing.language.level && levelTest && (
            <ListGroup>{levelTest}</ListGroup>
          )}
          <StandingBody examHref={examHref} standing={standing} />
        </NumberSheet>
      )}
    </section>
  );
}
