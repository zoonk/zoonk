"use client";

import { type LessonStepCitation } from "@zoonk/core/lesson-player/playable-lesson";
import { SourcesChip } from "@zoonk/learn/_components/sources-chip";
import { useCitationLabel } from "@zoonk/learn/_utils/use-citation-label";
import { FileQuestionIcon, FileTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PlayerContentFrame } from "../../components/step-layouts";

type MaterialStepCitation = Extract<LessonStepCitation, { kind: "material" }>;

function MaterialCitation({ citation }: { citation: MaterialStepCitation }) {
  const t = useExtracted();
  const label = useCitationLabel()(citation);

  return (
    <p
      aria-label={t("From your material: {source}", { source: label })}
      className="text-muted-foreground flex items-center gap-1.5 text-xs"
    >
      <FileTextIcon aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="truncate">{label}</span>
    </p>
  );
}

function NotInMaterial() {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
      <FileQuestionIcon aria-hidden="true" className="size-3.5 shrink-0" />
      {t("Not in your material")}
    </p>
  );
}

function CitationByKind({ citation }: { citation: LessonStepCitation }) {
  switch (citation.kind) {
    case "material":
      return <MaterialCitation citation={citation} />;
    case "source":
      return <SourcesChip citation={citation} />;
    case "notInMaterial":
      return <NotInMaterial />;
    default:
      return null;
  }
}

/** Where a screen's content comes from, as one line for a panel that has its own padding. */
export function LessonCitationLine({ citation }: { citation: LessonStepCitation | null }) {
  return citation ? <CitationByKind citation={citation} /> : null;
}

export function LessonCitation({ citation }: { citation: LessonStepCitation | null }) {
  if (!citation) {
    return null;
  }

  return (
    <PlayerContentFrame className="pt-6 pb-2" data-slot="lesson-citation">
      <CitationByKind citation={citation} />
    </PlayerContentFrame>
  );
}
