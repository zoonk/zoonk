"use client";

import { type PlanChanges } from "@zoonk/core/schools/teaching/compare-plans";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { LinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { type PlanContent, STEP_PICTURES } from "./plan-parts";

/** What the last change did to a step, in its corner. */
function StepMark({ moved }: { moved: PlanChanges["steps"][number] }) {
  const t = useExtracted();

  return (
    moved && (
      <span className="text-success-text text-xs font-medium">
        {moved.isNew
          ? t({ description: "A step that wasn't in the class before.", message: "New" })
          : t("Changed")}
      </span>
    )
  );
}

/** A class as its steps in order, each opening what to do and say. */
export function PlanSteps({
  changes,
  content: { links, plan },
  language,
  onOpen,
}: {
  /** What the last change moved. */
  changes: PlanChanges | null;
  content: PlanContent;
  language: string;
  onOpen: (index: number) => void;
}) {
  const t = useExtracted();

  return (
    <CoverShelf>
      <PictureCards fill>
        {plan.steps.map(({ kind, minutes, title }, index) => {
          const moved = changes?.steps[index] ?? null;

          return (
            <PictureCard
              key={`${kind}:${title}`}
              mark={moved && <StepMark moved={moved} />}
              open={{ onClick: () => onOpen(index) }}
              picture={getKindPicture(STEP_PICTURES[kind])}
              title={<span lang={language}>{title}</span>}
            >
              {links.some((link) => link.step === index) && (
                <LinkIcon aria-label={t("Has a link")} className="size-3.5" role="img" />
              )}
              <span className="tabular-nums">{t("{minutes, number} min", { minutes })}</span>
            </PictureCard>
          );
        })}
      </PictureCards>
    </CoverShelf>
  );
}
