"use client";

import { CompassIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Eyebrow } from "../../_components/eyebrow";
import { type StudyQuestion } from "../session-types";

export function PlacementNote({ question }: { question: StudyQuestion }) {
  const t = useExtracted();

  if (!question.placement) {
    return null;
  }

  return (
    <div data-slot="placement-note">
      <Eyebrow icon={<CompassIcon aria-hidden="true" />}>
        {t("Checking what you already know")}
      </Eyebrow>
    </div>
  );
}
